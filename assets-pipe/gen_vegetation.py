"""Generate isolated vegetation sprites listed in assets/vegetation/vegetation.json.

Uses the local rd-flow-64 pipeline. Existing files are skipped. Captions follow
the project style guide and the reference art: oblique three-quarter view, no
ground and no cast shadow, dark outline, hard cel shading, light from the upper
left, and two-tone green foliage.

Run with the rd-flow virtualenv:
  & "C:\\Users\\thiag\\Documents\\2027\\Retro-Diffusionrd-flow-64\\.venv\\Scripts\\python.exe" gen_vegetation.py
"""

import json
import sys
import time
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RDFLOW_DIR = Path(r"C:\Users\thiag\Documents\2027\Retro-Diffusionrd-flow-64")
MANIFEST = ROOT / "assets" / "vegetation" / "vegetation.json"
sys.path.insert(0, str(RDFLOW_DIR))

from rdflow import Pipeline  # noqa: E402

CAPTIONS = {
    "tall_palm": (
        "A single tall coastal palm tree stands centered as one isolated object. "
        "The very tall, slim trunk is medium warm brown with evenly spaced horizontal lighter brown rings and a slight taper toward the top, rising straight and upright from a narrow flat base. "
        "At the very top, a dense crown of about eight long arching palm fronds radiates outward in all directions, each frond made of a bright green central spine with short alternating light-green and deep-green leaflets that droop slightly at the tips. "
        "One or two small green leaf buds sit at the crown centre. "
        "The tree faces forward and stands perfectly upright. "
        "The view is a high three-quarter oblique angle looking slightly downward, showing the full height of the trunk and the crown from above and the front, with the base drawn as a short straight line. "
        "The whole tree is visible with a clear margin on every side and nothing cut off. "
        "The background is transparent, with no ground, no pavement and no cast shadow. "
        "A crisp dark outline surrounds the trunk and every frond, with hard cel shading, bright light from the upper left, lighter green highlights on the upper-left fronds and deep green on the shaded lower-right fronds, and a tropical palette of warm brown, bright green, deep green and dark charcoal."
    ),
    "palm": (
        "A single medium-height coastal palm tree stands centered as one isolated object. "
        "The trunk is warm medium brown with evenly spaced lighter brown segment rings, curving gently to the left as it rises from a narrow flat base and leaning slightly at the top. "
        "A crown of seven long arching green palm fronds spreads from the top, each frond with a bright green spine and short alternating light-green and deep-green leaflets that hang down toward the tips, a few fronds sweeping low to the right. "
        "A small cluster of green buds sits at the crown centre. "
        "The tree faces forward with its trunk bent to the left. "
        "The view is a high three-quarter oblique angle looking slightly downward, showing the curved trunk and the crown from above and the front, with the base drawn as a short straight line. "
        "The whole tree is visible with a clear margin on every side and nothing cut off. "
        "The background is transparent, with no ground, no pavement and no cast shadow. "
        "A crisp dark outline surrounds the trunk and every frond, with hard cel shading, bright light from the upper left, sunlit light-green highlights on the upper fronds and deep green on the shaded fronds below, and a tropical palette of warm brown, bright green, deep green and dark charcoal."
    ),
    "small_palm": (
        "A single short coastal palm tree stands centered as one isolated object. "
        "The short, sturdy trunk is warm medium brown with a few lighter brown horizontal rings, only a little taller than the spread of its crown, rising straight from a narrow flat base. "
        "A wide crown of eight arching green palm fronds radiates from the top, each frond built from a bright green spine with short alternating light-green and deep-green leaflets that droop toward the ground at the tips. "
        "The fronds hang low around the trunk, almost reaching the base. "
        "The tree faces forward and stands upright. "
        "The view is a high three-quarter oblique angle looking slightly downward, showing the low crown from above and the front, with the base drawn as a short straight line. "
        "The whole tree is visible with a clear margin on every side and nothing cut off. "
        "The background is transparent, with no ground, no pavement and no cast shadow. "
        "A crisp dark outline surrounds the trunk and fronds, with hard cel shading, bright light from the upper left, light-green highlights on the upper-left fronds and deep green on the shaded lower-right fronds, and a tropical palette of warm brown, bright green, deep green and dark charcoal."
    ),
    "yucca": (
        "A single young coastal yucca tree stands centered as one isolated object. "
        "The tall, very slim trunk is warm medium brown with a few faint lighter brown horizontal rings, rising straight from a narrow flat base and ending in a small crown. "
        "Around the crown, seven short stiff green leaves with pointed tips fan outward and upward like a starburst, each leaf a narrow tapered shape with a light green upper surface and a deep green shaded edge. "
        "Two tiny new leaves stand upright at the centre. "
        "The tree faces forward and stands upright. "
        "The view is a high three-quarter oblique angle looking slightly downward, showing the small crown from above and the front, with the base drawn as a short straight line. "
        "The whole tree is visible with a clear margin on every side and nothing cut off. "
        "The background is transparent, with no ground, no pavement and no cast shadow. "
        "A crisp dark outline surrounds the trunk and leaves, with hard cel shading, bright light from the upper left, light-green highlights on the upper-left leaves and deep green on the shaded leaves, and a tropical palette of warm brown, bright green, deep green and dark charcoal."
    ),
    "broadleaf_tree": (
        "A single broadleaf coastal shade tree stands centered as one isolated object. "
        "Three short, thick warm-brown trunks fork outward from a broad flat base and branch into a wide, dense canopy of rounded, lobed green foliage. "
        "The canopy is a cloud of overlapping rounded clumps, with light bright green leaves across the upper-left surface and deep forest green in the lower-right pockets, each clump edged with a slightly scalloped outline. "
        "A few small dark green leaf bursts mark the branch joints where the trunks meet the canopy. "
        "The tree faces forward and stands firmly upright. "
        "The view is a high three-quarter oblique angle looking slightly downward, showing the top of the canopy, the front of the foliage and the forked trunks, with the base drawn as a short straight line. "
        "The whole tree is visible with a clear margin on every side and nothing cut off. "
        "The background is transparent, with no ground, no pavement and no cast shadow. "
        "A crisp dark outline surrounds the canopy and trunks, with hard cel shading, bright light from the upper left, two-tone green foliage with crisp light highlights and cool deep-green shadows, and a tropical palette of warm brown, bright green, deep green and dark charcoal."
    ),
    "flamboyant_tree": (
        "A single flowering flamboyant tree stands centered as one isolated object. "
        "Three slender warm-brown trunks fork from a narrow flat base and spread into a wide, flat canopy of dense flowering foliage. "
        "The canopy is made of overlapping rounded clumps in vivid red and orange-red, broken by irregular patches and gaps of deep green leaves showing through between the blossoms, with a few tiny dark red speckles across the flower clusters. "
        "The blossom clumps have a slightly scalloped, fluffy edge. "
        "The tree faces forward and stands upright with its branches spreading sideways. "
        "The view is a high three-quarter oblique angle looking slightly downward, showing the red canopy from above, the front of the blossoms and the forked trunks, with the base drawn as a short straight line. "
        "The whole tree is visible with a clear margin on every side and nothing cut off. "
        "The background is transparent, with no ground, no pavement and no cast shadow. "
        "A crisp dark outline surrounds the blossoms and trunks, with hard cel shading, bright light from the upper left, lighter orange-red highlights on the upper-left blossoms and deep crimson shadows beneath, and a tropical palette of warm brown, vivid red, orange-red, deep green and dark charcoal."
    ),
    "round_bush": (
        "A single small rounded green shrub stands centered as one isolated object. "
        "The bush is a compact, nearly spherical clump of dense foliage with a slightly uneven, scalloped silhouette, built from many small overlapping rounded leaf clusters. "
        "The upper-left surface is bright fresh green with tiny light-green speckles, while the lower-right side shifts to deep forest green in hard cel-shaded steps. "
        "A very short, thick brown stem is barely visible at the base, and the foliage rests on a short straight line. "
        "The bush faces forward and stands upright. "
        "The view is a high three-quarter oblique angle looking slightly downward, showing the top and the front of the bush, with the base drawn as a short straight line. "
        "The whole bush is visible with a clear margin on every side and nothing cut off. "
        "The background is transparent, with no ground, no pavement and no cast shadow. "
        "A crisp dark outline surrounds the foliage, with hard cel shading, bright light from the upper left, crisp light-green highlights and deep-green shadows, and a fresh tropical palette of bright green, deep green, warm brown and dark charcoal."
    ),
    "berry_bush": (
        "A single small rounded green shrub with red berries stands centered as one isolated object. "
        "The bush is a compact, nearly spherical clump of dense foliage with a slightly uneven, scalloped silhouette, built from many small overlapping rounded leaf clusters. "
        "Scattered across the green foliage are a dozen small bright red berries, grouped in twos and threes, mostly on the upper and front surfaces. "
        "The upper-left leaves are bright fresh green with tiny light-green speckles, and the lower-right side shifts to deep forest green in hard cel-shaded steps. "
        "A very short, thick brown stem is barely visible at the base, and the foliage rests on a short straight line. "
        "The bush faces forward and stands upright. "
        "The view is a high three-quarter oblique angle looking slightly downward, showing the top and the front of the bush, with the base drawn as a short straight line. "
        "The whole bush is visible with a clear margin on every side and nothing cut off. "
        "The background is transparent, with no ground, no pavement and no cast shadow. "
        "A crisp dark outline surrounds the foliage and berries, with hard cel shading, bright light from the upper left, and a fresh tropical palette of bright green, deep green, bright red, warm brown and dark charcoal."
    ),
    "grass_tuft": (
        "A single tiny clump of coastal grass stands centered as one isolated object. "
        "Five or six slender pointed green blades sprout from one small spot and fan outward, curving gently to the left and right, each blade a narrow tapered shape with a bright green upper-left edge and a deep green shaded side. "
        "Two of the blades are noticeably taller than the others, and one short blade bends almost to the ground. "
        "The clump faces forward and sits on a very short straight line. "
        "The view is a high three-quarter oblique angle looking slightly downward, showing the blades from above and the front. "
        "The whole clump is visible with a clear margin on every side and nothing cut off. "
        "The background is transparent, with no ground, no pavement and no cast shadow. "
        "A crisp dark outline surrounds each blade, with hard cel shading, bright light from the upper left, crisp light-green highlights and deep-green shadows, and a simple tropical palette of bright green, deep green and dark charcoal."
    ),
}


def auto_trim(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    missing = []
    for plant in manifest["vegetation"]:
        out_path = ROOT / plant["file"]
        if out_path.exists():
            print(f"SKIP (exists): {out_path.relative_to(ROOT)}", flush=True)
        elif plant["id"] not in CAPTIONS:
            print(f"SKIP (no caption): {plant['id']}", flush=True)
        else:
            missing.append((plant, out_path))

    if not missing:
        print("No missing vegetation to generate.", flush=True)
        return

    print(f"Generating {len(missing)} vegetation sprites...", flush=True)
    t0 = time.perf_counter()
    pipe = Pipeline.load(None, text_device="auto", model_device="auto", precision="auto", compile=False)
    print(f"Loaded rd-flow-64 in {time.perf_counter() - t0:.1f}s ({pipe.placement})", flush=True)

    for idx, (plant, out_path) in enumerate(missing):
        name = plant["id"]
        print(f"[{idx + 1}/{len(missing)}] {name}: {plant.get('name', '')}", flush=True)
        images = pipe(CAPTIONS[name], n=2, seed=1300 + idx * 10, transparent=True, steps=16, guidance=3.5)
        best_im, best_score = None, -1
        for k, im in enumerate(images):
            trimmed = auto_trim(im)
            w, h = trimmed.size
            margin_bonus = 1.0 if (w < 62 and h < 62) else 0.7
            score = (w * h) * margin_bonus
            im.save(out_path.parent / f"{name}_v{k}_raw.png")
            if score > best_score:
                best_score, best_im = score, trimmed
        best_im.save(out_path)
        print(f"  saved {out_path.relative_to(ROOT)} ({best_im.size[0]}x{best_im.size[1]}) "
              f"in {pipe.timings['draw_s']:.1f}s", flush=True)

    print(f"Done in {time.perf_counter() - t0:.1f}s.", flush=True)


if __name__ == "__main__":
    main()
