package com.registros.instalar;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Baixa o APK novo para a pasta de cache do app (mostrando o progresso, evento "progresso") e abre o
 * instalador do Android. O usuário não sai do app até a tela de confirmação do sistema.
 * Sem a permissão "instalar apps desconhecidos", abre a tela dela e rejeita com "permissao".
 */
@CapacitorPlugin(name = "InstalarApk")
public class InstalarApkPlugin extends Plugin {

    @PluginMethod
    public void instalar(final PluginCall call) {
        final String endereco = call.getString("url");
        if (endereco == null || !endereco.startsWith("https://")) {
            call.reject("Endereço inválido: só HTTPS.");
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
        new Thread(
            new Runnable() {
                @Override
                public void run() {
                    HttpURLConnection conexao = null;
                    try {
                        File pasta = new File(getContext().getCacheDir(), "apk");
                        if (!pasta.isDirectory() && !pasta.mkdirs()) throw new java.io.IOException("Sem espaço para guardar o APK.");
                        File[] antigos = pasta.listFiles();
                        if (antigos != null) for (File antigo : antigos) antigo.delete();
                        File arquivo = new File(pasta, "atualizacao.apk");
                        conexao = (HttpURLConnection) new URL(endereco).openConnection();
                        conexao.setConnectTimeout(20000);
                        conexao.setReadTimeout(60000);
                        int status = conexao.getResponseCode();
                        if (status != 200) {
                            call.reject("O servidor respondeu " + status + ".");
                            return;
                        }
                        long total = conexao.getContentLengthLong();
                        long recebido = 0;
                        long ultimoAviso = 0;
                        byte[] buffer = new byte[64 * 1024];
                        try (InputStream entrada = conexao.getInputStream(); OutputStream saida = new FileOutputStream(arquivo)) {
                            int lidos;
                            while ((lidos = entrada.read(buffer)) != -1) {
                                saida.write(buffer, 0, lidos);
                                recebido += lidos;
                                long agora = System.currentTimeMillis();
                                if (agora - ultimoAviso > 250) {
                                    ultimoAviso = agora;
                                    JSObject evento = new JSObject();
                                    evento.put("recebido", recebido);
                                    evento.put("total", total);
                                    notifyListeners("progresso", evento);
                                }
                            }
                        }
                        if (total > 0 && recebido != total) {
                            arquivo.delete();
                            throw new java.io.IOException("download incompleto");
                        }
                        PackageInfo novo = getContext().getPackageManager().getPackageArchiveInfo(arquivo.getAbsolutePath(), 0);
                        if (novo == null || !getContext().getPackageName().equals(novo.packageName)) {
                            arquivo.delete();
                            call.reject("O arquivo baixado não é um APK válido deste app.");
                            return;
                        }
                        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".registrosfp", arquivo);
                        Intent instalar = new Intent(Intent.ACTION_VIEW);
                        instalar.setDataAndType(uri, "application/vnd.android.package-archive");
                        instalar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        getContext().startActivity(instalar);
                        JSObject resultado = new JSObject();
                        resultado.put("bytes", recebido);
                        call.resolve(resultado);
                    } catch (Exception erro) {
                        String motivo = erro.getMessage() == null ? erro.getClass().getSimpleName() : erro.getMessage();
                        call.reject("Falha ao baixar a atualização: " + motivo);
                    } finally {
                        if (conexao != null) conexao.disconnect();
                    }
                }
            }
        ).start();
    }
}
