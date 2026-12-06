"""Copia o site (a pasta acima de android-app) para android-app/www, que o Capacitor empacota no APK.

Roda antes de `npx cap sync android` (o fluxo do GitHub já faz isso). Vão só os arquivos que o app usa:
index.html, css/, js/ e assets/ (se existir). Não vão: sw.js, manifest, instalar.html, tests, docs, firebase/, android-app/.
"""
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
    print(f"Site copiado para {WWW}: " + ", ".join(sorted(p.name for p in WWW.iterdir())))


if __name__ == "__main__":
    main()
