/*
 * Notificação no horário de cada registro. Só age dentro do app Android (Capacitor + plugin
 * LocalNotifications); no navegador não faz nada. O Android dispara o aviso sozinho, com o app
 * fechado e sem internet: a cada mudança na lista, tudo o que está agendado é refeito.
 */
(function () {
  'use strict';

  const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
  const R = window.Registros;
  if (!LN || !R) return;

  const CANAL = 'horarios';
  const CHAVE_ALARME = 'registros:alarme-pedido';
  let fila = Promise.resolve();

  // Número estável por registro (o Android exige id inteiro).
  function idDe(registroId) {
    let h = 0;
    for (let i = 0; i < registroId.length; i++) h = (h * 31 + registroId.charCodeAt(i)) | 0;
    return (Math.abs(h) % 2147483646) + 1;
  }

  async function permitir() {
    let p = await LN.checkPermissions();
    if (p.display === 'prompt' || p.display === 'prompt-with-rationale') p = await LN.requestPermissions();
    if (p.display !== 'granted') return false;
    await LN.createChannel({ id: CANAL, name: 'Horários dos registros', importance: 4, vibration: true });
    // Android 12+: alarme exato é uma permissão à parte; abre a tela de ajuste uma única vez.
    try {
      const ex = await LN.checkExactNotificationSetting();
      if (ex.exact_alarm === 'denied' && !localStorage.getItem(CHAVE_ALARME)) {
        localStorage.setItem(CHAVE_ALARME, '1');
        await LN.changeExactNotificationSetting();
      }
    } catch (e) { /* sem alarme exato, o aviso pode atrasar alguns minutos */ }
    return true;
  }

  async function refazer(lista) {
    if (!(await permitir())) return;
    const agora = new Date();
    const itens = [];
    lista.forEach(function (r) {
      const falta = R.tempoRestante(r.horario, agora, r.data);
      if (falta === null) return; // sem horário ou já passou
      itens.push({
        id: idDe(r.id),
        title: r.nome,
        body: (r.projeto ? r.projeto + ' · ' : '') + 'Chegou o horário ' + r.horario,
        channelId: CANAL,
        schedule: { at: new Date(agora.getTime() + falta), allowWhileIdle: true },
      });
    });
    const pendentes = (await LN.getPending()).notifications;
    if (pendentes.length) await LN.cancel({ notifications: pendentes.map(function (n) { return { id: n.id }; }) });
    if (itens.length) await LN.schedule({ notifications: itens });
  }

  window.RegistrosNotificacoes = {
    agendar: function (lista) {
      fila = fila.then(function () { return refazer(lista); }).catch(function () { /* sem aviso, o app segue normal */ });
      return fila;
    },
  };
})();
