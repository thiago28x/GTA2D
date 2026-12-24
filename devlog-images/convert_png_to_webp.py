#!/usr/bin/env python3
"""Batch-convert PNGs in a folder to WebP (same name, originals kept).

Usage:
    python convert_png_to_webp.py [folder] [options]

Defaults: folder = this script's folder, quality = 85, skips existing .webp.
Requires Pillow:  pip install Pillow
"""
import argparse
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

from PIL import Image


def convert_one(job):
    src, quality, overwrite, delete_source = job
    dst = src.with_suffix(".webp")
    if dst.exists() and not overwrite:
        return src, dst, "skipped", src.stat().st_size, dst.stat().st_size

    tmp = dst.with_name(dst.name + ".tmp.webp")
    src_size = src.stat().st_size
    try:
        with Image.open(src) as img:
            if img.mode == "P":
                img = img.convert("RGBA")
            img.save(tmp, "WEBP", quality=quality, method=4)
        tmp.replace(dst)
        if delete_source:
            src.unlink()
        return src, dst, "converted", src_size, dst.stat().st_size
    except Exception as exc:  # report and continue with the rest
        tmp.unlink(missing_ok=True)
        return src, dst, f"failed: {exc}", 0, 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("folder", nargs="?", type=Path,
                    default=Path(__file__).resolve().parent,
                    help="folder with PNGs (default: script's folder)")
    ap.add_argument("-q", "--quality", type=int, default=85, choices=range(1, 101),
                    help="WebP quality 1-100 (default: 85)")
    ap.add_argument("-j", "--workers", type=int, default=0,
                    help="parallel workers (default: CPU count)")
    ap.add_argument("--overwrite", action="store_true",
                    help="re-convert PNGs whose .webp already exists")
    ap.add_argument("--delete-source", action="store_true",
                    help="delete each PNG after successful conversion")
    ap.add_argument("--dry-run", action="store_true",
                    help="list what would be converted, change nothing")
    args = ap.parse_args()

    if not args.folder.is_dir():
        sys.exit(f"not a folder: {args.folder}")

    pngs = sorted(p for p in args.folder.iterdir()
                  if p.is_file() and p.suffix.lower() == ".png")
    if not pngs:
        sys.exit(f"no .png files in {args.folder}")
    in_mb = sum(p.stat().st_size for p in pngs) / 1e6
    print(f"{len(pngs)} PNGs ({in_mb:.1f} MB) in {args.folder} -> WebP q={args.quality}")

    if args.dry_run:
        todo = [p for p in pngs if args.overwrite or not p.with_suffix(".webp").exists()]
        print(f"dry run: would convert {len(todo)}, skip {len(pngs) - len(todo)}")
        for p in todo[:10]:
            print("  ", p.name)
        return

    workers = args.workers or min(8, os.cpu_count() or 4)
    jobs = [(p, args.quality, args.overwrite, args.delete_source) for p in pngs]
    counts = {"converted": 0, "skipped": 0, "failed": 0}
    in_bytes = out_bytes = 0
    t0 = time.time()

    with ProcessPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(convert_one, job) for job in jobs]
        for i, fut in enumerate(as_completed(futures), 1):
            _, _, status, src_size, dst_size = fut.result()
            if status.startswith("failed"):
                counts["failed"] += 1
                print(f"\nFAILED: {status}")
            else:
                counts[status] += 1
                in_bytes += src_size
                out_bytes += dst_size
            if i % 100 == 0 or i == len(jobs):
                print(f"\r{i}/{len(jobs)}  converted={counts['converted']} "
                      f"skipped={counts['skipped']} failed={counts['failed']}",
                      end="", flush=True)
    print()

    if counts["converted"]:
        saved = 100 * (1 - out_bytes / in_bytes) if in_bytes else 0
        print(f"done in {time.time() - t0:.1f}s: {counts['converted']} converted, "
              f"{counts['skipped']} skipped, {counts['failed']} failed")
        print(f"converted files: {in_bytes / 1e6:.1f} MB PNG -> {out_bytes / 1e6:.1f} MB WebP "
              f"({saved:.0f}% smaller)")
    else:
        print(f"done: {counts['skipped']} skipped, {counts['failed']} failed "
              f"(use --overwrite to redo)")
    sys.exit(1 if counts["failed"] else 0)


if __name__ == "__main__":
    main()
