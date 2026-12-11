# App Android (APK) com notificações

O GitHub compila o app sozinho. Você só baixa o `.apk` e instala. O app é o mesmo site, empacotado com o Capacitor, e **avisa no horário de cada registro**, mesmo com o app fechado e sem internet.

**O que NÃO foi testado:** o APK em si nunca foi compilado nem instalado por mim (o ambiente onde trabalhei não alcança o Android SDK). Testei o site, o código das notificações com um Android simulado e a preparação do projeto. Se o fluxo do GitHub falhar na primeira vez, copie a mensagem de erro da aba Actions e me mande.

## O que avisa

Uma notificação por registro que tenha horário (e data) no futuro, na hora marcada: título = nome, texto = projeto e "Chegou o horário 19:30". Mudou, editou ou excluiu um registro? Os avisos são refeitos sozinhos. Horário que já passou não avisa.

## Passo 1: criar a chave (uma vez só)

A chave assina o APK. Com a mesma chave, cada versão nova instala **por cima** da anterior, sem apagar dados. **Eu não crio nem vejo a sua chave:** você gera no seu notebook.

- **Ferramentas:** Python e a biblioteca `cryptography`.
- **Pasta:** abra o terminal (PowerShell) dentro da pasta `android-app` do projeto.
- **Comandos:**

```
pip install cryptography
python scripts/gerar_chave_apk.py
```

- **Resultado esperado:** o terminal mostra uma "Impressão digital SHA-256" (64 letras e números) e diz `Pronto: chave-apk.base64.txt`. Aparece o arquivo `chave-apk.base64.txt` na pasta.
- **Erros comuns:**
  - `Falta a biblioteca`: rode `pip install cryptography` de novo.
  - `já existe`: o arquivo da chave já foi criado antes; use o que existe (apagar e gerar outra obriga a desinstalar o app).
  - `pip` ou `python` não reconhecido: instale o Python marcando "Add to PATH", ou tente `py` no lugar de `python`.

## Passo 2: guardar a chave no GitHub

No repositório do site, abra **Settings > Secrets and variables > Actions**.

1. Aba **Secrets** (não "Variables") > **New repository secret**. Nome: `KEYSTORE_BASE64`. Valor: o texto inteiro do `chave-apk.base64.txt` (abra, selecione tudo, copie). A impressão digital que o script mostrou não precisa ser cadastrada: o fluxo calcula sozinho a partir do segredo e recusa um APK assinado com outra chave.
2. **Guarde uma cópia do `chave-apk.base64.txt` num lugar seguro** (pendrive, gerenciador de senhas) e apague-o da pasta do projeto. Nunca envie ao GitHub nem a ninguém: o `.gitignore` já bloqueia. Se perder a chave, é só gerar outra, mas aí é preciso **desinstalar o app antes de instalar o novo**.

## Passo 3: enviar para o GitHub

Faça o commit e o push como você já faz com o site (eu não publico nada). Os arquivos novos são `.github/workflows/android.yml`, a pasta `android-app/` e o `js/ui/notificacoes.js`.

## Passo 4: baixar e instalar o APK

1. No GitHub: aba **Actions** > **Compilar APK**. O fluxo roda sozinho a cada envio que muda o site ou o app, e leva alguns minutos. Também dá para rodar à mão em **Run workflow**.
2. Quando ficar verde, no celular abra a página **Releases** do repositório, baixe `Registros.apk` (release `apk-latest`, sempre a versão mais nova) e abra o arquivo. O Android pede para liberar "instalar apps desconhecidos" para o app que você usou (Chrome ou Arquivos): libere.
4. Se ficou vermelho, o erro mais provável é falta do segredo `KEYSTORE_BASE64` (o fluxo avisa isso na primeira etapa).

## Passo 5: primeira abertura no celular

- Aceite **notificações**.
- O Android 12 ou mais novo abre uma tela de **"Alarmes e lembretes"**: ative para o Registros. Sem isso o aviso pode atrasar alguns minutos. A tela só aparece uma vez.
- Em celulares com economia de bateria agressiva (Xiaomi, Samsung, Motorola), tire o Registros da otimização de bateria. Senão o sistema pode atrasar ou segurar o aviso. Isso eu não consigo resolver pelo código.

## Atualizar o app

Mudou o site? Faça o push. O fluxo gera um APK novo (o número da versão sobe sozinho). No app, o botão **Verificar atualização** (e o aviso que aparece sozinho) consulta a release `apk-latest` do GitHub. Se houver versão maior, toque em **Atualizar**: o download começa **em segundo plano** (feito pelo Android, como qualquer download). O aviso vira um **anel com a porcentagem** e a barra também aparece na área de notificações; pode sair do app, apagar a tela ou fechar o app que o download continua e retoma sozinho se a internet cair. Quando terminar, o aviso mostra **Instalar** (abra o app e toque); o Android abre a tela de instalação e você confirma. Seus dados ficam. Na primeira vez o Android abre a tela "Instalar apps desconhecidos": ative para o Registros, volte ao app e toque em Instalar de novo. O Android sempre pede a confirmação final: não dá para instalar sem você tocar.

**A primeira versão com o download em segundo plano precisa ser instalada pelo método antigo** (o botão Atualizar do app antigo, que baixa em primeiro plano, ou baixando de Releases); as próximas já usam o segundo plano. Um APK mais antigo, sem o recurso, ainda abre o download no navegador.

Precisa de internet e do repositório **público** (a consulta é anônima).

## O que muda em relação ao app instalado pelo Chrome

- O app Android tem armazenamento próprio. O histórico do aparelho e as anotações que estavam só no Chrome **não vêm junto**. Registros e anotações sincronizados pelo Firebase aparecem normalmente depois de entrar com a senha.
- A senha pede de novo na primeira vez.
- O ícone do app é o **mesmo do site**: o fluxo usa `assets/icons/icone-512.png` e `assets/icons/icone-512-maskable.png` do repositório (o script `android-app/scripts/icone_android.py` gera todos os tamanhos). Se esses arquivos não existirem, o app fica com o ícone padrão do Capacitor, e o fluxo avisa. Para trocar o ícone, troque esses dois arquivos e faça o push; o ícone novo só aparece depois de instalar o APK novo, e alguns celulares precisam de uns minutos para atualizar o ícone na tela inicial.
- O app não é iPhone: só Android.
