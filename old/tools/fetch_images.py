"""Docker-build step: pull the Figma Weave (Nano Banana Pro) renders and write web-sized JPEGs.
Signed Weave links expire ~6 Dec 2026; after that, refresh URLS from the Weave run outputs."""
import io, os, sys, urllib.request
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "assets")
B = "https://blobs.figma.com/blobs/us/download/figma-alpha/img/"
Q = "?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAQ4GOSFWC7KLP4F6Z%2F20261129%2Fus-west-2%2Fs3%2Faws4_request&X-Amz-Date=20261129T120000Z&X-Amz-Expires=604800&X-Amz-SignedHeaders=host&X-Amz-Signature="
URLS = {
    "title":  (B + "740f/c168/b944613d924dd9d8fc73eb3ac5f84b29.png" + Q + "9c7be973fb59bf65b7edfeba1e52050983c09049c53cba1f49b3f6f5b2afad1b", (1920, None), 82),
    "ground": (B + "ab2a/da08/a83cef51ff137944e154bd6af834d72d.png" + Q + "eff1c8916874e8f81c4c9f7c6538ed54c3f71641e242877b65b5f5ecdc2b4ba6", (1536, 1536), 88),
    "deuce":  (B + "3dd9/ce32/14cb89793c2480f43a8b251572311693.png" + Q + "417c66d36299137d0a65f515cf933ad37e66942ebeabfa0001a12dc374e771d0", (512, 512), 82),
    "rook":   (B + "8180/7fc5/32d4f2e3d7d69f8b3d34300e4d9360c0.png" + Q + "45992b3331030e41065d11440531dec9486b718529c577f0fdf57d365d9916d1", (512, 512), 82),
    "pops":   (B + "4c2e/2794/9cef592a5cfcc35945155c8929afb650.png" + Q + "0f97441960c3efdfc96e53589f1178b726f2a9d034cb9ec2a0ab51eeab631894", (512, 512), 82),
    "lau":    (B + "183c/d15b/d1bfdf30eb02e022e6e742fe0704fe74.png" + Q + "49cb4ae1d4e1083bbfc6ef1f5a8c419a4c7bc6de74a1e0330a628f77667d679b", (512, 512), 82),
    "kenny":  (B + "53b9/8b5b/ff9391600e9be65707350a0fdbbfa8c0.png" + Q + "5dd0001664ae0650a6ddc723068b80e004b78c808c10baa4e4bc5a6f324ddf57", (512, 512), 82),
}

os.makedirs(OUT, exist_ok=True)
for name, (url, (w, h), q) in URLS.items():
    dst = os.path.join(OUT, name + ".jpg")
    if os.path.exists(dst):
        continue
    raw = urllib.request.urlopen(url, timeout=120).read()
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    if h is None:
        h = round(im.height * w / im.width)
    im.resize((w, h), Image.LANCZOS).save(dst, "JPEG", quality=q, optimize=True, progressive=True)
    print("wrote", dst)
