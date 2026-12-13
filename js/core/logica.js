/*
 * logica.js — regras dos registros, sem nada de tela (DOM).
 * Fica separado de propósito: assim dá para testar no terminal (testes.js)
 * e a interface (app.js) só cuida de mostrar e capturar cliques.
 */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) {
    module.exports = api; // Node (testes)
  } else {
    raiz.Registros = api; // Navegador
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CHAVE = 'registros:v1';
  const LIMITE = 80; // tamanho máximo de cada campo de texto
  const LIMITE_OBS = 200; // observações podem ser um pouco maiores

  function texto(valor, limite) {
    if (typeof valor !== 'string') return '';
    return valor.trim().slice(0, limite || LIMITE).trimEnd();
  }

  function dois(n) { return String(n).padStart(2, '0'); }

  function semAcento(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  // A primeira letra do nome é sempre maiúscula ("ana" vira "Ana"). Se começar com
  // número ou símbolo, fica como está. O resto do nome não é mexido ("Ra2019", "João da Silva").
  function capitalizarNome(nome) {
    if (!nome) return '';
    const primeiro = String.fromCodePoint(nome.codePointAt(0));
    return primeiro.toLocaleUpperCase('pt-BR') + nome.slice(primeiro.length);
  }

  // Dois nomes são "o mesmo" se só diferem em maiúscula, acento ou espaços: "ana", "Aná" e " ANA " são iguais.
  function chaveNome(nome) {
    return semAcento(nome || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  // Estado com significado especial. Compara o texto inteiro, sem olhar maiúscula,
  // acento ou espaço sobrando: "livre", " LIVRE " e "Livre" valem igual; "não livre" não.
  //   LIVRE -> liberado (verde)      OK -> não liberado, mas tem trabalho lá (azul)
  // Os dois vão para o topo da lista e são sempre guardados e mostrados em maiúsculo.
  function tipoEstado(estado) {
    const t = chaveNome(estado);
    return t === 'livre' ? 'livre' : t === 'ok' ? 'ok' : '';
  }

  function normalizarEstado(estado) {
    const tipo = tipoEstado(estado);
    return tipo ? tipo.toUpperCase() : estado;
  }

  /*
   * Aceita "19" (= 19:00), "9" (= 09:00), "19:30", "9:05" e "17:00:30".
   * Qualquer outra coisa (25, 17:3, abc) vira "" (sem horário).
   * Devolve sempre "HH:MM".
   */
  function normalizarHorario(valor) {
    if (typeof valor !== 'string') return '';
    const m = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?$/.exec(valor.trim());
    if (!m) return '';
    const h = Number(m[1]);
    const min = m[2] === undefined ? 0 : Number(m[2]);
    if (h > 23 || min > 59) return '';
    return dois(h) + ':' + dois(min);
  }

  // Soma horas (ou minutos) a um horário e dá a volta na meia-noite: somarHoras('06:30', 5) -> '11:30'; ('22', 5) -> '03:00'. Inválido/vazio -> ''.
  function somarHoras(valor, horas) {
    const h = normalizarHorario(valor);
    if (!h || typeof horas !== 'number' || !isFinite(horas)) return '';
    const total = ((Number(h.slice(0, 2)) * 60 + Number(h.slice(3)) + Math.round(horas * 60)) % 1440 + 1440) % 1440;
    return dois(Math.floor(total / 60)) + ':' + dois(total % 60);
  }

  /*
   * Aceita, como o usuário digita:
   *   "27"         -> dia 27 do mês e ano atuais
   *   "27/10"      -> dia 27 de outubro do ano atual
   *   "27/10/2026" -> data completa (o ano é opcional)
   * e "2026-10-27" (como fica salvo).
   * Devolve sempre "AAAA-MM-DD", ou "" se não for uma data real (31/02, 31 em
   * mês de 30 dias, 00/10...). "agora" existe para os testes; no site é a data de hoje.
   */
  function normalizarData(valor, agora) {
    if (typeof valor !== 'string') return '';
    const t = valor.trim();
    const ref = agora || new Date();
    let ano, mes, dia;
    let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
    if (m) {
      ano = Number(m[1]); mes = Number(m[2]); dia = Number(m[3]);
    } else {
      m = /^(\d{1,2})(?:\/(\d{1,2})(?:\/(\d{4}))?)?$/.exec(t);
      if (!m) return '';
      dia = Number(m[1]);
      mes = m[2] === undefined ? ref.getMonth() + 1 : Number(m[2]);
      ano = m[3] === undefined ? ref.getFullYear() : Number(m[3]);
    }
    if (ano < 2000 || ano > 2099) return '';
    const d = new Date(ano, mes - 1, dia);
    if (d.getFullYear() !== ano || d.getMonth() !== mes - 1 || d.getDate() !== dia) return '';
    return ano + '-' + dois(mes) + '-' + dois(dia);
  }

  /*
   * "2026-10-28" -> "28/10/2026" (para mostrar na tela).
   * Se "agora" for passado e a data for do ano atual, o ano é omitido: "28/10".
   */
  function dataParaTela(iso, agora) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof iso === 'string' ? iso : '');
    if (!m) return '';
    if (agora && Number(m[1]) === agora.getFullYear()) return m[3] + '/' + m[2];
    return m[3] + '/' + m[2] + '/' + m[1];
  }

  function gerarId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function montar(dados, id, agora) {
    const registro = {
      id: id,
      nome: capitalizarNome(texto(dados && dados.nome)),
      projeto: texto(dados && dados.projeto),
      horario: normalizarHorario(dados && dados.horario),
      data: normalizarData(dados && dados.data, agora),
      estado: normalizarEstado(texto(dados && dados.estado)),
      obs: texto(dados && dados.obs, LIMITE_OBS),
    };
    // "ordem" mantém cada registro no mesmo lugar em todos os aparelhos.
    const ordem = dados && dados.ordem;
    if (typeof ordem === 'number' && isFinite(ordem)) registro.ordem = ordem;
    return registro;
  }

  /*
   * Lista o que está errado no que o usuário digitou. Vazio = tudo certo.
   * Só o nome é obrigatório; horário e data podem ficar vazios, mas se forem
   * preenchidos precisam ser válidos (assim nada digitado é descartado em silêncio).
   */
  // "registros" (opcional) é a lista atual: serve para recusar nome repetido.
  // "idAtual" é o registro que está sendo editado (ele não conta como repetido de si mesmo);
  // se o nome dele não mudou, não é cobrado de novo (dados antigos com nome repetido seguem editáveis).
  function erros(dados, agora, registros, idAtual) {
    const lista = [];
    const nome = texto(dados && dados.nome);
    if (!nome) lista.push('nome-obrigatorio');
    else if (Array.isArray(registros)) {
      const chave = chaveNome(nome);
      const atual = registros.find(function (r) { return r.id === idAtual; });
      const mudou = !atual || chaveNome(atual.nome) !== chave;
      if (mudou && registros.some(function (r) { return r.id !== idAtual && chaveNome(r.nome) === chave; })) {
        lista.push('nome-duplicado');
      }
    }
    const h = dados && typeof dados.horario === 'string' ? dados.horario.trim() : '';
    if (h && !normalizarHorario(h)) lista.push('horario-invalido');
    const d = dados && typeof dados.data === 'string' ? dados.data.trim() : '';
    if (d && !normalizarData(d, agora)) lista.push('data-invalida');
    return lista;
  }

  function criarRegistro(dados, novoId, agora, registros) {
    const problemas = erros(dados, agora, registros);
    if (problemas.length) return { ok: false, erro: problemas[0], erros: problemas };
    return { ok: true, registro: completarData(montar(dados, (novoId || gerarId)(), agora), agora) };
  }

  // Devolve uma lista nova; a original não é alterada.
  // "ordem" é um número que só cresce, parecido com a hora em que o registro foi criado
  // (milissegundos). Serve para manter cada registro no mesmo lugar nos aparelhos e, nos
  // registros com horário e sem data, marca o momento em que o horário foi "armado":
  // na criação e sempre que o horário ou a data é alterado.
  function proximaOrdem(lista, agora) {
    const base = (agora || new Date()).getTime() - 1;
    return lista.reduce(function (m, r) { return Math.max(m, r.ordem || 0); }, base) + 1;
  }

  function editarRegistro(lista, id, dados, agora) {
    const indice = lista.findIndex(function (r) { return r.id === id; });
    if (indice === -1) return { ok: false, erro: 'nao-encontrado', erros: ['nao-encontrado'] };
    const problemas = erros(dados, agora, lista, id);
    if (problemas.length) return { ok: false, erro: problemas[0], erros: problemas };
    const registro = montar(dados, id, agora);
    if (typeof lista[indice].ordem === 'number') registro.ordem = lista[indice].ordem;
    const antes = lista[indice];
    // A data nunca é trocada em silêncio: quem decide o dia é o usuário (o app pergunta quando o horário muda).
    // Só uma data apagada é preenchida sozinha.
    completarData(registro, agora);
    const nova = lista.slice();
    nova[indice] = registro;
    return { ok: true, lista: nova, registro: registro };
  }

  /*
   * Edição em lote: troca HORÁRIO e ESTADO de vários registros de uma vez.
   *  Campo vazio NÃO MEXE no que o registro já tem. Com m.substituir ligado, o que foi digitado substitui tudo:
   *  campo vazio apaga (horário vazio apaga horário e dia; estado vazio apaga o estado).
   *  m.horario  novo horário;  m.estado  novo estado;
   *  m.dia      quando há novo horário: 'proximo' (padrão: próxima vez em que ele acontece),
   *             'manter' (cada registro fica com o dia que já tinha) ou 'outro' (o dia de m.data).
   * Nome, projeto e observação nunca mudam. Tudo ou nada: se algo for inválido, nenhum registro muda.
   * Devolve { ok, lista, registros } (registros = só os que de fato mudaram) ou { ok:false, erros }.
   */
  const NENHUM_ESTADO = '__nenhum__';

  function editarVarios(lista, ids, m, agora) {
    const alvo = lista.filter(function (r) { return ids.indexOf(r.id) !== -1; });
    if (!alvo.length) return { ok: false, erros: ['nenhum-selecionado'] };
    m = m || {};
    const cru = typeof m.horario === 'string' ? m.horario.trim() : '';
    const horario = cru ? normalizarHorario(cru) : '';
    if (cru && !horario) return { ok: false, erros: ['horario-invalido'] };
    // estado: vazio = não muda; NENHUM_ESTADO = limpa; senão o valor novo. "substituir" só apaga o horário (e o dia) quando ele vem vazio.
    const limpaEstado = m.estado === NENHUM_ESTADO;
    const estado = limpaEstado || typeof m.estado !== 'string' ? '' : texto(m.estado);
    const substituir = !!m.substituir;
    if (!substituir && !horario && !estado && !limpaEstado) return { ok: false, erros: ['nada-a-mudar'] };
    let dataFixa = '';
    if (horario && m.dia === 'outro') {
      dataFixa = normalizarData(typeof m.data === 'string' ? m.data : '', agora);
      if (!dataFixa) return { ok: false, erros: ['data-invalida'] };
    }
    let nova = lista;
    const mudados = [];
    alvo.forEach(function (r) {
      const dados = {
        nome: r.nome, projeto: r.projeto, obs: r.obs,
        horario: horario || (substituir ? '' : r.horario),
        data: !horario ? (substituir ? '' : r.data) : m.dia === 'manter' ? r.data : m.dia === 'outro' ? dataFixa : proximaData(horario, agora),
        estado: limpaEstado ? '' : estado || r.estado,
      };
      const res = editarRegistro(nova, r.id, dados, agora);
      if (!res.ok) return;
      nova = res.lista;
      const igual = ['horario', 'data', 'estado'].every(function (k) { return res.registro[k] === r[k]; });
      if (!igual) mudados.push(res.registro);
    });
    return { ok: true, lista: nova, registros: mudados };
  }

  function removerRegistro(lista, id) {
    const indice = lista.findIndex(function (r) { return r.id === id; });
    if (indice === -1) return { lista: lista, removido: null, indice: -1 };
    const nova = lista.slice();
    const removido = nova.splice(indice, 1)[0];
    return { lista: nova, removido: removido, indice: indice };
  }

  function restaurarRegistro(lista, removido, indice) {
    if (!removido || lista.some(function (r) { return r.id === removido.id || chaveNome(r.nome) === chaveNome(removido.nome); })) return lista;
    const nova = lista.slice();
    const posicao = Math.max(0, Math.min(indice, nova.length));
    nova.splice(posicao, 0, removido);
    return nova;
  }

  /*
   * Regra do destaque (relógio local do dispositivo):
   *  - sem horário: nunca destaca (uma data sozinha também não destaca);
   *  - horário com data: fica "atingido" a partir daquele dia e hora e continua assim depois,
   *    até você editar. Quando o usuário não digita a data, o sistema guarda a data de HOJE
   *    (ver completarData), então todo horário salvo tem dia certo: às 04:50, "9:40" é hoje
   *    09:40 (ainda não chegou); um horário que já passou hoje fica atingido na hora;
   *  - horário sem data (só dado cru, de fora): vale o dia de hoje.
   * O texto do estado nunca é tocado por esta regra.
   */
  function horarioAtingido(horario, agora, data) {
    const h = normalizarHorario(horario);
    if (!h) return false;
    const partes = h.split(':').map(Number);
    const ref = agora || new Date();
    const dia = normalizarData(data);
    if (dia) {
      const d = dia.split('-').map(Number);
      return ref.getTime() >= new Date(d[0], d[1] - 1, d[2], partes[0], partes[1], 0, 0).getTime();
    }
    return ref.getHours() * 60 + ref.getMinutes() >= partes[0] * 60 + partes[1];
  }

  // "2026-10-29" para o dia de "agora".
  // Quanto falta (em ms) até data + horário. null se não há horário ou se já chegou.
  function tempoRestante(horario, agora, data) {
    const h = normalizarHorario(horario);
    if (!h) return null;
    const p = h.split(':').map(Number);
    const ref = agora || new Date();
    const dia = normalizarData(data);
    const d = dia ? dia.split('-').map(Number) : [ref.getFullYear(), ref.getMonth() + 1, ref.getDate()];
    const falta = new Date(d[0], d[1] - 1, d[2], p[0], p[1], 0, 0).getTime() - ref.getTime();
    return falta > 0 ? falta : null;
  }

  // "faltam 2d 3h", "faltam 1h 05min", "faltam 12min 05s", "faltam 40s" (sem arredondar para cima).
  function formatarRestante(ms) {
    if (typeof ms !== 'number' || !(ms > 0)) return '';
    const t = Math.floor(ms / 1000);
    const d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60), seg = t % 60;
    let corpo;
    if (d > 0) corpo = d + 'd' + (h ? ' ' + h + 'h' : '');
    else if (h > 0) corpo = h + 'h' + (m ? ' ' + String(m).padStart(2, '0') + 'min' : '');
    else if (m > 0) corpo = m + 'min ' + String(seg).padStart(2, '0') + 's';
    else corpo = seg + 's';
    return 'faltam ' + corpo;
  }

  function hojeISO(agora) {
    const d = agora || new Date();
    return d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate());
  }

  // Dia automático: o da PRÓXIMA vez que o horário acontece a partir de agora (comparando só
  // até o minuto). 00:00 às 20:10 -> amanhã; 22:00 às 20:10 -> hoje; sem horário -> hoje.
  function proximaData(horario, agora) {
    const a = new Date((agora || new Date()).getTime());
    a.setSeconds(0, 0);
    if (!horario) return hojeISO(a);
    const p = horario.split(':').map(Number);
    const alvo = new Date(a.getFullYear(), a.getMonth(), a.getDate(), p[0], p[1], 0, 0);
    if (alvo.getTime() < a.getTime()) alvo.setDate(alvo.getDate() + 1);
    return hojeISO(alvo);
  }

  // A data é obrigatória: se não foi digitada, é preenchida sozinha.
  function completarData(registro, agora) {
    if (!registro.data) registro.data = proximaData(registro.horario, agora);
    return registro;
  }

  // Registro antigo (de antes da data automática): tem horário e nenhuma data. Mantém o que o
  // usuário já via: o dia da PRÓXIMA vez que o horário acontecia depois de criado (a "ordem" é
  // quase a hora de criação, em milissegundos). Sem isso, vale hoje.
  function dataDeRegistroAntigo(registro) {
    const o = registro.ordem;
    if (typeof o !== 'number' || o < 1577836800000) return hojeISO();
    const a = new Date(o);
    a.setSeconds(0, 0);
    const p = registro.horario.split(':').map(Number);
    const alvo = new Date(a.getFullYear(), a.getMonth(), a.getDate(), p[0], p[1], 0, 0);
    if (alvo.getTime() < a.getTime()) alvo.setDate(alvo.getDate() + 1);
    return hojeISO(alvo);
  }

  function salvar(armazenamento, lista) {
    try {
      armazenamento.setItem(CHAVE, JSON.stringify(lista));
      return true;
    } catch (e) {
      return false; // armazenamento bloqueado ou cheio
    }
  }

  /*
   * Limpa uma lista vinda de fora (armazenamento ou nuvem):
   * ignora o que não é registro, exige nome, corrige campos e evita ids repetidos.
   */
  function sanearLista(bruta) {
    if (!Array.isArray(bruta)) return [];
    const vistos = new Set();
    const saida = [];
    bruta.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      let id = typeof item.id === 'string' && item.id ? item.id : gerarId();
      if (vistos.has(id)) id = gerarId();
      const registro = montar(item, id);
      if (!registro.nome) return;
      if (!registro.data) registro.data = registro.horario ? dataDeRegistroAntigo(registro) : hojeISO();
      vistos.add(id);
      saida.push(registro);
    });
    return saida;
  }

  // Lê e limpa os dados salvos. Dado estragado ou estranho nunca quebra a página.
  // Registros antigos, sem os campos "data", "obs" ou "ordem", continuam funcionando.
  function carregar(armazenamento) {
    try {
      const bruto = armazenamento.getItem(CHAVE);
      if (!bruto) return [];
      return sanearLista(JSON.parse(bruto));
    } catch (e) {
      return [];
    }
  }

  const coletor = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

  // Ordem de exibição. Em qualquer modo, primeiro os LIVRE, depois os OK, depois os demais; dentro de cada grupo
  // vale o modo:
  //   'nome'    alfabética pelo nome, sem diferenciar maiúscula e acento ("Ágata" entre "Abel" e "Bia");
  //   'horario' do menor para o maior horário (08:00 antes de 19:00). Quem não tem horário vai
  //             para o fim do grupo, em ordem alfabética. Mesmo horário: a data (a mais cedo
  //             primeiro; sem data vem antes) e depois o nome.
  // Empate final: a ordem de criação e, por fim, o id (igual em todo aparelho).
  // 0 = LIVRE (o mais alto), 1 = OK, 2 = todos os outros.
  function grupo(r) {
    const t = tipoEstado(r.estado);
    return t === 'livre' ? 0 : t === 'ok' ? 1 : 2;
  }

  function comparar(modo) {
    return function (a, b) {
      const g = grupo(a) - grupo(b);
      if (g) return g;
      if (modo === 'horario') {
        // Sem horário vai para o fim. Com horário: o menor dia fica em cima; no mesmo dia, o menor horário.
        if (!a.horario !== !b.horario) return a.horario ? -1 : 1;
        const da = a.data || '', db = b.data || '';
        if (da !== db) {
          if (!da) return 1;
          if (!db) return -1;
          return da < db ? -1 : 1; // "AAAA-MM-DD" compara certo como texto
        }
        const ha = a.horario || '', hb = b.horario || '';
        if (ha !== hb) {
          if (!ha) return 1;
          if (!hb) return -1;
          return ha < hb ? -1 : 1; // "HH:MM"
        }
      }
      const n = coletor.compare(a.nome || '', b.nome || '');
      if (n) return n;
      const d = (a.ordem || 0) - (b.ordem || 0);
      if (d) return d;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    };
  }

  function ordenar(lista, modo) {
    return lista.slice().sort(comparar(modo === 'horario' ? 'horario' : 'nome'));
  }

  // Registros antigos, sem "ordem", ganham uma pela posição em que estão.
  function garantirOrdem(lista) {
    return lista.map(function (r, i) {
      return typeof r.ordem === 'number' ? r : Object.assign({}, r, { ordem: i + 1 });
    });
  }

  return {
    CHAVE: CHAVE,
    LIMITE: LIMITE,
    LIMITE_OBS: LIMITE_OBS,
    normalizarHorario: normalizarHorario,
    normalizarData: normalizarData,
    dataParaTela: dataParaTela,
    erros: erros,
    criarRegistro: criarRegistro,
    editarRegistro: editarRegistro,
    editarVarios: editarVarios,
    somarHoras: somarHoras,
    NENHUM_ESTADO: NENHUM_ESTADO,
    removerRegistro: removerRegistro,
    restaurarRegistro: restaurarRegistro,
    horarioAtingido: horarioAtingido,
    tempoRestante: tempoRestante,
    formatarRestante: formatarRestante,
    proximaData: proximaData,
    proximaOrdem: proximaOrdem,
    salvar: salvar,
    carregar: carregar,
    sanearLista: sanearLista,
    ordenar: ordenar,
    tipoEstado: tipoEstado,
    normalizarEstado: normalizarEstado,
    capitalizarNome: capitalizarNome,
    chaveNome: chaveNome,
    garantirOrdem: garantirOrdem,
  };
});
