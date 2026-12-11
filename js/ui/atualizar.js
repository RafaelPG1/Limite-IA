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
 * download do APK novo em SEGUNDO PLANO (plugin InstalarApk, que usa o DownloadManager do Android: continua com o app
 * fechado e mostra a barra na área de notificações). Aqui aparece só um anel com a porcentagem; quando termina vira
 * "Instalar" e abre o instalador do Android.
 */
(function () {
  'use strict';
  const atual = window.REGISTROS_VERSAO || '';
  const aviso = document.getElementById('aviso-versao');
  const botaoAviso = document.getElementById('aviso-versao-atualizar');
  const rotulo = document.getElementById('versao-texto');
  const anel = document.getElementById('aviso-versao-anel');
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
  let tamanhoApk = 0; // bytes, vindo da release (usado se o servidor não informar o total)

  function buscarRelease() {
    return fetch('https://api.github.com/repos/' + apk.repo + '/releases/tags/apk-latest', { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (rel) {
        const n = /1\.0\.(\d+)/.exec(rel.name || '');
        const arq = (rel.assets || []).filter(function (a) { return /\.apk$/.test(a.name); })[0];
        if (!n || !arq) throw new Error('formato');
        baixar = arq.browser_download_url;
        tamanhoApk = arq.size || 0;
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

  // ---- App Android ----------------------------------------------------------------------------
  const plugin = apk && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.InstalarApk;
  const texto = aviso.querySelector('span');
  let sondagem = null;
  let segundoPlano = null; // null = ainda não sei; true = plugin novo (DownloadManager); false = plugin antigo

  function porcentagem(e) {
    const total = e.total > 0 ? e.total : tamanhoApk;
    return total > 0 ? Math.max(0, Math.min(100, Math.round((e.recebido / total) * 100))) : -1;
  }

  // Mostra o anel (baixando) ou o botão (atualizar / instalar / tentar de novo).
  function mostrar(modo, pct) {
    aviso.hidden = false;
    const anelAtivo = modo === 'baixando';
    if (anel) {
      anel.hidden = !anelAtivo;
      anel.classList.toggle('indeterminado', anelAtivo && pct < 0);
      if (anelAtivo) {
        anel.style.setProperty('--p', pct < 0 ? 25 : pct);
        anel.setAttribute('aria-valuenow', pct < 0 ? '' : String(pct));
        anel.querySelector('b').textContent = pct < 0 ? '' : pct + '%';
      }
    }
    botaoAviso.hidden = anelAtivo;
    if (modo === 'baixando') texto.textContent = pct >= 0 ? 'Baixando… pode sair do app' : 'Baixando…';
    else if (modo === 'pausado') texto.textContent = 'Sem internet. Continua sozinho.';
    else if (modo === 'pronto') { texto.textContent = 'Atualização baixada.'; botaoAviso.textContent = 'Instalar'; }
    else if (modo === 'erro') { texto.textContent = 'Falha no download.'; botaoAviso.textContent = 'Tentar de novo'; }
    else { texto.textContent = 'Há uma versão nova do app.'; botaoAviso.textContent = 'Atualizar'; }
    botaoAviso.disabled = false;
    botaoAviso.dataset.modo = modo;
  }

  function aplicar(e) {
    if (e.situacao === 'baixando') { mostrar(e.pausado ? 'pausado' : 'baixando', porcentagem(e)); if (e.pausado && anel) anel.hidden = false; iniciarSondagem(); }
    else { pararSondagem(); if (e.situacao === 'pronto') mostrar('pronto'); else if (e.situacao === 'erro') mostrar('erro'); }
    return e;
  }
  function consultar() { return plugin.estado().then(aplicar); }
  function iniciarSondagem() { if (!sondagem) sondagem = setInterval(function () { if (!document.hidden) consultar().catch(function () {}); }, 700); }
  function pararSondagem() { clearInterval(sondagem); sondagem = null; }

  function instalarApk() {
    if (!baixar) { dizer('Verificando…'); verificar(true); return; }
    if (!plugin) { window.open(baixar, '_blank'); return; } // APK antigo, sem o plugin: abre o navegador
    if (segundoPlano === false) { instalarLegado(); return; }
    if (botaoAviso.dataset.modo === 'pronto') {
      plugin.instalar().catch(function (erro) {
        const m = erro && erro.message;
        dizer(m === 'permissao'
          ? 'Libere "Instalar apps desconhecidos" para o Registros na tela que abriu, volte ao app e toque em Instalar de novo.'
          : (m || 'Não foi possível abrir o instalador.'), 15000);
      });
      return;
    }
    botaoAviso.disabled = true;
    plugin.baixar({ url: baixar }).then(aplicar, function (erro) {
      botaoAviso.disabled = false;
      dizer((erro && erro.message) || 'Não foi possível baixar a atualização.', 10000);
    });
  }

  // App com o plugin ANTIGO (baixa dentro do app, em primeiro plano). Só serve para a primeira atualização.
  let baixando = false;
  function instalarLegado() {
    if (baixando) return;
    baixando = true;
    botaoAviso.disabled = true;
    botaoAviso.textContent = 'Baixando…';
    const fim = function () { baixando = false; botaoAviso.disabled = false; botaoAviso.textContent = 'Atualizar'; };
    plugin.addListener('progresso', function (e) {
      const p = porcentagem(e);
      botaoAviso.textContent = p >= 0 ? 'Baixando ' + p + '%' : 'Baixando…';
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

  // Descobre se o plugin instalado é o novo (tem estado()) e já mostra um download em andamento ou pronto.
  function retomar() {
    if (!plugin) return;
    plugin.estado().then(function (e) { segundoPlano = true; aplicar(e); }, function () { segundoPlano = false; });
  }
  retomar();
  document.addEventListener('visibilitychange', function () { if (!document.hidden && segundoPlano) consultar().catch(function () {}); });

  function verificar(manual) {
    return (apk ? buscarRelease() : buscarPublicada()).then(function (publicada) {
      if (apk ? publicada > apk.versao : publicada !== atual) {
        if (!(apk && anel && (botaoAviso.dataset.modo === 'baixando' || botaoAviso.dataset.modo === 'pausado' || botaoAviso.dataset.modo === 'pronto'))) mostrar('novo');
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
