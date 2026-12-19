from pathlib import Path
from PIL import Image, ImageOps
import json, sys

sys.stdout.reconfigure(encoding="utf-8")
SRC = Path("research/photos")
OUT = Path("avenu/assets/img")
WORK = OUT / "works"
WORK.mkdir(parents=True, exist_ok=True)

# All photos are real Avenyu photos: owner gallery or buyer reviews published on 2GIS.
# The mapping is also recorded in avenu/js/data.js.
MAPPING = {
    "hero-kitchen.webp": ("gallery/000_30258560096711773.jpg", 1500, 86),
    "works/kitchen-burgundy-island.webp": ("gallery/002_30258560142992129.jpg", 1200, 82),
    "works/kitchen-wood-brick.webp": ("gallery/006_30258560153389298.jpg", 1200, 82),
    "works/kitchen-graphite-yellow.webp": ("gallery/043_30258560153984622.jpg", 1200, 82),
    "works/kitchen-blue-yellow.webp": ("gallery/008_30258560151374464.jpg", 1200, 82),
    "works/kitchen-collector-1.webp": ("reviews/r02_p4_15496066.jpg", 1200, 82),
    "works/kitchen-collector-2.webp": ("reviews/r02_p0_15496062.jpg", 1200, 82),
    "works/kitchen-collector-3.webp": ("reviews/r02_p1_15496063.jpg", 1200, 82),
    "works/kitchen-collector-4.webp": ("reviews/r02_p2_15496064.jpg", 1200, 82),
    "works/kitchen-collector-5.webp": ("reviews/r02_p3_15496065.jpg", 1200, 82),
    "works/kitchen-collector-6.webp": ("reviews/r02_p5_15496067.jpg", 1200, 82),
    "works/kitchen-bar-1.webp": ("reviews/r12_p16_6455505.jpg", 1200, 82),
    "works/kitchen-bar-2.webp": ("reviews/r12_p9_6455498.jpg", 1200, 82),
    "works/kitchen-bar-3.webp": ("reviews/r12_p10_6455499.jpg", 1200, 82),
    "works/kitchen-bar-4.webp": ("reviews/r12_p12_6455501.jpg", 1200, 82),
    "works/kitchen-bar-5.webp": ("reviews/r12_p13_6455502.jpg", 1200, 82),
    "works/kitchen-wood-1.webp": ("reviews/r21_p24_4064895.jpg", 1200, 82),
    "works/kitchen-wood-2.webp": ("reviews/r21_p25_4064896.jpg", 1200, 82),
    "works/kitchen-wood-3.webp": ("reviews/r21_p26_4064897.jpg", 1200, 82),
    "works/wardrobe-mirror-1.webp": ("reviews/r22_p27_4005318.jpg", 1200, 82),
    "works/wardrobe-mirror-2.webp": ("reviews/r22_p28_4005319.jpg", 1200, 82),
    "works/wardrobe-mirror-3.webp": ("reviews/r22_p29_4005320.jpg", 1200, 82),
    "works/wardrobe-light.webp": ("gallery/066_30258560052582833.jpg", 1200, 82),
    "works/wardrobe-glass.webp": ("gallery/072_2251799858148336.jpg", 1200, 82),
    "works/hallway-shoes.webp": ("gallery/077_30258560052582830.jpg", 1200, 82),
    "works/hallway-wood.webp": ("gallery/019_30258560096711755.jpg", 1200, 82),
    "works/bedroom-headboard.webp": ("gallery/110_30258560052583200.jpg", 1200, 82),
    "works/bedroom-desk.webp": ("gallery/095_30258560052583056.jpg", 1200, 82),
    "works/bedroom-bunk.webp": ("gallery/081_30258560053485899.jpg", 1200, 82),
    "works/dresser-desk.webp": ("gallery/033_30258560096711998.jpg", 1200, 82),
    "works/dresser-tv-light.webp": ("gallery/004_30258560096711774.jpg", 1200, 82),
    "works/dresser-tv-drawers.webp": ("gallery/057_30258560096711995.jpg", 1200, 82),
}

report = {}
for out_name, (src_name, max_w, quality) in MAPPING.items():
    source = SRC / src_name
    target = OUT / out_name
    target.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(source) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        original = im.size
        if im.width > max_w:
            new_h = round(im.height * max_w / im.width)
            im = im.resize((max_w, new_h), Image.Resampling.LANCZOS)
        im.save(target, "WEBP", quality=quality, method=6)
        report[out_name] = {
            "source": src_name,
            "original": list(original),
            "output": list(im.size),
            "bytes": target.stat().st_size,
        }
        print(f'{out_name}: {original[0]}x{original[1]} -> {im.width}x{im.height}, {target.stat().st_size // 1024} KB')

(Path("avenu/tools/image-manifest.json")).write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print("TOTAL", sum(x["bytes"] for x in report.values()) // 1024, "KB, files", len(report))
