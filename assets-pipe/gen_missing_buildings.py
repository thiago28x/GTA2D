"""Generate the missing building sprites listed in assets/buildings/buildings.json.

Uses the local rd-flow-64 pipeline (same one behind assets-pipe/gen_buildings.py).
Only files that do not exist yet are generated. Captions follow the project style
guide: oblique three-quarter front view, straight base, transparent background,
dark outline, hard cel shading and light from the upper left.

Run with the rd-flow virtualenv:
  & "C:\\Users\\thiag\\Documents\\2027\\Retro-Diffusionrd-flow-64\\.venv\\Scripts\\python.exe" gen_missing_buildings.py
"""

import json
import sys
import time
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RDFLOW_DIR = Path(
    r"C:\Users\thiag\Documents\2027\Retro-Diffusionrd-flow-64"
)
MANIFEST = ROOT / "assets" / "buildings" / "buildings.json"
sys.path.insert(0, str(RDFLOW_DIR))

from rdflow import Pipeline  # noqa: E402

# Full 120-200 word captions, written in the order PROMPTING.md recommends.
CAPTIONS = {
    "jeweler": (
        "A standalone compact coastal jewelry and watch repair shop sits centered as a small object. "
        "The one-story shop has a dark charcoal pitched gable roof with crisp white roofline trim and a small square white vent near the ridge. "
        "Below the roof, a deep navy-blue fabric awning projects over the storefront, edged with a thin white stripe. "
        "The front facade is warm cream stone with clean white trim around a wide dark display window on the right and a narrow glass door on the left, "
        "both showing deep blue-black reflections and a few tiny gold and silver shapes inside. "
        "A small white signboard with dark lettering sits above the awning. "
        "The right side wall is shaded pale cream-grey with one narrow square window. "
        "The shop faces forward toward the lower edge and rests squarely on a straight horizontal base. "
        "The view is a high three-quarter oblique angle from the front looking slightly downward, showing the roof, the front facade and a hint of the right side wall, "
        "with the base drawn as a straight line parallel to the lower edge. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline surrounds the building and its windows, with hard cel shading, bright light from the upper left, "
        "cool purplish shadows on the right wall, and a refined palette of charcoal, white, navy blue, cream and warm gold."
    ),
    "thrift": (
        "A standalone small coastal thrift and convenience store sits centered as a compact object. "
        "The one-story shop has a curved arched roof of mint-teal corrugated metal with light ridges catching the sun and a thin white fascia along the front edge. "
        "The walls are light neutral grey with a simple rectangular front window and a double glass door with dark frames. "
        "Above the storefront, a bright turquoise rectangular signboard spans the facade, and a small white price sticker is mounted on the door. "
        "A simple outdoor clothes rack with a few colorful garments stands against the right side wall beside a short wooden step. "
        "The building faces forward toward the lower edge and sits squarely on a straight horizontal base. "
        "The view is a high three-quarter oblique angle from the front looking slightly downward, showing the arched roof, the front facade and a hint of the right side wall, "
        "with the base drawn as a straight line parallel to the lower edge. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline frames the roof and windows, with hard cel shading, warm light from the upper left, "
        "cool purplish shadows beneath the overhang and on the right wall, and a fresh coastal palette of mint teal, turquoise, light grey and white."
    ),
    "bank": (
        "A standalone small classic coastal bank building sits centered as a compact object. "
        "The one-story bank has a flat roof with a low white parapet and a simple stone cornice running across the front. "
        "Four short white stone columns support a small entablature above the entrance, and a green-and-gold rectangular bank signboard sits centered between the columns. "
        "Behind the columns are dark tinted glass double doors and two narrow tall windows with white frames. "
        "The facade is smooth stone-white with subtle block lines, and a short set of grey steps leads up to the entrance. "
        "The right side wall is shaded pale grey with one narrow barred window. "
        "The bank faces forward toward the lower edge and rests squarely on a straight horizontal base. "
        "The view is a high three-quarter oblique angle from the front looking slightly downward, showing the flat roof, the colonnaded front facade and a hint of the right side wall, "
        "with the base drawn as a straight line parallel to the lower edge. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline defines the columns, doors and roofline, with hard cel shading, bright light from the upper left, "
        "cool purplish shadows between the columns and on the right wall, and a formal palette of stone white, pale grey, forest green and gold."
    ),
    "salty_grill": (
        "A standalone coastal seafood grill shack sits centered as a compact object. "
        "The one-story shack has a warm medium-brown shingled gable roof with visible overlapping rows and a small grey metal chimney pipe near the ridge. "
        "The walls are weathered mustard-yellow horizontal wood siding with darker trim at the corners. "
        "A small wooden porch overhang with two thin support posts shades the front, where a purple-blue rectangular signboard hangs above a serving window and a simple wooden door. "
        "A few dark round charcoal grills and a small stack of wooden crates sit against the right side wall. "
        "The shack faces forward toward the lower edge and rests squarely on a straight horizontal base. "
        "The view is a high three-quarter oblique angle from the front looking slightly downward, showing the shingled roof, the shaded front porch and a hint of the right side wall, "
        "with the base drawn as a straight line parallel to the lower edge. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline surrounds the shingles and siding, with hard cel shading, warm light from the upper left, "
        "cool purplish shadows under the porch and on the right wall, and a rustic palette of brown, mustard yellow, purple-blue and dark grey."
    ),
    "auto_stand": (
        "A standalone small used car dealership office sits centered as a compact object. "
        "The one-story office has a flat black-and-white roof with a bold checkered border along the front edge "
        "and a row of small red triangular pennants strung along the roofline. "
        "The front wall is pale concrete grey with one large glass office window showing a simple desk inside and a narrow glass door beside it. "
        "A black-and-white checkered banner hangs below the roof edge above the window. "
        "A low concrete curb and two small painted parking markers lie in front of the office, "
        "and the right side wall is plain light grey with a single small vent. "
        "The office faces forward toward the lower edge and rests squarely on a straight horizontal base. "
        "The view is a high three-quarter oblique angle from the front looking slightly downward, showing the flat roof, the glass storefront and a hint of the right side wall, "
        "with the base drawn as a straight line parallel to the lower edge. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline frames the roof, banner and window, with hard cel shading, bright light from the upper left, "
        "cool purplish shadows on the right wall, and a graphic palette of black, white, light grey and bright red."
    ),
    "marina_seafood": (
        "A standalone coastal seafood market shack sits centered as a compact object. "
        "The weathered wooden one-story shack has a corrugated teal-blue metal gable roof with light sun-bleached ridges and a small white dormer vent near the peak. "
        "The walls are pale off-white horizontal clapboard siding with grey-blue corner trim. "
        "Across the front, a wide dark navy overhang supported by three thin wooden posts shelters a double wooden door, "
        "a serving counter window and a dark blue rectangular sign on the gable end. "
        "On the right side wall, a coiled tan rope and a small red life ring hang neatly on the siding, and a low wooden crate rests at the corner. "
        "The shack faces forward toward the lower edge and rests squarely on a straight horizontal base. "
        "The view is a high three-quarter oblique angle from the front looking slightly downward, showing the corrugated roof, the shaded front porch and a hint of the right side wall, "
        "with the base drawn as a straight line parallel to the lower edge. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline surrounds the roof panels and siding, with hard cel shading, warm light from the upper left, "
        "cool purplish shadows under the overhang, and a coastal palette of teal blue, off-white, navy, tan and bright red."
    ),
    "boathouse": (
        "A standalone open-sided wooden boat shelter stands centered as a compact object on short marina pilings. "
        "The tall gable roof is dark green corrugated metal with light ridge lines and a small triangular white vent at each end. "
        "Beneath it, four stout timber support posts hold up the roof at the corners and along the open front, and a high wooden crossbeam runs under the ridge. "
        "The interior is a deep shaded bay with a stacked wooden pallet and a coiled rope on the floor, and a narrow workbench sits against the back. "
        "The open front faces forward toward the lower edge, and the four pilings plant the structure squarely on a straight horizontal base. "
        "The view is a high three-quarter oblique angle from the front looking slightly downward, showing the gable roof, the open front bay and a hint of the right side wall, "
        "with the base drawn as a straight line parallel to the lower edge. "
        "The whole shelter is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline defines the roof and posts, with hard cel shading, bright light from the upper left, "
        "deep cool purplish shadows inside the bay, and a rustic palette of dark green, warm brown timber and pale grey metal."
    ),
    "beach_shack": (
        "A standalone tiny coastal beach rental shack sits centered as a compact object. "
        "The small one-story shack has a weathered pale cedar-shingled hip roof with a slight overhang and a thin white fascia. "
        "The walls are pale turquoise painted vertical wood boards with white corner trim. "
        "A wide open serving hatch in the front has a hinged wooden awning propped open above it and a small counter ledge below, "
        "with two folded beach chairs and a stacked surfboard leaning beside the door. "
        "A tiny white sign with dark lettering is mounted above the hatch. "
        "The right side wall is shaded pale blue-green with a single small square window. "
        "The shack faces forward toward the lower edge and rests squarely on a straight horizontal base. "
        "The view is a high three-quarter oblique angle from the front looking slightly downward, showing the shingled roof, the open serving hatch and a hint of the right side wall, "
        "with the base drawn as a straight line parallel to the lower edge. "
        "The whole shack is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline frames the hatch and roof, with hard cel shading, warm light from the upper left, "
        "cool purplish shadows on the right wall, and a bright beach palette of pale turquoise, cedar tan and white."
    ),
    "water_tower": (
        "A tall coastal town water tower stands centered as a single compact landmark object. "
        "The large cylindrical tank at the top is pale grey with horizontal banding and faded dark town lettering around its middle, "
        "capped by a small dark teal conical roof with a tiny round vent on top. "
        "Beneath the tank, four slanting teal-blue steel lattice legs form an open X-braced frame, joined by horizontal crossbars "
        "and a small ladder running up the front. "
        "A narrow dark pipe drops from the tank center down between the legs. "
        "The tower stands upright with all four feet planted on a straight horizontal base. "
        "The view is a high three-quarter oblique angle from the front looking slightly downward, showing the conical roof, the cylindrical tank and the lattice legs, "
        "with the base drawn as a straight line parallel to the lower edge. "
        "The whole tower is centered and fills the height of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline surrounds the tank and steel legs, with hard cel shading, bright light from the upper left, "
        "cool purplish shadows on the right side of the tank, and an industrial coastal palette of pale grey, teal blue and dark charcoal."
    ),
}


def auto_trim(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    buildings = manifest["buildings"]
    missing = []
    for building in buildings:
        out_path = ROOT / building["file"]
        if out_path.exists():
            print(f"SKIP (exists): {out_path.relative_to(ROOT)}", flush=True)
            continue
        if building["id"] not in CAPTIONS:
            print(f"SKIP (no caption): {building['id']}", flush=True)
            continue
        missing.append((building, out_path))

    if not missing:
        print("No missing buildings to generate.", flush=True)
        return

    print(f"Generating {len(missing)} missing buildings...", flush=True)
    t0 = time.perf_counter()
    pipe = Pipeline.load(None, text_device="auto", model_device="auto", precision="auto", compile=False)
    print(f"Loaded rd-flow-64 in {time.perf_counter() - t0:.1f}s ({pipe.placement})", flush=True)

    for idx, (building, out_path) in enumerate(missing):
        name = building["id"]
        print(f"[{idx + 1}/{len(missing)}] {name}: {building.get('name', '')}", flush=True)
        images = pipe(CAPTIONS[name], n=2, seed=700 + idx * 10, transparent=True, steps=16, guidance=3.5)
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
