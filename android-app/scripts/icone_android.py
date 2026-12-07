"""Troca o ícone padrão do Capacitor pelo ícone do site (assets/icons/), já copiado para www/.

Usa icone-512-maskable.png no ícone adaptativo (tela cheia, como o Chrome faz no app instalado)
e icone-512.png nos ícones antigos. Se os arquivos não existirem, mantém o ícone padrão e avisa.
Precisa do Pillow (o fluxo do GitHub instala).
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

APP = Path(__file__).resolve().parent.parent
ICONES = APP / "www" / "assets" / "icons"
RES = APP / "android" / "app" / "src" / "main" / "res"
# pasta: (lado do ícone, lado da camada do ícone adaptativo)
DENSIDADES = {"mdpi": (48, 108), "hdpi": (72, 162), "xhdpi": (96, 216), "xxhdpi": (144, 324), "xxxhdpi": (192, 432)}


def redonda(img: Image.Image) -> Image.Image:
    mascara = Image.new("L", img.size, 0)
    ImageDraw.Draw(mascara).ellipse((0, 0) + img.size, fill=255)
    saida = img.copy()
    saida.putalpha(mascara)
    return saida


def main() -> None:
    normal, adaptavel = ICONES / "icone-512.png", ICONES / "icone-512-maskable.png"
    if not normal.is_file() or not adaptavel.is_file():
        print("AVISO: ícones não encontrados em assets/icons; o app fica com o ícone padrão.")
        return
    quadrado = Image.open(normal).convert("RGBA")
    cheio = Image.open(adaptavel).convert("RGBA")
    for pasta, (lado, camada) in DENSIDADES.items():
        destino = RES / f"mipmap-{pasta}"
        if not destino.is_dir():
            sys.exit(f"ERRO: não achei {destino} (o modelo do Capacitor mudou?).")
        ico = quadrado.resize((lado, lado), Image.LANCZOS)
        ico.save(destino / "ic_launcher.png")
        redonda(cheio.resize((lado, lado), Image.LANCZOS)).save(destino / "ic_launcher_round.png")
        cheio.resize((camada, camada), Image.LANCZOS).save(destino / "ic_launcher_foreground.png")
    r, g, b, _ = cheio.getpixel((2, 2))
    cor = f"#{r:02X}{g:02X}{b:02X}"
    arquivo = RES / "values" / "ic_launcher_background.xml"
    texto = arquivo.read_text(encoding="utf-8")
    if "#FFFFFF" not in texto:
        sys.exit("ERRO: não achei a cor de fundo padrão do ícone.")
    arquivo.write_text(texto.replace("#FFFFFF", cor, 1), encoding="utf-8")
    print(f"Ícone do app trocado (fundo {cor}).")


if __name__ == "__main__":
    main()
