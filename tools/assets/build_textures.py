"""Texture CC0 di Poly Haven -> una webp RGBA per materiale: R,G = normale xy · B = ruvidità · A = dettaglio albedo (media 0.5).
Il colore lo mette il tema della missione. Uso: uv run --no-project --with pillow --with numpy python tools/assets/build_textures.py"""
import io, os, urllib.request
import numpy as np
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../assets/tex")
SET = {"asphalt": "asphalt_02", "pave": "square_concrete_pavers", "plaza": "granite_tile_02", "grass": "leafy_grass", "concrete": "concrete_wall_006", "brick": "brick_wall_10"}
def get(t, m):
    u = f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{t}/{t}_{m}_1k.jpg"
    r = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    return Image.open(io.BytesIO(urllib.request.urlopen(r, timeout=60).read())).convert("RGB").resize((1024, 1024))
os.makedirs(OUT, exist_ok=True)
for name, t in SET.items():
    d, n, r = (np.asarray(get(t, m)).astype(float) for m in ("diff", "nor_gl", "rough"))
    lum = d @ [.3, .59, .11]; a = np.clip(lum / lum.mean() * 127, 8, 255)
    im = np.dstack([n[..., 0], n[..., 1], r[..., 0], a]).astype("uint8")
    Image.fromarray(im, "RGBA").save(f"{OUT}/{name}.webp", quality=82, alpha_quality=88, method=6, exact=True)
    print(name, os.path.getsize(f"{OUT}/{name}.webp") // 1024, "KB")
