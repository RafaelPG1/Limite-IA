"""Ajusta o projeto Android gerado por `npx cap add android` (a pasta android/ não fica no repositório).

- assinatura do APK pela chave do fluxo (~/.android/debug.keystore), declarada no build.gradle;
- versão do app = número da execução do fluxo (VERSION_CODE / VERSION_NAME), para o Android aceitar como atualização;
- sem backup automático do Android e sem tráfego sem HTTPS.
Cada troca confere que o texto esperado existe; se o modelo do Capacitor mudar, o fluxo falha em vez de gerar um app errado.
"""
import os
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent / "android"


def trocar(arquivo: Path, padrao: str, novo: str) -> None:
    texto = arquivo.read_text(encoding="utf-8")
    resultado, n = re.subn(padrao, novo, texto, count=1)
    if n != 1:
        sys.exit(f"ERRO: não achei o trecho esperado em {arquivo.name}: {padrao}")
    arquivo.write_text(resultado, encoding="utf-8")


def main() -> None:
    codigo = os.environ.get("VERSION_CODE", "1")
    nome = os.environ.get("VERSION_NAME", "1.0")
    if not codigo.isdigit() or not re.fullmatch(r"[0-9A-Za-z.\-]+", nome):
        sys.exit("ERRO: VERSION_CODE/VERSION_NAME inválidos.")
    app = RAIZ / "app" / "build.gradle"
    trocar(app, r"versionCode\s+\d+", f"versionCode {codigo}")
    trocar(app, r'versionName\s+"[^"]*"', f'versionName "{nome}"')
    trocar(app, r"(?m)^android\s*\{", """android {
    signingConfigs {
        debug {
            storeFile file(System.getProperty('user.home') + '/.android/debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }""")
    manifesto = RAIZ / "app" / "src" / "main" / "AndroidManifest.xml"
    trocar(manifesto, r'android:allowBackup="true"', 'android:allowBackup="false"\n        android:usesCleartextTraffic="false"')
    print(f"Projeto Android ajustado: versão {nome} (código {codigo}).")


if __name__ == "__main__":
    main()
