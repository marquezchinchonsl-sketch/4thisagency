#!/usr/bin/env bash
set -euo pipefail
SRC_DIR="${1:-/workspace/4thisagency-web/bocetos-v3-concepto2}"
OUT_DIR="$(cd "$(dirname "$0")/.." && pwd)/public/assets"
python3 - "$SRC_DIR" "$OUT_DIR" <<'PY'
import os, sys
from PIL import Image

src_dir, out_dir = sys.argv[1], sys.argv[2]
mapping = {
    os.path.join(src_dir, "estudio-lucia-adrian-3d.png"): "estudio-lucia-adrian-3d.webp",
    os.path.join(src_dir, "assets", "duo-lucia-adrian-3d.png"): "duo-lucia-adrian-3d.webp",
    os.path.join(src_dir, "assets", "hola-a.png"): "hola-a.webp",
    os.path.join(src_dir, "assets", "hola-c.png"): "hola-c.webp",
    os.path.join(src_dir, "assets", "ref2-s1.png"): "ref2-s1.webp",
    os.path.join(src_dir, "assets", "ref2-s4.png"): "ref2-s4.webp",
    os.path.join(src_dir, "assets", "ref2-s6.png"): "ref2-s6.webp",
}
os.makedirs(out_dir, exist_ok=True)
for src, name in mapping.items():
    if not os.path.exists(src):
        print(f"SKIP missing: {src}")
        continue
    dst = os.path.join(out_dir, name)
    im = Image.open(src).convert("RGB")
    im.save(dst, "WEBP", quality=86, method=6)
    print(f"OK {dst} ({im.size[0]}x{im.size[1]}, {os.path.getsize(dst)/1024:.1f} KiB)")
PY
