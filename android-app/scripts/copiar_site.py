"""Copia o site (a pasta acima de android-app) para android-app/www, que o Capacitor empacota no APK.

Roda antes de `npx cap sync android` (o fluxo do GitHub já faz isso). Vão só os arquivos que o app usa:
index.html, css/, js/ e assets/ (se existir). Não vão: sw.js, manifest, instalar.html, tests, docs, firebase/, android-app/.
"""
import os
import shutil
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent.parent
WWW = Path(__file__).resolve().parent.parent / "www"


def main() -> None:
    if not (SITE / "index.html").is_file() or not (SITE / "js" / "ui" / "app.js").is_file():
        sys.exit(f"ERRO: não achei o site em {SITE} (esperava index.html e js/ui/app.js).")
    if WWW.exists():
        shutil.rmtree(WWW)
    WWW.mkdir()
    shutil.copy2(SITE / "index.html", WWW / "index.html")
    for pasta in ("css", "js", "assets"):
        if (SITE / pasta).is_dir():
            shutil.copytree(SITE / pasta, WWW / pasta)
    # No fluxo do GitHub: diz ao app qual repositório consultar e qual é a sua própria versão
    # (a conferência de atualização do APK usa a release "apk-latest"). Fora do GitHub, fica como o site.
    repo, versao = os.environ.get("REPO", ""), os.environ.get("VERSION_CODE", "")
    if repo and versao.isdigit():
        (WWW / "js" / "apk.js").write_text(f'window.REGISTROS_APK = {{ repo: "{repo}", versao: {versao} }};\n', encoding="utf-8")
        html = (WWW / "index.html").read_text(encoding="utf-8")
        alvo = '<script src="js/ui/atualizar.js"></script>'
        if alvo not in html:
            sys.exit("ERRO: não achei a linha do atualizar.js no index.html.")
        (WWW / "index.html").write_text(html.replace(alvo, '<script src="js/apk.js"></script>\n  ' + alvo, 1), encoding="utf-8")
    print(f"Site copiado para {WWW}: " + ", ".join(sorted(p.name for p in WWW.iterdir())))


if __name__ == "__main__":
    main()
