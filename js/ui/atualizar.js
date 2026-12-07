/*
 * atualizar.js — avisa quando o site publicado tem uma versão mais nova que a aberta no aparelho
 * e deixa atualizar com um toque, sem desinstalar o app.
 *
 * Como funciona: versao.js guarda o número da versão. Aqui o site busca esse arquivo de novo
 * (ignorando qualquer cópia guardada) ao abrir, a cada 5 minutos e quando você volta para o app.
 * Se o número publicado for diferente do que está rodando, aparece o aviso "Há uma versão nova".
 *
 * No app Android (APK) o site vem de dentro do APK, então esse arquivo nunca muda. Lá (window.REGISTROS_APK,
 * criado no build por copiar_site.py) a conferência é na release "apk-latest" do GitHub, e "Atualizar" abre o
 * download do APK novo dentro do próprio app (plugin InstalarApk) e abre o instalador do Android, sem sair do app.
 */
(function () {
  'use strict';
  const atual = window.REGISTROS_VERSAO || '';
  const aviso = document.getElementById('aviso-versao');
  const botaoAviso = document.getElementById('aviso-versao-atualizar');
  const rotulo = document.getElementById('versao-texto');
  const botaoVerificar = document.getElementById('versao-verificar');
  const resposta = document.getElementById('versao-resposta');
  if (!atual || !aviso) return;
  const apk = window.REGISTROS_APK;
  if (apk) aviso.querySelector('span').textContent = 'Há uma versão nova do app.';
  if (rotulo) rotulo.textContent = apk ? atual + ' · app 1.0.' + apk.versao : atual;
  // Aberto direto do computador (arquivo), não há servidor para consultar.
  if (!apk && !/^https?:$/.test(window.location.protocol)) { if (botaoVerificar) botaoVerificar.hidden = true; return; }

  let mensagemTimer = null;
  function dizer(texto, ms) {
    if (!resposta) return;
    resposta.textContent = texto;
    clearTimeout(mensagemTimer);
    if (texto) mensagemTimer = setTimeout(function () { resposta.textContent = ''; }, ms || 6000);
  }

  let baixar = ''; // endereço do APK novo (só no app Android)

  function buscarRelease() {
    return fetch('https://api.github.com/repos/' + apk.repo + '/releases/tags/apk-latest', { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (rel) {
        const n = /1\.0\.(\d+)/.exec(rel.name || '');
        const arq = (rel.assets || []).filter(function (a) { return /\.apk$/.test(a.name); })[0];
        if (!n || !arq) throw new Error('formato');
        baixar = arq.browser_download_url;
        return Number(n[1]);
      });
  }

  function buscarPublicada() {
    return fetch('js/versao.js?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.text(); })
      .then(function (t) {
        const m = /REGISTROS_VERSAO\s*=\s*'([^']+)'/.exec(t);
        if (!m) throw new Error('formato');
        return m[1];
      });
  }

  // Pede ao service worker para conferir também e recarrega; o sw.js busca tudo da rede.
  function atualizarAgora() {
    if (apk) { instalarApk(); return; }
    const recarregar = function () { window.location.reload(); };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(function (r) { return r ? r.update() : null; }).then(recarregar, recarregar);
    } else recarregar();
  }

  // App Android: baixa o APK aqui dentro, mostrando o progresso, e abre o instalador do sistema.
  let baixando = false;
  function instalarApk() {
    const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.InstalarApk;
    if (!baixar) return;
    if (!plugin) { window.open(baixar, '_blank'); return; } // APK antigo, sem o plugin: abre o navegador
    if (baixando) return;
    baixando = true;
    botaoAviso.disabled = true;
    botaoAviso.textContent = 'Baixando…';
    const fim = function () { baixando = false; botaoAviso.disabled = false; botaoAviso.textContent = 'Atualizar'; };
    plugin.addListener('progresso', function (e) {
      botaoAviso.textContent = e.total > 0 ? 'Baixando ' + Math.round((e.recebido / e.total) * 100) + '%' : 'Baixando…';
    }).then(function (escuta) {
      plugin.instalar({ url: baixar }).then(fim, function (erro) {
        fim();
        const m = erro && erro.message;
        dizer(m === 'permissao'
          ? 'Libere "Instalar apps desconhecidos" para o Registros na tela que abriu, volte ao app e toque em Atualizar de novo.'
          : (m || 'Não foi possível baixar a atualização.'), 15000);
      }).then(function () { escuta.remove(); });
    });
  }

  function verificar(manual) {
    return (apk ? buscarRelease() : buscarPublicada()).then(function (publicada) {
      if (apk ? publicada > apk.versao : publicada !== atual) {
        aviso.hidden = false;
        if (manual) dizer('Há uma versão nova (' + (apk ? '1.0.' : '') + publicada + ').');
      } else if (manual) {
        dizer('Você já está na versão mais nova.');
      }
    }, function () {
      if (manual) dizer('Não foi possível verificar agora. Confira a internet.');
    });
  }

  botaoAviso.addEventListener('click', atualizarAgora);
  if (botaoVerificar) {
    botaoVerificar.addEventListener('click', function () {
      dizer('Verificando…');
      verificar(true);
    });
  }

  setTimeout(function () { verificar(false); }, 4000);
  setInterval(function () { if (!document.hidden) verificar(false); }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) verificar(false); });
})();
