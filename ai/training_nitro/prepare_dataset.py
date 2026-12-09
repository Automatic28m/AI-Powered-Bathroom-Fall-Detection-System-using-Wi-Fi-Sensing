"""Gets the dataset ready for training: unzip the file from Google Drive and verify it.

Friend (after downloading dataset.zip from the shared Drive folder):
    python prepare_dataset.py                    looks for dataset.zip next to this script or in Downloads
    python prepare_dataset.py D:\\path\\dataset.zip
    python prepare_dataset.py --check            only verify the folder `dataset/` that already exists

Owner (to create the file that is uploaded to Google Drive):
    python prepare_dataset.py --make-zip dataset.zip   also rewrites dataset_manifest.json

The folder `dataset/` ends up next to this script, which is where train_nitro.py reads it.
Every file is compared with dataset_manifest.json (size and SHA-256), so a broken download is found here
and not in the middle of a training run.
"""

import argparse
import hashlib
import json
import shutil
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
MANIFEST = HERE / "dataset_manifest.json"
KINDS = {".bin", ".csv", ".json"}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def dataset_files(root):
    return sorted(
        p
        for p in root.rglob("*")
        if p.is_file()
        and p.suffix in KINDS
        and not p.name.startswith("._")
        and "_discarded" not in p.parts
    )


def make_manifest(root):
    files = {
        p.relative_to(root).as_posix(): {"size": p.stat().st_size, "sha256": sha256(p)}
        for p in dataset_files(root)
    }
    count = lambda ext: sum(1 for f in files if f.endswith(ext))
    MANIFEST.write_text(
        json.dumps({"files": files, "count": len(files), "json": count(".json")}, indent=0),
        encoding="utf-8",
    )
    print(f"manifest: {len(files)} files -> {MANIFEST.name}")


def make_zip(root, out):
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p in dataset_files(root):
            z.write(p, p.relative_to(root).as_posix())
    print(
        f"zip: {out} ({Path(out).stat().st_size / 2**20:.0f} MB). Upload this file to Google Drive."
    )


def find_zip(given):
    candidates = (
        [Path(given)]
        if given
        else [HERE / "dataset.zip", Path.home() / "Downloads" / "dataset.zip"]
    )
    for c in candidates:
        if c.is_file():
            return c
    sys.exit(
        "dataset.zip not found. Download it from the Google Drive folder, then run:\n"
        "    python prepare_dataset.py <path to dataset.zip>"
    )


def extract(zip_path, dest):
    """Unzips into dest; if the zip has one wrapping folder (Drive adds one), that folder is removed."""
    with zipfile.ZipFile(zip_path) as z:
        names = [n for n in z.namelist() if not n.endswith("/")]
        tops = {n.split("/")[0] for n in names}
        strip = (
            len(tops) == 1
            and all("/" in n for n in names)
            and next(iter(tops)) not in {"p01", "p02", "p03", "p04"}
        )
        print(f"unzipping {len(names)} files to {dest} ...")
        for n in names:
            target = dest / (n.split("/", 1)[1] if strip else n)
            target.parent.mkdir(parents=True, exist_ok=True)
            with z.open(n) as src, open(target, "wb") as out:
                shutil.copyfileobj(src, out)


def verify(root):
    if not MANIFEST.is_file():
        sys.exit("dataset_manifest.json is missing. Get the latest version of the repository.")
    expected = json.loads(MANIFEST.read_text(encoding="utf-8"))["files"]
    missing, bad = [], []
    for rel, info in expected.items():
        p = root / rel
        if not p.is_file():
            missing.append(rel)
        elif p.stat().st_size != info["size"] or sha256(p) != info["sha256"]:
            bad.append(rel)
    extra = [
        p.relative_to(root).as_posix()
        for p in dataset_files(root)
        if p.relative_to(root).as_posix() not in expected
    ]
    print(
        f"checked {len(expected)} files: {len(missing)} missing, {len(bad)} damaged, {len(extra)} not in the manifest"
    )
    for title, items in (("missing", missing), ("damaged", bad), ("extra", extra)):
        for rel in items[:10]:
            print(f"  {title}: {rel}")
    if missing or bad:
        sys.exit("The dataset is incomplete or damaged. Download dataset.zip again.")
    print("Dataset is ready. Next: python check_setup.py, then python train_nitro.py --smoke")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("zip", nargs="?", help="path of dataset.zip")
    ap.add_argument("--check", action="store_true", help="only verify the existing dataset folder")
    ap.add_argument(
        "--make-zip", metavar="OUT", help="owner: create the zip to upload (and the manifest)"
    )
    ap.add_argument(
        "--dest",
        default=str(HERE / "dataset"),
        help="dataset folder (default: next to this script)",
    )
    args = ap.parse_args()
    dest = Path(args.dest)
    if args.make_zip:
        make_manifest(dest)
        make_zip(dest, args.make_zip)
        return
    if not args.check:
        if dest.is_dir() and any(dest.iterdir()):
            print(f"{dest} already exists, only verifying it (delete the folder to unzip again)")
        else:
            extract(find_zip(args.zip), dest)
    verify(dest)


if __name__ == "__main__":
    main()
