package com.registros.instalar;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/**
 * Atualização do app em segundo plano. Quem baixa é o DownloadManager do Android: o download continua com o app
 * fechado ou em outro app, mostra a barra de progresso na área de notificações e retoma sozinho se a internet cair.
 *
 *   baixar({url})  começa o download (ou segue o que já existe)
 *   estado()       { situacao: nenhum | baixando | pronto | erro, recebido, total, pausado }
 *   instalar()     confere o APK baixado e abre o instalador do sistema
 *   cancelar()     cancela e apaga
 *
 * Sem a permissão "instalar apps desconhecidos", instalar() abre a tela dela e rejeita com "permissao".
 */
@CapacitorPlugin(name = "InstalarApk")
public class InstalarApkPlugin extends Plugin {

    private static final String PREFS = "registros_apk";
    private static final String CHAVE_ID = "download_id";

    private DownloadManager gerente() {
        return (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private File arquivo() {
        File pasta = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        return pasta == null ? null : new File(pasta, "Registros-atualizacao.apk");
    }

    private void esquecer() {
        long id = prefs().getLong(CHAVE_ID, -1);
        if (id >= 0) {
            try {
                gerente().remove(id);
            } catch (Exception ignorado) {
                // já não existe
            }
        }
        prefs().edit().remove(CHAVE_ID).apply();
        File f = arquivo();
        if (f != null && f.exists()) f.delete();
    }

    /** Lê o andamento do download salvo. Devolve null se não há download. */
    private JSObject ler() {
        long id = prefs().getLong(CHAVE_ID, -1);
        JSObject r = new JSObject();
        r.put("recebido", 0);
        r.put("total", 0);
        r.put("pausado", false);
        if (id < 0) {
            r.put("situacao", "nenhum");
            return r;
        }
        Cursor c = null;
        try {
            c = gerente().query(new DownloadManager.Query().setFilterById(id));
            if (c == null || !c.moveToFirst()) {
                prefs().edit().remove(CHAVE_ID).apply();
                r.put("situacao", "nenhum");
                return r;
            }
            int estado = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            r.put("recebido", c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)));
            r.put("total", c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)));
            if (estado == DownloadManager.STATUS_SUCCESSFUL) {
                r.put("situacao", apkValido() ? "pronto" : "nenhum");
                if (!apkValido()) esquecer();
            } else if (estado == DownloadManager.STATUS_FAILED) {
                r.put("situacao", "erro");
            } else {
                r.put("situacao", "baixando");
                r.put("pausado", estado == DownloadManager.STATUS_PAUSED);
            }
        } catch (Exception erro) {
            r.put("situacao", "nenhum");
        } finally {
            if (c != null) c.close();
        }
        return r;
    }

    /** O arquivo existe, é deste app e é mais novo que o instalado (se não for, é sobra de uma atualização antiga). */
    private boolean apkValido() {
        try {
            File f = arquivo();
            if (f == null || !f.isFile() || f.length() == 0) return false;
            PackageInfo novo = getContext().getPackageManager().getPackageArchiveInfo(f.getAbsolutePath(), 0);
            if (novo == null || !getContext().getPackageName().equals(novo.packageName)) return false;
            PackageInfo atual = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            return novo.getLongVersionCode() > atual.getLongVersionCode();
        } catch (Exception erro) {
            return false;
        }
    }

    @PluginMethod
    public void baixar(PluginCall call) {
        String endereco = call.getString("url");
        if (endereco == null || !endereco.startsWith("https://")) {
            call.reject("Endereço inválido: só HTTPS.");
            return;
        }
        String situacao = ler().getString("situacao");
        if ("baixando".equals(situacao) || "pronto".equals(situacao)) {
            call.resolve(ler());
            return;
        }
        File destino = arquivo();
        if (destino == null) {
            call.reject("Sem armazenamento disponível.");
            return;
        }
        try {
            esquecer();
            DownloadManager.Request pedido = new DownloadManager.Request(Uri.parse(endereco));
            pedido.setTitle("Registros — atualização");
            pedido.setDescription("Baixando a versão nova do app");
            pedido.setMimeType("application/vnd.android.package-archive");
            pedido.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            pedido.setDestinationUri(Uri.fromFile(destino));
            long id = gerente().enqueue(pedido);
            prefs().edit().putLong(CHAVE_ID, id).apply();
            call.resolve(ler());
        } catch (Exception erro) {
            call.reject("Não foi possível iniciar o download: " + erro.getMessage());
        }
    }

    @PluginMethod
    public void estado(PluginCall call) {
        call.resolve(ler());
    }

    @PluginMethod
    public void cancelar(PluginCall call) {
        esquecer();
        call.resolve();
    }

    @PluginMethod
    public void instalar(PluginCall call) {
        if (!"pronto".equals(ler().getString("situacao"))) {
            call.reject("O download ainda não terminou.");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getContext().getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent tela = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                tela.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(tela);
            } catch (Exception ignorado) {
                // sem a tela de permissão, o app só mostra a explicação
            }
            call.reject("permissao");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".registrosfp", arquivo());
            Intent instalar = new Intent(Intent.ACTION_VIEW);
            instalar.setDataAndType(uri, "application/vnd.android.package-archive");
            instalar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(instalar);
            call.resolve();
        } catch (Exception erro) {
            call.reject("Não foi possível abrir o instalador: " + erro.getMessage());
        }
    }
}
