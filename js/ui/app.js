/*
 * app.js — tela: mostra a tabela, captura cliques e confere os horários.
 * As regras (validar, editar, salvar) ficam em logica.js.
 * Textos digitados pelo usuário entram sempre via textContent / value,
 * nunca como HTML, para que nada digitado vire código na página.
 */
(function () {
  'use strict';

  const R = window.Registros;
  const H = window.Historico;
  const CHAVE_MIGRADO = 'registros:nuvem-migrado';

  const ICONES = {
    editar: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 2.5l3 3M2.5 13.5l.8-3.2 7.4-7.4 2.4 2.4-7.4 7.4-3.2.8z"/></svg>',
    excluir: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5h11M6 4.5V3a1 1 0 011-1h2a1 1 0 011 1v1.5M4 4.5l.6 8a1 1 0 001 .9h4.8a1 1 0 001-.9l.6-8M6.75 7v4M9.25 7v4"/></svg>',
    anotar: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 2.5h7l2 2v9h-9zM5.5 6.5h5M5.5 9h5M5.5 11.5h3"/></svg>',
    salvar: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg>',
    cancelar: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
    atingido: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M5.5 8.2l1.8 1.8 3.2-3.6"/></svg>',
  };

  const el = {
    relogio: document.getElementById('relogio'),
    segundos: document.getElementById('segundos'),
    data: document.getElementById('data'),
    filtros: document.getElementById('filtros'),
    novoCaixa: document.getElementById('novo-caixa'),
    abrirNovo: document.getElementById('abrir-novo'),
    aviso: document.getElementById('aviso'),
    form: document.getElementById('form-novo'),
    nome: document.getElementById('novo-nome'),
    projeto: document.getElementById('novo-projeto'),
    horario: document.getElementById('novo-horario'),
    dataNova: document.getElementById('novo-data'),
    estado: document.getElementById('novo-estado'),
    obs: document.getElementById('novo-obs'),
    caixa: document.getElementById('tabela-caixa'),
    corpo: document.getElementById('corpo'),
    vazio: document.getElementById('vazio'),
    toast: document.getElementById('toast'),
    toastTexto: document.getElementById('toast-texto'),
    desfazer: document.getElementById('toast-desfazer'),
    sync: document.getElementById('sync'),
    syncTexto: document.getElementById('sync-texto'),
    msg: document.getElementById('msg'),
    barraOrdem: document.getElementById('barra-ordem'),
    modoSelecao: document.getElementById('modo-selecao'),
    barraSel: document.getElementById('barra-selecao'),
    selContagem: document.getElementById('sel-contagem'),
    selTodos: document.getElementById('sel-todos'),
    selEditar: document.getElementById('sel-editar'),
    selSair: document.getElementById('sel-sair'),
    abrirHist: document.getElementById('abrir-historico'),
    hist: document.getElementById('historico'),
    histFechar: document.getElementById('hist-fechar'),
    histNome: document.getElementById('hist-nome'),
    histProjeto: document.getElementById('hist-projeto'),
    histTexto: document.getElementById('hist-texto'),
    histContagem: document.getElementById('hist-contagem'),
    histLista: document.getElementById('hist-lista'),
    histVazio: document.getElementById('hist-vazio'),
    histLimpar: document.getElementById('hist-limpar'),
    conf: document.getElementById('confirmar-limpar'),
    confCancelar: document.getElementById('conf-cancelar'),
    confApagar: document.getElementById('conf-apagar'),
  };

  const selecionados = new Set(); // ids marcados na edição em lote

  let armazenamento = null;
  try { armazenamento = window.localStorage; } catch (e) { armazenamento = null; }

  // Como a lista é ordenada: 'horario' (menor horário primeiro; padrão) ou 'nome' (alfabética).
  // A escolha fica guardada neste aparelho.
  const CHAVE_ORDEM = 'registros:ordenacao';
  let modoOrdem = 'horario';
  try { if (armazenamento && armazenamento.getItem(CHAVE_ORDEM) === 'nome') modoOrdem = 'nome'; } catch (e) { /* segue no padrão */ }
  // Ajuste: ao mudar só o horário, trocar o dia sozinho (padrão ligado). Fica guardado neste aparelho.
  const CHAVE_DIA_AUTO = 'registros:dia-auto';
  let diaAuto = true;
  try { if (armazenamento && armazenamento.getItem(CHAVE_DIA_AUTO) === '0') diaAuto = false; } catch (e) { /* segue ligado */ }
  function ordenarLista(l) { return R.ordenar(l, modoOrdem); }

  let lista = armazenamento ? ordenarLista(R.garantirOrdem(R.carregar(armazenamento))) : [];
  let nuvem = null; // adaptador do Firestore (nuvem.js); null = só neste aparelho
  let jaConectou = false; // já recebemos dados confirmados pelo servidor
  let statusTravadoAte = 0; // um erro fica visível por um tempo, sem ser apagado por "Sincronizado"
  let migrado = false; // os registros que já existiam só neste aparelho já foram para a nuvem
  try { migrado = !!armazenamento && armazenamento.getItem(CHAVE_MIGRADO) === '1'; } catch (e) { migrado = false; }
  let historico = (H && armazenamento) ? H.podar(H.carregar(armazenamento), new Date()) : [];
  const jaAtingido = new Map(); // id -> estava verde na última conferência (para registrar a chegada)
  let ultimoDia = null; // { id, data } para o botão do aviso de dia automático
  let ultimoExcluido = null; // { registro, indice } para o botão Desfazer
  let timerToast = null;
  let iniciado = false; // vira true depois da primeira desenhada da tela

  function entrando(tr) {
    tr.classList.add('entrando');
    setTimeout(function () { tr.classList.remove('entrando'); }, 450);
    return tr;
  }

  /* ---------- Persistência ---------- */
  // Sempre guarda uma cópia neste navegador (abre rápido e serve de reserva).
  function persistir() {
    const ok = armazenamento ? R.salvar(armazenamento, lista) : false;
    el.aviso.hidden = ok;
    if (window.RegistrosNotificacoes) window.RegistrosNotificacoes.agendar(lista);
  }

  function enviarGravar(reg) { if (nuvem) nuvem.gravar(reg); }
  function enviarApagar(id) { if (nuvem) nuvem.apagar(id); }

  // Novo registro vai para o fim da lista, em qualquer aparelho.
  function proximaOrdem() {
    return R.proximaOrdem(lista, new Date());
  }

  function mensagem(texto, ms) {
    el.msg.textContent = texto;
    el.msg.hidden = false;
    clearTimeout(mensagem.timer);
    mensagem.timer = setTimeout(function () { el.msg.hidden = true; }, ms || 7000);
  }

  /* ---------- Criação de elementos ---------- */
  function criar(tag, classe, texto) {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texto !== undefined) n.textContent = texto;
    return n;
  }

  function botao(acao, rotulo, icone, extra) {
    const b = criar('button', 'botao ' + (extra || 'botao-sutil'));
    b.type = 'button';
    b.dataset.acao = acao;
    b.insertAdjacentHTML('afterbegin', ICONES[icone]); // SVG fixo, sem dados do usuário
    b.appendChild(criar('span', 'rotulo-botao', rotulo));
    b.title = rotulo; // em telas médias só o ícone aparece; o título mostra o nome
    return b;
  }

  function celula(classe, rotulo) {
    const td = criar('td', classe);
    td.dataset.rotulo = rotulo;
    return td;
  }

  // Cada nome ganha uma cor própria e estável (sempre a mesma para o mesmo nome).
  function matiz(nome) {
    let n = 0;
    for (let i = 0; i < nome.length; i++) n = (n * 31 + nome.charCodeAt(i)) % 360;
    return n;
  }

  function celulaNome(valor, obs) {
    const td = celula('nome', 'Nome');
    const pessoa = criar('div', 'pessoa');
    const caixa = criar('input', 'sel-caixa');
    caixa.type = 'checkbox';
    caixa.setAttribute('aria-label', 'Selecionar ' + valor);
    pessoa.appendChild(caixa);
    const avatar = criar('span', 'avatar', Array.from(valor)[0].toUpperCase());
    avatar.setAttribute('aria-hidden', 'true');
    avatar.style.setProperty('--matiz', String(matiz(valor.toLowerCase())));
    pessoa.appendChild(avatar);
    const bloco = criar('div', 'nome-bloco');
    bloco.appendChild(criar('span', 'nome-texto', valor));
    pessoa.appendChild(bloco);
    td.appendChild(pessoa);
    return td;
  }

  // Observações ganham coluna própria; sem observação a célula fica vazia (nada aparece).
  function celulaObs(valor) {
    const td = celula('obs', 'Observações');
    if (valor) td.appendChild(criar('span', 'obs-texto', valor));
    return td;
  }

  function celulaEstado(valor) {
    const td = celula('estado', 'Estado');
    if (valor) {
      const tipo = R.tipoEstado(valor); // LIVRE = verde, OK = azul; o texto digitado não muda
      td.appendChild(criar('span', 'chip' + (tipo ? ' chip-' + tipo : ''), valor));
    } else {
      td.appendChild(criar('span', 'vazio-traco', '—'));
      td.appendChild(criar('span', 'so-leitor', 'sem valor'));
    }
    return td;
  }

  function celulaTexto(classe, rotulo, valor) {
    const td = celula(classe, rotulo);
    if (valor) {
      td.textContent = valor;
    } else {
      td.appendChild(criar('span', 'vazio-traco', '—'));
      td.appendChild(criar('span', 'so-leitor', 'sem valor'));
    }
    return td;
  }

  /* ---------- Linhas ---------- */
  function montarLinha(reg) {
    const tr = criar('tr');
    tr.dataset.id = reg.id;
    const tipoEst = R.tipoEstado(reg.estado);
    if (tipoEst) tr.classList.add('estado-' + tipoEst); // cor de fundo da linha: LIVRE (verde) ou OK (azul)

    tr.appendChild(celulaNome(reg.nome, reg.obs));
    if (selecionados.has(reg.id)) { tr.classList.add('selecionado'); tr.querySelector('.sel-caixa').checked = true; }
    tr.appendChild(celulaTexto('projeto', 'Projeto', reg.projeto));

    // Horário em cima; a data (quando existe) vai pequena logo abaixo.
    const tdHorario = celula('horario', 'Horário');
    if (reg.horario || reg.data) {
      const bloco = criar('div', 'hora-bloco');
      if (reg.horario) {
        const grupoHora = criar('div', 'hora-grupo');
        grupoHora.appendChild(criar('span', 'hora-texto', reg.horario));
        const selo = criar('span', 'selo');
        selo.hidden = true;
        selo.insertAdjacentHTML('afterbegin', ICONES.atingido);
        selo.appendChild(document.createTextNode('Atingido'));
        grupoHora.appendChild(selo);
        grupoHora.appendChild(criar('span', 'faltam'));
        bloco.appendChild(grupoHora);
        const barra = criar('div', 'barra');
        barra.setAttribute('aria-hidden', 'true');
        barra.appendChild(criar('i'));
        bloco.appendChild(barra);
      }
      if (reg.data) bloco.appendChild(criar('span', 'data-texto', R.dataParaTela(reg.data, new Date())));
      tdHorario.appendChild(bloco);
    } else {
      tdHorario.appendChild(criar('span', 'vazio-traco', '—'));
      tdHorario.appendChild(criar('span', 'so-leitor', 'sem valor'));
    }
    tr.appendChild(tdHorario);

    tr.appendChild(celulaEstado(reg.estado));
    tr.appendChild(celulaObs(reg.obs));

    const tdAcoes = celula('acoes', 'Ações');
    const grupo = criar('div', 'acoes-grupo');
    grupo.appendChild(botao('editar', 'Editar', 'editar'));
    const bNotas = botao('anotacoes', 'Anotações', 'anotar');
    bNotas.appendChild(criar('span', 'contagem-nota'));
    grupo.appendChild(bNotas);
    grupo.appendChild(botao('excluir', 'Excluir', 'excluir', 'botao-sutil botao-perigo'));
    tdAcoes.appendChild(grupo);
    tr.appendChild(tdAcoes);
    atualizarContagemNotas(tr, reg.id);

    aplicarDestaque(tr, R.horarioAtingido(reg.horario, new Date(), reg.data));
    atualizarFaltam(tr, reg, new Date());
    return tr;
  }

  // Anotações (anotacoes-tela.js) por registro: o botão mostra quantas existem.
  function notasDe() { return window.RegistrosAnotacoesTela || null; }
  function atualizarContagemNotas(tr, id) {
    const T = notasDe();
    const n = T ? T.contar(id) : 0;
    const marca = tr.querySelector('.contagem-nota');
    if (!marca) return;
    marca.textContent = n ? String(n) : '';
    const b = marca.closest('button');
    if (b) b.setAttribute('aria-label', n ? 'Anotações (' + n + ')' : 'Anotações');
  }
  window.addEventListener('registros:notas', function () {
    Array.prototype.forEach.call(el.corpo.children, function (tr) { if (tr.dataset.id) atualizarContagemNotas(tr, tr.dataset.id); });
  });

  const MENSAGEM = {
    nome: 'O nome não pode ficar vazio.',
    horario: 'Horário inválido. Use 19 ou 19:30.',
    data: 'Data inválida. Use o dia (27) ou dia/mês (27/10).',
  };

  let contadorCampos = 0;

  // Campo de edição com o rótulo sempre visível em cima (e "(opcional)" quando for o caso).
  /*
   * Estado: só LIVRE ou OK (ou nenhum), escolhido numa lista que abre ao clicar. O campo escondido continua
   * guardando o valor (o resto do código lê input.value como antes). Um valor antigo diferente (ex.: "Em uso")
   * ganha uma opção própria para não se perder ao editar. A lista é criada só quando abre, fora das tabelas
   * e caixas (para nada cortar), dentro do <dialog> quando o campo está numa janela.
   */
  function seletorEstado(input, comNaoMudar) {
    const inicial = R.normalizarEstado((input.value || '').trim());
    // Com "comNaoMudar" (Editar vários): '' = Não mudar e NENHUM_ESTADO = apagar o estado.
    const opcoes = (comNaoMudar ? [['', 'Não mudar', 'nao-mudar'], [R.NENHUM_ESTADO, 'Nenhum', 'nenhum']] : [['', 'Nenhum', 'nenhum']])
      .concat([['LIVRE', 'LIVRE', 'livre'], ['OK', 'OK', 'ok']]);
    if (inicial && !R.tipoEstado(inicial)) opcoes.push([inicial, inicial, 'outro']);
    const grupo = criar('div', 'seletor-estado');
    const gatilho = criar('button', 'gatilho-estado');
    gatilho.type = 'button';
    gatilho.setAttribute('aria-haspopup', 'listbox');
    gatilho.setAttribute('aria-expanded', 'false');
    gatilho.setAttribute('aria-label', 'Estado');
    const texto = criar('span', 'gatilho-texto');
    const seta = criar('span', 'gatilho-seta');
    seta.setAttribute('aria-hidden', 'true');
    gatilho.appendChild(texto);
    gatilho.appendChild(seta);
    grupo.appendChild(gatilho);
    let menu = null;
    grupo.repintar = pintar;

    function pintar() {
      const o = opcoes.filter(function (x) { return x[0] === input.value; })[0] || opcoes[0];
      texto.textContent = o[1];
      gatilho.className = 'gatilho-estado opcao-' + o[2];
    }
    function fechar(devolverFoco) {
      if (!menu) return;
      const saindo = menu;
      menu = null;
      if (saindo.animate && !SEM_MOVIMENTO.matches) {
        saindo.style.pointerEvents = 'none';
        saindo.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-3px) scale(0.98)' }], { duration: 110, easing: 'ease-in' }).onfinish = function () { saindo.remove(); };
      } else saindo.remove();
      gatilho.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', fora, true);
      window.removeEventListener('resize', posicionar);
      window.removeEventListener('scroll', posicionar, true);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', posicionar);
      if (devolverFoco) gatilho.focus();
    }
    // Embaixo do campo (ou em cima, se não couber). Reposiciona se a tela mexer (teclado fechando, rolagem), em vez de fechar:
    // fechar aí "engolia" o primeiro toque. Se um ancestral prende o "fixed", corrige a diferença.
    function posicionar() {
      if (!menu) return;
      menu.style.left = '0px';
      menu.style.top = '0px';
      const origem = menu.getBoundingClientRect();
      const r = gatilho.getBoundingClientRect();
      const alto = menu.offsetHeight;
      const altura = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      const cabeEmbaixo = r.bottom + 6 + alto <= altura || r.top < alto + 12;
      menu.style.minWidth = Math.max(r.width, 128) + 'px';
      menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8)) - origem.left + 'px';
      menu.style.top = (cabeEmbaixo ? r.bottom + 6 : r.top - alto - 6) - origem.top + 'px';
    }
    function fora(ev) { if (menu && !menu.contains(ev.target) && !gatilho.contains(ev.target)) fechar(false); }
    function escolher(valor) { input.value = valor; pintar(); fechar(true); }
    function abrir() {
      if (menu) return;
      // Teclado do celular aberto num campo de texto cobre a lista: tira o foco do campo para ele fechar. A lista se reposiciona sozinha (resize).
      const ativo = document.activeElement;
      if (ativo && ativo !== gatilho && ativo.matches && ativo.matches('input, textarea')) {
        // No Android só o blur() às vezes não fecha o teclado; "somente leitura" por um instante garante.
        const eraLeitura = ativo.readOnly;
        ativo.readOnly = true;
        ativo.blur();
        if (!eraLeitura) setTimeout(function () { ativo.readOnly = false; }, 300);
      }
      menu = criar('div', 'menu-estado');
      menu.setAttribute('role', 'listbox');
      menu.setAttribute('aria-label', 'Estado');
      opcoes.forEach(function (o) {
        const b = criar('button', 'item-estado opcao-' + o[2], o[1]);
        b.type = 'button';
        b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', o[0] === input.value ? 'true' : 'false');
        b.dataset.valor = o[0];
        menu.appendChild(b);
      });
      if (menu.showPopover) menu.popover = 'manual'; // camada superior: nada corta a lista (nem a janela Editar vários)
      (input.closest('dialog') || document.body).appendChild(menu);
      if (menu.showPopover) menu.showPopover();
      posicionar();
      gatilho.setAttribute('aria-expanded', 'true');
      document.addEventListener('pointerdown', fora, true);
      window.addEventListener('resize', posicionar);
      window.addEventListener('scroll', posicionar, true);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', posicionar);
      const marcado = menu.querySelector('[aria-selected="true"]') || menu.firstChild;
      marcado.focus({ preventScroll: true });
      menu.addEventListener('click', function (ev) { const b = ev.target.closest('.item-estado'); if (b) escolher(b.dataset.valor); });
      menu.addEventListener('keydown', function (ev) {
        const itens = Array.prototype.slice.call(menu.children);
        const i = itens.indexOf(document.activeElement);
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar(true); return; }
        if (ev.key === 'Tab') { fechar(false); return; }
        const mover = ev.key === 'ArrowDown' ? i + 1 : ev.key === 'ArrowUp' ? i - 1 : ev.key === 'Home' ? 0 : ev.key === 'End' ? itens.length - 1 : null;
        if (mover === null) return;
        ev.preventDefault();
        itens[(mover + itens.length) % itens.length].focus();
      });
    }
    // Abre no toque (pointerdown), não ao soltar: se o campo de cima perde o foco e a tela se mexe, o "click" cairia em outro lugar.
    // O click só vale para o teclado (Enter/Espaço), que chega com detail 0.
    gatilho.addEventListener('mousedown', function (ev) { ev.preventDefault(); }); // não deixa o botão roubar o foco da lista que acabou de abrir
    gatilho.addEventListener('pointerdown', function (ev) { if (ev.button === 0 || ev.pointerType === 'touch') { if (menu) fechar(false); else abrir(); } });
    gatilho.addEventListener('click', function (ev) { if (ev.detail === 0) { if (menu) fechar(false); else abrir(); } });
    gatilho.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); abrir(); }
      if (ev.key === 'Escape' && menu) { ev.preventDefault(); ev.stopPropagation(); fechar(true); }
    });

    input.value = inicial;
    input.type = 'hidden';
    if (input.parentNode) input.parentNode.replaceChild(grupo, input);
    grupo.appendChild(input);
    pintar();
    if (input.form) input.form.addEventListener('reset', function () { setTimeout(function () { input.value = ''; pintar(); }, 0); });
    return grupo;
  }

  function comRotulo(rotulo, opcional, input) {
    input.id = 'ed-' + (++contadorCampos);
    const caixa = criar('div', 'campo-edicao');
    const l = criar('label', 'rotulo-edicao', rotulo);
    l.htmlFor = input.id;
    if (opcional) l.appendChild(criar('span', 'opcional', ' (opcional)'));
    caixa.appendChild(l);
    caixa.appendChild(input);
    return caixa;
  }

  function entradaTexto(nome, valor, limite, placeholder) {
    const input = criar('input');
    input.type = 'text';
    input.name = nome;
    input.value = valor;
    input.maxLength = limite;
    input.autocomplete = 'off';
    if (placeholder) input.placeholder = placeholder;
    return input;
  }

  // Botão "+5h" dentro do campo de horário, à direita (06:30 + 5h = 11:30). Envolve o campo que já está na página.
  function atalhosHoras(input) {
    const caixa = criar('span', 'campo-hora');
    input.parentNode.insertBefore(caixa, input);
    caixa.appendChild(input);
    const b = criar('button', 'atalho-hora', '+5h');
    b.type = 'button';
    b.setAttribute('aria-label', 'Somar 5 horas ao horário');
    // Não rouba o foco do campo (o teclado não pisca) e vale já no toque.
    b.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
    b.addEventListener('click', function () {
      // Vazio: parte da hora de agora (agora + 5h). Texto inválido: não mexe.
      let base = input.value;
      if (!base.trim()) { const d = new Date(); base = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
      const soma = R.somarHoras(base, 5);
      if (!soma) { input.focus(); return; }
      const novo = soma.slice(0, 4) + '0'; // minutos sempre terminam em 0 (12:45 -> 12:40), também no horário digitado
      input.value = novo;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    caixa.appendChild(b);
    // Limpar: só o horário. Aparece apenas com o campo preenchido (CSS :placeholder-shown, por isso o placeholder nunca fica vazio).
    if (!input.placeholder) input.placeholder = ' ';
    const l = criar('button', 'atalho-hora atalho-limpar', '×');
    l.type = 'button';
    l.title = 'Limpar horário';
    l.setAttribute('aria-label', 'Limpar horário');
    l.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
    l.addEventListener('click', function () {
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    caixa.appendChild(l);
  }

  // Campo de edição com máscara (horário ou data), com seu rótulo e a mensagem de erro.
  function entradaMascarada(td, nome, rotulo, opcional, valor, tipoMascara, placeholder, tamanho) {
    const input = criar('input');
    input.type = 'text';
    input.name = nome;
    input.value = valor;
    input.placeholder = placeholder;
    input.maxLength = tamanho;
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.dataset.mascara = tipoMascara;
    td.appendChild(comRotulo(rotulo, opcional, input));
    if (tipoMascara === 'hora') atalhosHoras(input);
    td.appendChild(mensagemErro(nome));
  }

  function mensagemErro(campo) {
    const p = criar('p', 'erro', MENSAGEM[campo]);
    p.dataset.campo = campo;
    p.dataset.padrao = MENSAGEM[campo];
    p.hidden = true;
    p.setAttribute('role', 'alert');
    return p;
  }

  function montarLinhaEdicao(reg) {
    const tr = criar('tr', 'editando');
    tr.dataset.id = reg.id;

    const tdNome = celula('nome', 'Nome');
    const pilhaNome = criar('div', 'pilha');
    const inputNome = entradaTexto('nome', reg.nome, R.LIMITE, '');
    inputNome.autocapitalize = 'sentences';
    pilhaNome.appendChild(comRotulo('Nome', false, inputNome));
    pilhaNome.appendChild(mensagemErro('nome'));
    tdNome.appendChild(pilhaNome);
    tr.appendChild(tdNome);

    const tdProjeto = celula('projeto', 'Projeto');
    tdProjeto.appendChild(comRotulo('Projeto', true, entradaTexto('projeto', reg.projeto, R.LIMITE, '')));
    tr.appendChild(tdProjeto);

    // Horário e data (ambos opcionais) dividem a mesma coluna, um embaixo do outro.
    const tdHorario = celula('horario', 'Horário');
    const pilha = criar('div', 'pilha');
    entradaMascarada(pilha, 'horario', 'Horário', true, reg.horario, 'hora', '19 ou 19:30', 5);
    entradaMascarada(pilha, 'data', 'Data', false, R.dataParaTela(reg.data, new Date()), 'data', 'automática', 10);
    tdHorario.appendChild(pilha);
    tr.appendChild(tdHorario);

    const tdEstado = celula('estado', 'Estado');
    tdEstado.appendChild(comRotulo('Estado', true, seletorEstado(entradaTexto('estado', reg.estado, R.LIMITE, ''))));
    tr.appendChild(tdEstado);

    const tdObs = celula('obs', 'Observações');
    tdObs.appendChild(comRotulo('Observações', true, entradaTexto('obs', reg.obs, R.LIMITE_OBS, '')));
    tr.appendChild(tdObs);

    const tdAcoes = celula('acoes', 'Ações');
    const grupo = criar('div', 'acoes-grupo');
    grupo.appendChild(botao('salvar', 'Salvar', 'salvar', 'botao-primario'));
    grupo.appendChild(botao('cancelar', 'Cancelar', 'cancelar'));
    tdAcoes.appendChild(grupo);
    tr.appendChild(tdAcoes);

    return tr;
  }

  function aplicarDestaque(tr, atingido) {
    if (tr.classList.contains('atingido') !== atingido) {
      tr.classList.toggle('atingido', atingido);
      // Pequeno pulso só quando o horário chega com a página aberta (não ao carregar).
      if (atingido && iniciado) {
        tr.classList.add('chegou');
        setTimeout(function () { tr.classList.remove('chegou'); }, 1700);
      }
    }
    const selo = tr.querySelector('.selo');
    if (selo && selo.hidden === atingido) selo.hidden = !atingido;
  }

  // "faltam 1h 05min" ao lado do horário enquanto ele não chega; some quando chega.
  function atualizarFaltam(tr, reg, agora) {
    const el2 = tr.querySelector('.faltam');
    if (!el2) return;
    const restante = R.tempoRestante(reg.horario, agora, reg.data);
    const texto = R.formatarRestante(restante);
    if (el2.textContent !== texto) el2.textContent = texto;
    // Barra: enche conforme o horário se aproxima (janela de 24 h); cheia quando chega.
    const barra = tr.querySelector('.barra > i');
    if (barra) {
      const pct = restante === null ? 100 : Math.round(100 * Math.max(0, Math.min(1, 1 - restante / 86400000)));
      const w = pct + '%';
      if (barra.style.width !== w) barra.style.width = w;
    }
  }

  function iguais(a, b) {
    return !!a && ['nome', 'projeto', 'horario', 'data', 'estado', 'obs'].every(function (k) { return a[k] === b[k]; });
  }

  /*
   * Põe a tabela de acordo com a lista nova mexendo só no que mudou.
   * Assim, uma atualização vinda de outro aparelho não derruba a linha
   * que você está editando nem tira o foco do campo.
   */
  function aplicarLista(nova) {
    const antigas = new Map(lista.map(function (r) { return [r.id, r]; }));
    const linhas = new Map();
    Array.prototype.forEach.call(el.corpo.children, function (tr) { linhas.set(tr.dataset.id, tr); });
    lista = nova;
    let cursor = el.corpo.firstElementChild;
    nova.forEach(function (reg) {
      const atual = linhas.get(reg.id);
      linhas.delete(reg.id);
      const emEdicao = !!atual && atual.classList.contains('editando');
      if (atual && (emEdicao || iguais(antigas.get(reg.id), reg))) {
        if (atual === cursor) cursor = cursor.nextElementSibling;
        else el.corpo.insertBefore(atual, cursor);
        return;
      }
      const nova_tr = montarLinha(reg);
      if (!atual && iniciado) entrando(nova_tr);
      if (atual) {
        if (atual === cursor) cursor = atual.nextElementSibling;
        atual.remove();
      }
      el.corpo.insertBefore(nova_tr, cursor);
    });
    linhas.forEach(function (tr) { tr.remove(); }); // registros que sumiram em outro aparelho
    atualizarVazio();
  }

  function atualizarVazio() {
    const vazia = lista.length === 0;
    el.vazio.hidden = !vazia;
    el.caixa.hidden = vazia;
    el.barraOrdem.hidden = vazia;
    el.novoCaixa.classList.toggle('sem-fechar', vazia); // sem registros não há botão "Novo registro" para reabrir: o × some
    if (vazia && !el.novoCaixa.classList.contains('aberto')) abrirFormNovo(true); // sem registros, o formulário já aparece
    atualizarResumo(new Date());
  }

  function plural(n, singular, pluralTxt) {
    return n + ' ' + (n === 1 ? singular : pluralTxt);
  }

  /* ---------- Filtro por estado (Todos / Livre / OK / Atingido) ---------- */
  let filtro = 'todos';

  function passaFiltro(reg, agora) {
    if (filtro === 'todos') return true;
    if (filtro === 'atingido') return R.horarioAtingido(reg.horario, agora, reg.data);
    return R.tipoEstado(reg.estado) === filtro;
  }

  // Número que mudou: o novo sobe de baixo e o filtro dá um pulso com um anel na cor do estado.
  function animarContagem(b) {
    if (!b.animate) return;
    b.animate([{ transform: 'translateY(0.7em) scale(0.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    const chip = b.closest('.filtro');
    if (chip) chip.animate([
      { scale: 1, boxShadow: '0 0 0 0 color-mix(in oklab, var(--c, var(--anel)) 60%, transparent)' },
      { scale: 1.1, offset: 0.3 },
      { scale: 1, boxShadow: '0 0 0 0.6rem color-mix(in oklab, var(--c, var(--anel)) 0%, transparent)' }
    ], { duration: 560, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }

  function atualizarResumo(agora) {
    const total = lista.length;
    el.filtros.hidden = total === 0;
    if (total === 0) return;
    const cont = { todos: total, livre: 0, ok: 0, atingido: 0 };
    lista.forEach(function (r) {
      const t = R.tipoEstado(r.estado);
      if (t === 'livre') cont.livre++;
      else if (t === 'ok') cont.ok++;
      if (R.horarioAtingido(r.horario, agora, r.data)) cont.atingido++;
    });
    Object.keys(cont).forEach(function (k) {
      const b = document.getElementById('f-' + k);
      if (b && b.textContent !== String(cont[k])) { b.textContent = String(cont[k]); animarContagem(b); }
    });
    Array.prototype.forEach.call(el.filtros.querySelectorAll('button[data-filtro]'), function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.filtro === filtro));
    });
    // Esconde as linhas que não combinam (a que está em edição fica sempre à vista).
    Array.prototype.forEach.call(el.corpo.children, function (tr) {
      const reg = achar(tr.dataset.id);
      tr.hidden = !!reg && !tr.classList.contains('editando') && !passaFiltro(reg, agora);
    });
  }

  el.filtros.addEventListener('click', function (ev) {
    const b = ev.target.closest('button[data-filtro]');
    if (!b) return;
    filtro = b.dataset.filtro;
    atualizarResumo(new Date());
  });

  /* ---------- Movimento ---------- */
  const SEM_MOVIMENTO = { matches: false }; // animações sempre ligadas (pedido do dono do app)
  // Linha que sai: some e fecha o vão (altura), em vez de a lista "pular" para cima.
  function sairLinha(tr) {
    if (SEM_MOVIMENTO.matches || !tr.animate) { tr.remove(); return; }
    const h = tr.getBoundingClientRect().height;
    tr.style.pointerEvents = 'none';
    tr.style.overflow = 'hidden';
    const a = tr.animate([
      { opacity: 1, transform: 'none', height: h + 'px' },
      { opacity: 0, transform: 'translateX(0.75rem)', height: h + 'px', offset: 0.5 },
      { opacity: 0, transform: 'translateX(0.75rem)', height: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' }
    ], { duration: 340, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
    a.onfinish = function () { tr.remove(); };
  }

  /* ---------- Celular: nunca abrir o teclado sozinho ---------- */
  // No toque, o teclado só abre quando a pessoa toca num campo de texto. No computador o foco automático continua.
  const TOQUE = window.matchMedia ? window.matchMedia('(pointer: coarse)') : { matches: false };
  function foco(campo) { if (!TOQUE.matches && campo) campo.focus(); }
  // showModal() foca o primeiro campo do diálogo; no toque o campo fica "somente leitura" por um instante, para o teclado não abrir.
  // De onde a janela "cresce": o centro do último botão tocado (o diálogo abre saindo dele, não do nada).
  let origemToque = null;
  document.addEventListener('pointerdown', function (ev) {
    const b = ev.target.closest && ev.target.closest('button');
    if (b) { const r = b.getBoundingClientRect(); origemToque = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  }, true);
  function origemDaJanela(d) {
    if (origemToque && d.offsetWidth) {
      d.style.setProperty('--ox', Math.round(origemToque.x - d.offsetLeft) + 'px');
      d.style.setProperty('--oy', Math.round(origemToque.y - d.offsetTop) + 'px');
    }
  }
  window.origemDaJanela = origemDaJanela;
  function abrirModal(d) {
    const campos = TOQUE.matches ? Array.prototype.slice.call(d.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea')).filter(function (c) { return !c.readOnly; }) : [];
    campos.forEach(function (c) { c.readOnly = true; });
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    origemDaJanela(d);
    if (campos.length) { if (campos.indexOf(document.activeElement) !== -1) document.activeElement.blur(); campos.forEach(function (c) { c.readOnly = false; }); }
  }

  /* ---------- Novo registro: o formulário abre e fecha pelo botão ---------- */
  function abrirFormNovo(abrir) {
    el.novoCaixa.classList.toggle('aberto', abrir);
    if (abrir) el.novoCaixa.removeAttribute('inert'); else el.novoCaixa.setAttribute('inert', '');
    el.abrirNovo.setAttribute('aria-expanded', String(abrir));
    if (abrir) setTimeout(function () { foco(el.nome); }, 120);
  }
  el.abrirNovo.addEventListener('click', function () { abrirFormNovo(!el.novoCaixa.classList.contains('aberto')); });
  // Fechar sem o botão "Novo registro": ×, ou Esc com o foco dentro do formulário. O foco volta ao botão que abriu.
  function fecharFormNovo() { abrirFormNovo(false); el.abrirNovo.focus(); }
  document.getElementById('fechar-novo').addEventListener('click', fecharFormNovo);
  el.novoCaixa.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !ev.defaultPrevented && !document.querySelector('.menu-estado')) { ev.preventDefault(); fecharFormNovo(); }
  });

  /* ---------- Ordenar por horário ou por nome ---------- */
  function mostrarModoOrdem() {
    Array.prototype.forEach.call(el.barraOrdem.querySelectorAll('button[data-ordem]'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.ordem === modoOrdem ? 'true' : 'false');
    });
  }

  el.barraOrdem.addEventListener('click', function (ev) {
    const b = ev.target.closest('button[data-ordem]');
    if (!b || b.dataset.ordem === modoOrdem) return;
    modoOrdem = b.dataset.ordem;
    try { if (armazenamento) armazenamento.setItem(CHAVE_ORDEM, modoOrdem); } catch (e) { /* só não guarda */ }
    mostrarModoOrdem();
    aplicarLista(ordenarLista(lista));
  });

  /* ---------- Histórico ---------- */
  const ROTULO_TIPO = { criado: 'Criado', editado: 'Editado', excluido: 'Excluído', atingido: 'Horário atingido' };

  // Apaga do histórico o que passou de 1 dia útil. Roda ao abrir, ao registrar e a cada minuto.
  function podarHistorico() {
    if (!H) return;
    const nova = H.podar(historico, new Date());
    if (nova === historico) return;
    historico = nova;
    if (armazenamento) H.salvar(armazenamento, historico);
    if (el.hist.open) desenharHistorico();
  }

  function registrar(tipo, reg, mudancas) {
    if (!H) return;
    historico = H.podar(historico, new Date());
    historico = H.adicionar(historico, {
      t: Date.now(), tipo: tipo, id: reg.id, nome: reg.nome, projeto: reg.projeto, horario: reg.horario,
      data: reg.data, estado: reg.estado, obs: reg.obs, mudancas: mudancas || [],
    });
    if (armazenamento) H.salvar(armazenamento, historico);
    if (el.hist.open) desenharHistorico();
  }

  function valorDoHistorico(campo, v) {
    if (!v) return '—';
    return campo === 'data' ? R.dataParaTela(v, new Date()) : v;
  }

  function quandoTexto(t) {
    return new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function desenharHistorico() {
    const filtrado = H.filtrar(historico, { nome: el.histNome.value, projeto: el.histProjeto.value, texto: el.histTexto.value });
    el.histLista.textContent = '';
    filtrado.forEach(function (e) {
      const li = criar('li', 'hist-item');
      const etiqueta = criar('span', 'hist-etiqueta', ROTULO_TIPO[e.tipo]);
      etiqueta.dataset.tipo = e.tipo;
      li.appendChild(etiqueta);
      li.appendChild(criar('span', 'hist-nome', e.nome));
      li.appendChild(criar('span', 'hist-quando', quandoTexto(e.t)));
      // Como o registro estava: é nisso que Projeto e Buscar procuram, então fica à vista.
      const resumo = [['projeto', e.projeto], ['horario', e.horario], ['data', e.data], ['estado', e.estado], ['obs', e.obs]]
        .filter(function (par) { return par[1]; });
      if (resumo.length) {
        const p = criar('p', 'hist-resumo');
        resumo.forEach(function (par, i) {
          if (i) p.appendChild(document.createTextNode(' · '));
          p.appendChild(criar('b', null, H.ROTULO_CAMPO[par[0]] + ': '));
          p.appendChild(document.createTextNode(valorDoHistorico(par[0], par[1])));
        });
        li.appendChild(p);
      }
      if (e.mudancas.length) {
        const ul = criar('ul', 'hist-mudancas');
        e.mudancas.forEach(function (m) {
          const item = criar('li');
          item.appendChild(criar('b', null, H.ROTULO_CAMPO[m.campo] + ': '));
          item.appendChild(document.createTextNode(valorDoHistorico(m.campo, m.de) + ' → ' + valorDoHistorico(m.campo, m.para)));
          ul.appendChild(item);
        });
        li.appendChild(ul);
      }
      const apagar = criar('button', 'botao botao-sutil hist-apagar');
      apagar.type = 'button';
      apagar.setAttribute('aria-label', 'Apagar esta entrada: ' + ROTULO_TIPO[e.tipo] + ' ' + e.nome);
      apagar.innerHTML = ICONES.excluir;
      apagar.addEventListener('click', function () {
        historico = H.remover(historico, e);
        if (armazenamento) H.salvar(armazenamento, historico);
        desenharHistorico();
        if (!historico.length) foco(el.histTexto);
      });
      li.appendChild(apagar);
      el.histLista.appendChild(li);
    });
    const filtrando = el.histNome.value.trim() !== '' || el.histProjeto.value.trim() !== '' || el.histTexto.value.trim() !== '';
    el.histContagem.textContent = historico.length
      ? (filtrando ? filtrado.length + ' de ' + historico.length + ' entradas' : historico.length + (historico.length === 1 ? ' entrada' : ' entradas'))
      : '';
    el.histVazio.hidden = filtrado.length > 0;
    el.histVazio.textContent = historico.length ? 'Nada encontrado com esses filtros.' : 'Ainda não há nada no histórico. Criar, editar e excluir registros aparece aqui.';
    el.histLimpar.disabled = !historico.length;
  }

  function abrirHistorico() {
    podarHistorico();
    desenharHistorico();
    abrirModal(el.hist);
    foco(el.histTexto);
  }

  function fecharHistorico() {
    if (typeof el.hist.close === 'function') el.hist.close(); else el.hist.removeAttribute('open');
    el.abrirHist.focus();
  }

  if (H) {
    el.abrirHist.addEventListener('click', abrirHistorico);
    el.histFechar.addEventListener('click', fecharHistorico);
    // Clique fora da janela (no fundo escuro) fecha.
    el.hist.addEventListener('click', function (ev) { if (ev.target === el.hist) fecharHistorico(); });
    [el.histNome, el.histProjeto, el.histTexto].forEach(function (c) { c.addEventListener('input', desenharHistorico); });
    // Limpar tudo pede confirmação numa janela própria.
    el.histLimpar.addEventListener('click', function () {
      if (typeof el.conf.showModal === 'function') el.conf.showModal(); else el.conf.setAttribute('open', '');
      el.confCancelar.focus();
    });
    function fecharConfirmacao() {
      if (typeof el.conf.close === 'function') el.conf.close(); else el.conf.removeAttribute('open');
    }
    el.confCancelar.addEventListener('click', function () { fecharConfirmacao(); el.histLimpar.focus(); });
    el.conf.addEventListener('click', function (ev) { if (ev.target === el.conf) fecharConfirmacao(); });
    el.confApagar.addEventListener('click', function () {
      historico = [];
      if (armazenamento) H.salvar(armazenamento, historico);
      fecharConfirmacao();
      desenharHistorico();
      foco(el.histTexto);
    });
    setInterval(podarHistorico, 60000);
  } else {
    el.abrirHist.hidden = true;
  }

  function achar(id) {
    return lista.find(function (r) { return r.id === id; });
  }

  /* ---------- Relógio e destaque automático ---------- */
  /* ---------- Aviso na aba: bolinha verde no ícone e "(1)" no título ---------- */
  // Só para horários que chegam enquanto você NÃO está olhando a aba (em outra aba, outra janela ou
  // minimizado). Volta ao normal quando você volta para a aba. Sem horário novo, sem bolinha.
  const avisados = new Set();
  const TITULO_BASE = document.title;
  const ICONE_AVISO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#5b4bff"/>' +
    '<rect x="10" y="15" width="30" height="8" rx="4" fill="#fff"/><rect x="10" y="28" width="20" height="8" rx="4" fill="#fff" fill-opacity=".72"/>' +
    '<rect x="10" y="41" width="12" height="8" rx="4" fill="#fff" fill-opacity=".48"/>' +
    '<circle cx="45" cy="45" r="18" fill="#22c55e" stroke="#fff" stroke-width="5"/></svg>');

  function olhandoAba() {
    return !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus());
  }
  function mostrarAviso() {
    const n = avisados.size;
    document.title = n ? '(' + n + ') ' + TITULO_BASE : TITULO_BASE;
    Array.prototype.forEach.call(document.querySelectorAll('link[rel~="icon"]'), function (l) {
      if (l.dataset.original === undefined) l.dataset.original = l.getAttribute('href') + '|' + (l.getAttribute('type') || '');
      if (n) {
        l.setAttribute('type', 'image/svg+xml');
        l.setAttribute('href', ICONE_AVISO);
      } else {
        const p = l.dataset.original.split('|');
        l.setAttribute('href', p[0]);
        if (p[1]) l.setAttribute('type', p[1]); else l.removeAttribute('type');
      }
    });
  }
  function avisarChegada(id) {
    if (olhandoAba()) return;
    avisados.add(id);
    mostrarAviso();
  }
  function limparAviso() {
    if (!avisados.size || !olhandoAba()) return;
    avisados.clear();
    mostrarAviso();
  }
  window.addEventListener('focus', limparAviso);
  document.addEventListener('visibilitychange', limparAviso);

  function verificarHorarios() {
    const agora = new Date();

    const hora = String(agora.getHours()).padStart(2, '0') + ':' + String(agora.getMinutes()).padStart(2, '0');
    if (el.relogio.textContent !== hora) {
      el.relogio.textContent = hora;
      el.data.textContent = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    }
    el.segundos.textContent = ':' + String(agora.getSeconds()).padStart(2, '0');

    const linhas = el.corpo.children;
    for (let i = 0; i < linhas.length; i++) {
      const tr = linhas[i];
      if (tr.classList.contains('editando')) continue; // não mexe em quem está sendo editado
      const reg = achar(tr.dataset.id);
      if (reg) {
        const atingido = R.horarioAtingido(reg.horario, agora, reg.data);
        aplicarDestaque(tr, atingido);
        atualizarFaltam(tr, reg, agora);
        if (jaAtingido.get(reg.id) === false && atingido) { registrar('atingido', reg); avisarChegada(reg.id); }
        jaAtingido.set(reg.id, atingido);
      }
    }
    atualizarResumo(agora);
  }

  /* ---------- Adicionar ---------- */
  const CAMPO_DO_ERRO = { 'nome-obrigatorio': 'nome', 'nome-duplicado': 'nome', 'horario-invalido': 'horario', 'data-invalida': 'data' };
  const TEXTO_DUPLICADO = 'Já existe um registro com esse nome. Use outro nome.';

  // Mostra (ou limpa) o erro de cada campo dentro do formulário ou da linha em edição.
  function mostrarErros(escopo, codigos) {
    const comErro = codigos.map(function (c) { return CAMPO_DO_ERRO[c]; });
    let primeiro = null;
    ['nome', 'horario', 'data'].forEach(function (campo) {
      const input = escopo.querySelector('input[name="' + campo + '"]');
      const msg = escopo.querySelector('.erro[data-campo="' + campo + '"]');
      if (!input || !msg) return;
      const tem = comErro.indexOf(campo) !== -1;
      msg.textContent = campo === 'nome' && codigos.indexOf('nome-duplicado') !== -1 ? TEXTO_DUPLICADO : (msg.dataset.padrao || msg.textContent);
      msg.hidden = !tem;
      input.setAttribute('aria-invalid', tem ? 'true' : 'false');
      if (tem && !primeiro) primeiro = input;
    });
    if (primeiro) primeiro.focus();
  }

  // A lista é sempre exibida em ordem alfabética (OK em cima); um registro novo entra no lugar certo.
  function registrarNovo(registro) {
    aplicarLista(ordenarLista(lista.concat(registro)));
    persistir();
    enviarGravar(registro);
    registrar('criado', registro);
    jaAtingido.set(registro.id, R.horarioAtingido(registro.horario, new Date(), registro.data));
    mostrarLinha(registro.id);
  }

  function mostrarLinha(id) {
    const tr = el.corpo.querySelector('tr[data-id="' + id + '"]');
    if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
  }

  el.form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    const res = R.criarRegistro({
      nome: el.nome.value,
      projeto: el.projeto.value,
      horario: el.horario.value,
      data: el.dataNova.value,
      estado: el.estado.value,
      obs: el.obs.value,
    }, undefined, undefined, lista);
    if (!res.ok) {
      mostrarErros(el.form, res.erros);
      return;
    }
    mostrarErros(el.form, []);
    res.registro.ordem = proximaOrdem();
    registrarNovo(res.registro);
    el.form.reset();
    filtro = 'todos';
    foco(el.nome);
  });

  /* ---------- Máscaras: horário (HH:MM) e data (DD/MM/AAAA) ---------- */
  // Você digita só números; os separadores entram sozinhos (1730 vira 17:30).
  function mascara(tipo, valor) {
    if (tipo === 'hora') {
      const bruto = valor.replace(/[^\d:]/g, '');
      // Se você digitou os dois pontos, eles são respeitados: 1:30 continua 1:30.
      if (bruto.indexOf(':') !== -1) {
        const p = bruto.split(':');
        return p[0].slice(0, 2) + ':' + p[1].slice(0, 2);
      }
      const d = bruto;
      // 930 só pode ser 9:30 (a hora 93 não existe), então a hora fica com 1 dígito.
      if (d.length >= 3 && Number(d.slice(0, 2)) > 23) return d[0] + ':' + d.slice(1, 3);
      const s = d.slice(0, 4);
      return s.length > 2 ? s.slice(0, 2) + ':' + s.slice(2) : s;
    }
    // Data: "/", "." ou "-" digitados viram "/" e são respeitados (5/12 continua 5/12).
    const bruto = valor.replace(/[^\d/.\-\s]/g, '').replace(/[.\-\s]+/g, '/');
    if (bruto.indexOf('/') !== -1) {
      const p = bruto.split('/');
      let dia = p[0];
      let mes = p[1];
      let ano = p[2];
      // O que passar do tamanho de uma parte segue para a próxima (28/102 -> 28/10/2).
      if (dia.length > 2) { mes = dia.slice(2) + (mes || ''); dia = dia.slice(0, 2); }
      if (mes !== undefined && mes.length > 2) { ano = mes.slice(2) + (ano || ''); mes = mes.slice(0, 2); }
      let saida = dia;
      if (mes !== undefined) saida += '/' + mes;
      if (ano !== undefined) saida += '/' + ano.slice(0, 4);
      return saida;
    }
    const s = bruto.slice(0, 8);
    if (s.length > 4) return s.slice(0, 2) + '/' + s.slice(2, 4) + '/' + s.slice(4);
    if (s.length > 2) return s.slice(0, 2) + '/' + s.slice(2);
    return s;
  }

  // Ao sair do campo, mostra o valor que será guardado: 19 vira 19:00, 27 vira 27/10.
  document.addEventListener('focusout', function (ev) {
    const campo = ev.target;
    // "livre" e "ok" (de qualquer jeito) passam a LIVRE e OK assim que você sai do campo.
    if (campo && campo.tagName === 'INPUT' && campo.name === 'estado' && R.tipoEstado(campo.value)) {
      campo.value = campo.value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toUpperCase();
    }
    if (!campo || campo.tagName !== 'INPUT' || !campo.dataset.mascara || !campo.value.trim()) return;
    if (campo.dataset.mascara === 'hora') {
      const h = R.normalizarHorario(campo.value);
      if (h) campo.value = h;
    } else {
      const agora = new Date();
      const d = R.normalizarData(campo.value, agora);
      if (d) campo.value = R.dataParaTela(d, agora);
    }
  });

  // Vale para o formulário e para as linhas em edição.
  document.addEventListener('input', function (ev) {
    const campo = ev.target;
    if (!campo || campo.tagName !== 'INPUT') return;
    // A primeira letra do nome é sempre maiúscula: minúscula não chega a ficar no campo.
    if (campo.name === 'nome' && campo.value) {
      const certo = R.capitalizarNome(campo.value);
      if (certo !== campo.value) {
        const ini = campo.selectionStart, fim = campo.selectionEnd;
        campo.value = certo;
        try { campo.setSelectionRange(ini, fim); } catch (e) { /* campo sem seleção */ }
      }
    }
    if (campo.dataset.mascara) {
      const formatado = mascara(campo.dataset.mascara, campo.value);
      if (formatado !== campo.value) campo.value = formatado;
    }
    // Ao voltar a digitar num campo com erro, o aviso some.
    if (campo.getAttribute('aria-invalid') === 'true') {
      const escopo = campo.closest('form, tr');
      const msg = escopo && escopo.querySelector('.erro[data-campo="' + campo.name + '"]');
      campo.setAttribute('aria-invalid', 'false');
      if (msg) msg.hidden = true;
    }
  });

  /* ---------- Editar, salvar, cancelar, excluir ---------- */
  function iniciarEdicao(tr) {
    const reg = achar(tr.dataset.id);
    if (!reg) return;
    const nova = montarLinhaEdicao(reg);
    tr.replaceWith(nova);
    foco(nova.querySelector('input'));
  }

  // Mudou o horário e a data ficou como estava: o dia passa a ser a próxima vez que o horário acontece
  // (sem perguntar). Devolve esse dia (ISO) ou '' quando a data deve ficar como está.
  function diaAutomatico(antes, valor) {
    if (!antes || !diaAuto) return '';
    const agora = new Date();
    const horario = R.normalizarHorario(valor('horario'));
    const dataCampo = R.normalizarData(valor('data'), agora);
    if (!horario || horario === antes.horario || !dataCampo || dataCampo !== antes.data) return '';
    const sugerida = R.proximaData(horario, agora);
    return sugerida === antes.data ? '' : sugerida;
  }

  function salvarEdicao(tr, diaEscolhido) {
    const id = tr.dataset.id;
    const valor = function (nome) { return tr.querySelector('input[name="' + nome + '"]').value; };
    const antes = achar(id);
    const auto = diaEscolhido ? '' : diaAutomatico(antes, valor);
    diaEscolhido = diaEscolhido || auto;
    const res = R.editarRegistro(lista, id, {
      nome: valor('nome'),
      projeto: valor('projeto'),
      horario: valor('horario'),
      data: diaEscolhido ? R.dataParaTela(diaEscolhido, new Date()) : valor('data'),
      estado: valor('estado'),
      obs: valor('obs'),
    });
    if (!res.ok) {
      mostrarErros(tr, res.erros);
      return;
    }
    lista = res.lista;
    persistir();
    enviarGravar(res.registro);
    const mudancas = H ? H.diferencas(antes, res.registro) : [];
    if (mudancas.length) registrar('editado', res.registro, mudancas);
    // Mudou o horário ou a data: o "atingido" é recalculado do zero. Se o novo horário já passou,
    // a chegada é anotada no histórico agora; se ainda vai chegar, é anotada quando chegar.
    if (!antes || antes.horario !== res.registro.horario || antes.data !== res.registro.data) jaAtingido.set(res.registro.id, false);
    const nova = montarLinha(res.registro);
    tr.replaceWith(nova);
    aplicarLista(ordenarLista(lista)); // nome ou estado podem ter mudado: reposiciona a linha
    const salva = el.corpo.querySelector('tr[data-id="' + res.registro.id + '"]') || nova;
    salva.classList.add('salvo'); // anel rápido: confirma que salvou
    setTimeout(function () { salva.classList.remove('salvo'); }, 900);
    atualizarResumo(new Date());
    nova.querySelector('[data-acao="editar"]').focus();
    mostrarLinha(res.registro.id);
    if (auto) {
      const hoje = new Date();
      mostrarToast('Horário vale para o dia ' + R.dataParaTela(auto, hoje) + '.', 'Mudar para ' + R.dataParaTela(antes.data, hoje));
      ultimoDia = { id: res.registro.id, data: antes.data };
    }
  }

  function cancelarEdicao(tr) {
    const reg = achar(tr.dataset.id);
    if (!reg) return;
    const nova = montarLinha(reg);
    tr.replaceWith(nova);
    nova.querySelector('[data-acao="editar"]').focus();
  }

  // Pede confirmação numa janela antes de excluir. Cancelar (ou Esc, ou clicar fora) não apaga nada.
  function excluir(tr) {
    const reg = achar(tr.dataset.id);
    const dlg = document.getElementById('confirmar-excluir');
    if (!reg || !dlg) { excluirAgora(tr); return; }
    const cancelar = document.getElementById('exc-cancelar'), confirmar = document.getElementById('exc-confirmar');
    const nNotas = notasDe() ? notasDe().contar(reg.id) : 0;
    document.getElementById('exc-texto').textContent = 'O registro "' + reg.nome + '" será excluído' +
      (nNotas ? ', junto com ' + (nNotas === 1 ? 'a anotação dele' : 'as ' + nNotas + ' anotações dele') : '') +
      '. Logo depois você ainda pode clicar em Desfazer.';
    function fechar() {
      cancelar.onclick = confirmar.onclick = dlg.onclick = null;
      if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
    }
    cancelar.onclick = function () {
      fechar();
      const b = tr.querySelector('[data-acao="excluir"]'); if (b) b.focus();
    };
    dlg.onclick = function (ev) { if (ev.target === dlg) cancelar.onclick(); };
    confirmar.onclick = function () { fechar(); excluirAgora(tr); };
    abrirModal(dlg);
    cancelar.focus();
  }

  (function () {
    const dlg = document.getElementById('ajustes'), sw = document.getElementById('aj-dia-auto');
    document.getElementById('abrir-ajustes').addEventListener('click', function () { sw.checked = diaAuto; abrirModal(dlg); });
    sw.addEventListener('change', function () {
      diaAuto = sw.checked;
      try { if (armazenamento) armazenamento.setItem(CHAVE_DIA_AUTO, diaAuto ? '1' : '0'); } catch (e) { /* só vale nesta sessão */ }
    });
    document.getElementById('aj-fechar').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });
  })();

  function excluirAgora(tr) {
    if (!tr.isConnected) return;
    const res = R.removerRegistro(lista, tr.dataset.id);
    if (!res.removido) return;
    lista = res.lista;
    persistir();
    enviarApagar(res.removido.id);
    registrar('excluido', res.removido);
    jaAtingido.delete(res.removido.id);
    sairLinha(tr);
    atualizarVazio();
    ultimoExcluido = { registro: res.removido, indice: res.indice, notas: notasDe() ? notasDe().tirar(res.removido.id) : [] };
    mostrarToast('Excluído: ' + res.removido.nome);
    foco(el.nome);
  }

  el.corpo.addEventListener('click', function (ev) {
    const alvo = ev.target.closest('button[data-acao]');
    if (!alvo) return;
    const tr = alvo.closest('tr');
    switch (alvo.dataset.acao) {
      case 'editar': iniciarEdicao(tr); break;
      case 'anotacoes': { const reg = achar(tr.dataset.id); if (reg && notasDe()) notasDe().abrir(reg.id, reg.nome, alvo); break; }
      case 'salvar': salvarEdicao(tr); break;
      case 'cancelar': cancelarEdicao(tr); break;
      case 'excluir': excluir(tr); break;
    }
  });

  // Enter salva e Esc cancela enquanto a linha está em edição.
  el.corpo.addEventListener('keydown', function (ev) {
    const tr = ev.target.closest('tr.editando');
    if (!tr || ev.target.tagName !== 'INPUT') return;
    if (ev.key === 'Enter') { ev.preventDefault(); salvarEdicao(tr); }
    if (ev.key === 'Escape') { ev.preventDefault(); cancelarEdicao(tr); }
  });

  /* ---------- Edição em lote (só horário e estado) ---------- */
  function atualizarBarraSelecao() {
    const n = selecionados.size;
    el.selContagem.textContent = n === 1 ? '1 selecionado' : n + ' selecionados';
    el.selEditar.disabled = n === 0;
    el.selTodos.textContent = n > 0 && n === lista.length ? 'Nenhum' : 'Todos';
  }

  function marcar(tr, marcado) {
    if (marcado) selecionados.add(tr.dataset.id); else selecionados.delete(tr.dataset.id);
    tr.classList.toggle('selecionado', marcado);
    const c = tr.querySelector('.sel-caixa'); if (c) c.checked = marcado;
    atualizarBarraSelecao();
  }

  function definirModoSelecao(ligado) {
    document.body.classList.toggle('modo-selecao', ligado);
    el.modoSelecao.setAttribute('aria-pressed', String(ligado));
    el.barraSel.hidden = !ligado;
    if (!ligado) {
      selecionados.clear();
      Array.prototype.forEach.call(el.corpo.children, function (tr) {
        tr.classList.remove('selecionado');
        const c = tr.querySelector('.sel-caixa'); if (c) c.checked = false;
      });
    }
    atualizarBarraSelecao();
  }

  el.modoSelecao.addEventListener('click', function () { definirModoSelecao(!document.body.classList.contains('modo-selecao')); });
  el.selSair.addEventListener('click', function () { definirModoSelecao(false); el.modoSelecao.focus(); });
  el.selTodos.addEventListener('click', function () {
    const todos = selecionados.size !== lista.length;
    Array.prototype.forEach.call(el.corpo.children, function (tr) { if (tr.dataset.id && !tr.hidden) marcar(tr, todos); });
  });
  // A caixa ou a linha inteira (fora dos botões e campos) marca e desmarca.
  el.corpo.addEventListener('click', function (ev) {
    if (!document.body.classList.contains('modo-selecao') || ev.target.closest('button, a')) return;
    const tr = ev.target.closest('tr');
    if (!tr || !tr.dataset.id || tr.classList.contains('editando')) return;
    if (ev.target.classList.contains('sel-caixa')) marcar(tr, ev.target.checked);
    else marcar(tr, !selecionados.has(tr.dataset.id));
  });

  const lote = {
    dlg: document.getElementById('editar-varios'),
    form: document.getElementById('ev-form'),
    texto: document.getElementById('ev-texto'),
    horario: document.getElementById('ev-horario'),
    dia: document.getElementById('ev-dia'),
    diaProximo: document.getElementById('ev-dia-proximo'),
    data: document.getElementById('ev-data'),
    estado: document.getElementById('ev-estado'),
    substituir: document.getElementById('ev-substituir'),
    erro: document.getElementById('ev-erro'),
  };
  seletorEstado(el.estado);
  atalhosHoras(el.horario);
  const seletorLote = seletorEstado(lote.estado, true);
  atalhosHoras(lote.horario);
  const MSG_LOTE = {
    'horario-invalido': 'Horário inválido. Use 19 ou 19:30.',
    'data-invalida': 'Dia inválido. Use 27 ou 27/10.',
    'nenhum-selecionado': 'Nenhum registro selecionado.',
    'nada-a-mudar': 'Preencha o horário, escolha um estado ou ligue "Apagar o horário se vazio".',
  };

  // "Vazio" muda de sentido conforme a opção: sem ela não mexe; com ela apaga.
  function atualizarModoLote() {
    const apaga = lote.substituir.checked;
    lote.form.querySelectorAll('[data-ev-dica]').forEach(function (d) { d.textContent = apaga ? '(vazio = apaga)' : '(vazio = não muda)'; });
    seletorLote.repintar();
    lote.erro.hidden = true;
  }
  lote.substituir.addEventListener('change', atualizarModoLote);

  function escolhaDia() { const r = lote.form.querySelector('input[name="ev-dia"]:checked'); return r ? r.value : 'proximo'; }

  // O bloco "Em que dia?" só aparece quando há um horário válido digitado.
  function atualizarDiaLote() {
    const h = R.normalizarHorario(lote.horario.value);
    lote.dia.hidden = !h;
    if (h) {
      const agora = new Date();
      lote.diaProximo.textContent = 'Próxima vez que ' + h + ' acontece (dia ' + R.dataParaTela(R.proximaData(h, agora), agora) + ')';
    }
  }

  function abrirLote() {
    if (!selecionados.size) return;
    lote.form.reset();
    lote.erro.hidden = true;
    lote.texto.textContent = 'Vale para ' + (selecionados.size === 1 ? '1 registro' : selecionados.size + ' registros') +
      '. Horário vazio não muda nada, a não ser que você ligue "Apagar o horário se vazio"; no estado, escolha "Não mudar" ou "Nenhum" (apaga). Nome, projeto e observações não mudam.';
    atualizarDiaLote();
    setTimeout(atualizarModoLote, 0); // depois do reset do formulário
    abrirModal(lote.dlg);
    foco(lote.horario);
  }

  function fecharLote() {
    if (typeof lote.dlg.close === 'function') lote.dlg.close(); else lote.dlg.removeAttribute('open');
  }

  el.selEditar.addEventListener('click', abrirLote);
  document.getElementById('ev-cancelar').addEventListener('click', fecharLote);
  lote.horario.addEventListener('input', atualizarDiaLote);
  lote.data.addEventListener('input', function () { lote.form.querySelector('input[name="ev-dia"][value="outro"]').checked = true; });

  lote.form.addEventListener('submit', function (e) {
    e.preventDefault();
    const agora = new Date();
    const antes = new Map(lista.map(function (r) { return [r.id, r]; }));
    const res = R.editarVarios(lista, Array.from(selecionados), {
      horario: lote.horario.value, dia: escolhaDia(), data: lote.data.value, estado: lote.estado.value, substituir: lote.substituir.checked,
    }, agora);
    if (!res.ok) {
      lote.erro.textContent = MSG_LOTE[res.erros[0]] || 'Não foi possível aplicar.';
      lote.erro.hidden = false;
      return;
    }
    lista = res.lista;
    persistir();
    res.registros.forEach(function (reg) {
      enviarGravar(reg);
      const antigo = antes.get(reg.id);
      const mudancas = H ? H.diferencas(antigo, reg) : [];
      if (mudancas.length) registrar('editado', reg, mudancas);
      if (!antigo || antigo.horario !== reg.horario || antigo.data !== reg.data) jaAtingido.set(reg.id, false);
      const tr = Array.prototype.find.call(el.corpo.children, function (t) { return t.dataset.id === reg.id; });
      if (tr) tr.replaceWith(montarLinha(reg)); // aplicarLista só reposiciona: a linha mudada é refeita aqui
    });
    fecharLote();
    definirModoSelecao(false);
    aplicarLista(ordenarLista(lista));
    atualizarResumo(new Date());
    mensagem(res.registros.length === 0 ? 'Nada mudou: os registros já estavam assim.'
      : res.registros.length === 1 ? '1 registro atualizado.' : res.registros.length + ' registros atualizados.');
    el.modoSelecao.focus();
  });

  /* ---------- Desfazer exclusão ---------- */
  function mostrarToast(mensagem, rotulo) {
    ultimoDia = null;
    el.desfazer.textContent = rotulo || 'Desfazer';
    el.toastTexto.textContent = mensagem;
    clearTimeout(timerSaidaToast);
    el.toast.classList.remove('saindo');
    el.toast.hidden = false;
    clearTimeout(timerToast);
    timerToast = setTimeout(esconderToast, 7000);
  }

  let timerSaidaToast = null;
  function esconderToast() {
    ultimoExcluido = null;
    ultimoDia = null;
    if (el.toast.hidden || el.toast.classList.contains('saindo')) return;
    if (SEM_MOVIMENTO.matches) { el.toast.hidden = true; return; }
    el.toast.classList.add('saindo'); // sai em 180 ms (mais rápido que entra)
    timerSaidaToast = setTimeout(function () { el.toast.hidden = true; el.toast.classList.remove('saindo'); }, 180);
  }

  el.desfazer.addEventListener('click', function () {
    if (ultimoDia) { // volta o dia que o registro tinha antes da edição
      const d = ultimoDia, reg = achar(d.id);
      esconderToast();
      if (!reg) return;
      const res = R.editarRegistro(lista, d.id, { nome: reg.nome, projeto: reg.projeto, horario: reg.horario,
        data: R.dataParaTela(d.data, new Date()), estado: reg.estado, obs: reg.obs });
      if (!res.ok) return;
      aplicarLista(ordenarLista(res.lista)); // aplicarLista compara com a lista antiga e atualiza a linha
      persistir();
      enviarGravar(res.registro);
      jaAtingido.set(res.registro.id, false);
      atualizarResumo(new Date());
      return;
    }
    if (!ultimoExcluido) return;
    const item = ultimoExcluido;
    const restaurada = R.restaurarRegistro(lista, item.registro, item.indice);
    if (restaurada === lista) { // já existe outro registro com esse nome: desfazer duplicaria
      esconderToast();
      mensagem('Não foi possível desfazer: já existe um registro chamado ' + item.registro.nome + '.');
      return;
    }
    lista = ordenarLista(restaurada);
    persistir();
    enviarGravar(item.registro);
    if (item.notas && item.notas.length && notasDe()) notasDe().devolver(item.notas);
    if (H) { // desfazer = a exclusão não aconteceu: tira a entrada dela do histórico
      const i = historico.findIndex(function (e) { return e.tipo === 'excluido' && e.id === item.registro.id; });
      if (i !== -1) {
        historico = historico.slice(0, i).concat(historico.slice(i + 1));
        if (armazenamento) H.salvar(armazenamento, historico);
      }
    }
    const posicao = lista.findIndex(function (r) { return r.id === item.registro.id; });
    el.corpo.insertBefore(entrando(montarLinha(item.registro)), el.corpo.children[posicao] || null);
    atualizarVazio();
    clearTimeout(timerToast);
    esconderToast();
  });

  /* ---------- Nuvem (Firestore): só liga se o nuvem.js carregar ---------- */
  function definirStatus(tipo, texto) {
    el.sync.hidden = false;
    el.sync.dataset.tipo = tipo;
    el.syncTexto.textContent = texto;
  }

  let ultimoMeta = null;   // a última situação conhecida da nuvem, para reavaliar o status depois
  let timerStatus = null;
  function statusPorMeta(meta) {
    if (meta) ultimoMeta = meta;
    else if (!ultimoMeta) return;
    meta = ultimoMeta;
    if (Date.now() < statusTravadoAte) {
      // Um erro está à mostra: quando ele vencer, o status volta a refletir a situação real
      // (antes, a bolinha verde só voltava na próxima mudança, e às vezes nunca).
      clearTimeout(timerStatus);
      if (isFinite(statusTravadoAte)) timerStatus = setTimeout(function () { statusPorMeta(null); }, statusTravadoAte - Date.now() + 50);
      return;
    }
    if (meta.doCache && !jaConectou) definirStatus('espera', 'Conectando à nuvem…');
    else if (meta.doCache) definirStatus('aviso', 'Sem conexão. Alterações ficam salvas aqui e seguem quando voltar. Com internet ok, confira se um bloqueador de anúncios está bloqueando o Firebase.');
    else if (meta.pendente) definirStatus('espera', 'Enviando alterações…');
    else definirStatus('ok', 'Sincronizado');
  }

  function receber(brutos, meta) {
    const daNuvem = R.sanearLista(brutos);
    let nova = daNuvem;
    // Primeira vez neste aparelho: o que já existia só aqui sobe para a nuvem (nada se perde).
    if (!migrado) {
      const ids = new Set(daNuvem.map(function (r) { return r.id; }));
      const faltam = lista.filter(function (r) { return !ids.has(r.id); });
      if (faltam.length) { nuvem.gravarVarios(faltam); nova = daNuvem.concat(faltam); }
      migrado = true;
      try { armazenamento.setItem(CHAVE_MIGRADO, '1'); } catch (e) { /* sem armazenamento: tudo bem */ }
    }
    if (!meta.doCache) jaConectou = true;
    aplicarLista(ordenarLista(nova));
    persistir();
    statusPorMeta(meta);
  }

  window.RegistrosApp = {
    nuvemCarregando: function () { definirStatus('espera', 'Conectando à nuvem…'); },
    nuvemFalhou: function () {
      definirStatus('aviso', 'Nuvem indisponível. Salvando só neste aparelho.');
    },
    reavaliarStatus: function () { if (nuvem) statusPorMeta(null); },
    nuvemErro: function (codigo) {
      if (codigo === 'permission-denied') {
        definirStatus('erro', 'O banco bloqueou o acesso. Publique as regras do Firestore (veja o LEIA-ME).');
        statusTravadoAte = Date.now() + 60000;
      } else {
        definirStatus('erro', 'Erro ao sincronizar. Salvando neste aparelho.');
        statusTravadoAte = Date.now() + 20000;
      }
    },
    conectar: function (adaptador) {
      nuvem = adaptador;
      definirStatus('espera', 'Conectando à nuvem…');
      nuvem.observar(receber, function (codigo) {
        window.RegistrosApp.nuvemErro(codigo);
        statusTravadoAte = Infinity; // a escuta parou; o erro não pode sumir
        nuvem = null; // volta ao modo só deste aparelho
      });
      setTimeout(function () {
        if (!jaConectou && nuvem && Date.now() >= statusTravadoAte) {
          definirStatus('aviso', 'Sem conexão. Alterações ficam salvas aqui e seguem quando voltar. Com internet ok, confira se um bloqueador de anúncios está bloqueando o Firebase.');
        }
      }, 10000);
    },
  };

  /* ---------- Início ---------- */
  mostrarModoOrdem();
  aplicarLista(lista);
  persistir();
  verificarHorarios();
  iniciado = true;
  if (window.RegistrosNotificacoes) window.RegistrosNotificacoes.agendar(lista);

  // Voltou a internet ou o app voltou para a frente: confere de novo o que a bolinha deve mostrar.
  window.addEventListener('online', function () { window.RegistrosApp.reavaliarStatus(); });
  setInterval(verificarHorarios, 1000);
  // Abas em segundo plano podem pausar o relógio: confere assim que a página volta.
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { verificarHorarios(); window.RegistrosApp.reavaliarStatus(); }
  });
  window.addEventListener('pageshow', verificarHorarios);

  // Mesma página aberta em duas abas: acompanha as mudanças da outra,
  // para uma aba não apagar o que a outra salvou.
  window.addEventListener('storage', function (ev) {
    if (ev.key !== R.CHAVE || !armazenamento || nuvem) return; // com a nuvem, ela mesma avisa
    aplicarLista(ordenarLista(R.garantirOrdem(R.carregar(armazenamento))));
    verificarHorarios();
  });

  // Permite "Instalar app" no Chrome (sw.js não guarda cache nenhum). Só vale em http(s), não ao abrir o arquivo direto.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* sem instalação, o site funciona igual */ });
    });
  }
})();
