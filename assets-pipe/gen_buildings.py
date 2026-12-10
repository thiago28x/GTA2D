import sys
import time
from pathlib import Path
from PIL import Image

RDFLOW_DIR = Path(r"C:\Users\thiag\Documents\2027\Retro-Diffusionrd-flow-64")
OUT_DIR = Path(r"c:\Users\thiag\Documents\2027\GTA2D\assets\buildings")
sys.path.insert(0, str(RDFLOW_DIR))

from rdflow import Pipeline

PROMPTS = {
    "diner": (
        "A standalone coastal town diner restaurant building sits centered as a compact object. "
        "The single-story building has a sloped terracotta brown shingled roof with a small green rectangular storefront sign mounted above the front overhang and a short brick chimney on the right roof slope. "
        "Below the roof, the front facade has warm cream stucco walls, a dark wood double door in the center, and two wide glass windows with bright red and white striped awnings jutting out on either side. "
        "Small potted green palms sit beside the entrance along a narrow light grey concrete front porch. "
        "The side wall is warm shaded beige with a single small square window and an outdoor air conditioning box near the base. "
        "The building faces toward the lower front and sits firmly on its flat rectangular base. "
        "The view is a high three-quarter top-down isometric angle showing the roof, the front facade, and the right side wall. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline surrounds the building and its architectural edges, with clean hard cel shading, warm sunlight from the upper left, bright roof highlights, cool muted shadows on the right wall, and a vibrant tropical palette of terracotta brown, cream, teal green, red, white, and warm grey."
    ),
    "barber": (
        "A standalone small coastal town barbershop building sits centered as a compact object. "
        "The single-story rectangular shop has a flat light grey roof with a raised white front parapet wall and a small red and blue striped awning projecting over the storefront. "
        "The front wall is painted pale sky blue with crisp white trim, a centered glass entrance door, two large display windows showing dark blue interior glass reflections, and a tiny red-and-white striped barber pole mounted beside the doorway. "
        "A small rectangular white signboard with dark blue lettering sits centered near the top of the front parapet. "
        "The right side wall is shaded cool blue-grey with a narrow horizontal vent near the roofline. "
        "The building faces forward toward the lower edge and rests squarely on its flat base. "
        "The view is a high three-quarter top-down isometric angle showing the roof, the front facade, and the right side wall. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline defines the building silhouette and windows, with clean hard cel shading, warm sunlight from the upper left, cool shadows on the side wall, and a bright coastal palette of pale blue, white, red, dark blue, and light grey."
    ),
    "pawn": (
        "A standalone small coastal pawn shop building sits centered as a compact object. "
        "The compact one-story shop has a pitched warm ochre-orange tiled roof with a small dark grey roof vent on the upper slope and a deep shaded overhang along the front. "
        "A rectangular yellow storefront sign with dark brown borders hangs centered under the front roof edge. "
        "The stucco walls are painted warm sandy beige, featuring a recessed wooden front door on the left and a wide barred display window on the right with dark teal glass panes. "
        "A small tan wooden crate and a green trash bin sit tucked tightly against the lower right corner of the building wall. "
        "The building faces toward the lower front and rests squarely on its flat rectangular base. "
        "The view is a high three-quarter top-down isometric angle showing the roof, the front facade, and the right side wall. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline frames the building and roof edges, with clean hard cel shading, bright sunlight from the upper left, cool purplish-brown shadows on the right wall, and a warm retro palette of ochre orange, sandy beige, yellow, dark teal, and brown."
    ),
    "marina": (
        "A standalone coastal seafood market and marina shack sits centered as a compact object. "
        "The weathered wooden building has a corrugated teal-blue metal gable roof with light sun-bleached ridges and a small white dormer vent near the peak. "
        "The walls are made of pale off-white horizontal wooden clapboard siding with weathered grey-blue trim along the corners. "
        "Across the front is a wide dark blue overhang supported by three thin wooden posts, sheltering a double wooden door, a serving counter window, and a dark blue rectangular sign mounted on the gable end. "
        "On the right side wall, a coiled tan rope and a tiny red life ring hang neatly on the siding. "
        "The building faces toward the lower front and rests cleanly on its flat rectangular base. "
        "The view is a high three-quarter top-down isometric angle showing the corrugated roof, the front porch, and the right side wall. "
        "The whole building is centered and fills most of the frame with a clear margin on every side and nothing cut off. "
        "The background is transparent. "
        "A crisp dark outline surrounds the shack and roof panels, with clean hard cel shading, warm sunlight from the upper left, cool blue shadows on the shaded wall, and a coastal palette of teal blue, off-white, navy blue, tan, and bright red."
    ),
}


def auto_trim(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    bbox = im.getbbox()
    if not bbox:
        return im
    return im.crop(bbox)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    t0 = time.perf_counter()
    pipe = Pipeline.load(None, text_device="auto", model_device="auto", precision="auto", compile=False)
    print(f"Loaded rd-flow-64 in {time.perf_counter() - t0:.1f}s ({pipe.placement})", flush=True)

    for idx, (name, caption) in enumerate(PROMPTS.items()):
        images = pipe(caption, n=2, seed=100 + idx * 10, transparent=True, steps=16, guidance=3.5)
        # Save raw + trimmed; pick the one with higher non-transparent coverage in a healthy range
        best_im = None
        best_score = -1
        for k, im in enumerate(images):
            trimmed = auto_trim(im)
            w, h = trimmed.size
            # Prefer well-filled sprites that aren't clipped to 64x64 edges
            margin_bonus = 1.0 if (w < 62 and h < 62) else 0.7
            score = (w * h) * margin_bonus
            im.save(OUT_DIR / f"{name}_v{k}_raw.png")
            if score > best_score:
                best_score = score
                best_im = trimmed
        out_path = OUT_DIR / f"{name}.png"
        best_im.save(out_path)
        print(f"Saved {name}.png ({best_im.size[0]}x{best_im.size[1]}) in {pipe.timings['draw_s']:.1f}s", flush=True)


if __name__ == "__main__":
    main()
