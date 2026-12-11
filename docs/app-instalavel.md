# App instalável

O site pode ser instalado como app, com ícone próprio e janela sem barra de endereço (no Android, na tela inicial).

- **Precisa de um endereço https** (o site já publicado). Abrindo o arquivo `index.html` direto do computador **não** instala.
- **Android (Chrome):** abra o site > menu ⋮ > **Instalar app** (ou "Adicionar à tela inicial"). Pode aparecer sozinho um aviso "Instalar".
- **Computador (Chrome ou Edge):** ícone de instalar no canto direito da barra de endereço, ou menu > **Instalar Registros**.
- **Não guarda cache.** O `sw.js` é mínimo de propósito: não salva nenhuma página nem arquivo, então o app instalado sempre carrega a versão mais nova do site (não repete o problema de ficar preso numa versão antiga). O preço é que **sem internet o app não abre**.
- A senha e a sessão (24 h, ou 30 dias se marcar "Manter conectado") continuam valendo no app (o app pode ter armazenamento separado do Chrome comum e pedir a senha uma vez).
- **Se aparecer "Não é possível instalar o app":** abra `instalar.html` no endereço do seu site (o mesmo do `index.html`, trocando o final). Ela confere, no seu aparelho, endereço https, manifesto, ícones e service worker, mostra ✓ ou ✗ para cada um e tem o botão **Instalar agora** quando o Chrome libera. Confira também que **todos** os arquivos novos foram enviados ao site (`manifest.webmanifest`, `sw.js`, `assets/icons/icone-192.png`, `assets/icons/icone-512.png`, `assets/icons/icone-512-maskable.png`). Se já instalou antes, desinstale o app antigo e limpe os dados do site no Chrome.
- **Barras do Android (modo `standalone`):** o `manifest.webmanifest` usa `"display": "standalone"`, então o app instalado mostra a barra de notificações no topo e a barra de navegação (botões) embaixo, ambas na cor do fundo do app (`theme_color` e `background_color` iguais ao fundo escuro). O site desvia de recortes de tela (`viewport-fit=cover`). **Para mudar o modo no app já instalado é preciso desinstalar e instalar de novo.** Se você preferir o app em tela cheia, sem as barras, troque `standalone` por `fullscreen`, publique e reinstale.
- **Cores:** `theme_color` e `background_color` do manifesto (e `theme-color` no `index.html`) usam a cor do fundo do site, clara ou escura.
- Depois de atualizar os arquivos no site, feche e abra o app para pegar a versão nova.

## Atualizar o app sem reinstalar

- **Reinstalar só é preciso quando muda o manifesto** (modo de tela cheia, ícones, cores, nome). Para tudo o resto (telas, regras, botões novos), basta **publicar os arquivos no site**.
- O app instalado abre o site pela internet e o `sw.js` confere com o servidor a cada arquivo, ignorando a cópia velha do navegador (o GitHub Pages deixa arquivos em cache por uns 10 minutos). Nada é guardado no aparelho.
- **Aviso automático:** o site compara o número em `js/versao.js` com o publicado, ao abrir, a cada 5 minutos e quando você volta para o app. Se houver versão nova, aparece **"Há uma versão nova do site. [Atualizar]"** no topo. Tocar em Atualizar recarrega já na versão nova.
- **Manual:** no rodapé da página aparece a **Versão** e o botão **Verificar atualização**.
- **Número automático (GitHub Pages):** o fluxo `.github/workflows/site.yml` roda os testes, carimba `js/versao.js` com dia + número da execução + commit (ex.: `2026-12-11.9-abcdef1`, nunca repete) e publica. Ligar uma vez: Settings > Pages > Source = **GitHub Actions**. O `js/versao.js` do repositório não precisa mais ser mexido.
- **Publicando à mão (sem o fluxo):** envie **todos** os arquivos do zip, incluindo o `js/versao.js` (cada entrega nova vem com um número novo). Se enviar os arquivos mas esquecer o `js/versao.js`, o app só atualiza ao ser aberto de novo, sem o aviso.
- **Abrindo o arquivo direto do computador** (sem site): não há o que verificar; o botão some.
