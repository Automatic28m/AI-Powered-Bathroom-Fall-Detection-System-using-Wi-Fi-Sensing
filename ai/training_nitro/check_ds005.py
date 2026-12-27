"""Checks dataset DS-005 before training. Trains nothing and needs no GPU.

  python check_ds005.py             metadata only (seconds): clips, split, folds, no test clip
  python check_ds005.py --windows   also builds or reuses the image cache and counts the windows

Reads the dataset in FW_DATASET_ROOT. The --windows cache goes to FW_WORK_DIR and is the one that
vlm_cv.py uses. Exit code 1 when a check fails.
"""

import argparse
import sys
from pathlib import Path

import train_nitro as tn
import vlm_cv
import vlm_data

FOLD_HASH = "cf85361b892ddbd2"  # the 424 train and val clips
OLDER_FOLD_HASH = "0892ab66e0ae13ba"  # the 334 older ones alone, as in RUN-013
NEW_CLIPS, SEALED_CLIPS = 90, 75
TEST_FALLS = 18


def metadata_checks():
    """(name, found, expected) from the JSON files only."""
    takes, monitors = tn.collect_takes()
    split = tn.assign_split(takes)
    sealed = tn.sealed_test_ids()
    kept = split[split.split != "test"]
    older = kept[~vlm_cv.is_new(kept)]
    counts = {s: int((split.split == s).sum()) for s in vlm_data.EXPECTED_TAKES}
    loaded = {t["take_id"] for t in takes + monitors}
    return [
        ("clips per split", counts, vlm_data.EXPECTED_TAKES),
        ("new clips for training", int(vlm_cv.is_new(split).sum()), NEW_CLIPS),
        ("sealed test clips on disk", len(sealed), SEALED_CLIPS),
        ("sealed test clips loaded", len(sealed & loaded), 0),
        ("repeated clip IDs", len(takes) + len(monitors) - len(loaded), 0),
        ("fold hash, all clips", vlm_cv.fold_hash(vlm_cv.assign_folds(kept)), FOLD_HASH),
        ("fold hash, older clips", vlm_cv.fold_hash(vlm_cv.assign_folds(older)), OLDER_FOLD_HASH),
    ]


def window_checks():
    """(name, found, expected) from the images that vlm_cv.py trains on."""
    sys.path.insert(0, str(Path(tn.REPO_DIR) / "ai"))
    args = argparse.Namespace(smoke=False, rebuild=False, variant="D")
    _, samples = tn.load_or_build(args)
    parts = vlm_data.select_parts(samples, "D")
    planner = vlm_data.EpochPlanner(samples, parts)
    found = {name: len(rows) for name, rows in parts.items()} | {"train_per_epoch": len(planner)}
    fall = samples.label == "fall"
    items = sum(bool(fall[i]) for i, _ in planner.items)
    checks = [(f"windows, {name}", found[name], n) for name, n in vlm_data.EXPECTED.items()]
    return [
        *checks,
        ("fall items per epoch", items, vlm_data.EXPECTED_FALL_ITEMS),
        ("falls in the older test windows", int(fall[parts["test"]].sum()), TEST_FALLS),
    ]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--windows", action="store_true", help="also build the images and count them")
    args = ap.parse_args(argv)
    tn.check_paths()
    checks = metadata_checks() + (window_checks() if args.windows else [])
    for name, found, expected in checks:
        note = "" if found == expected else f"  (expected {expected})"
        print(f"[{'FAIL' if note else 'PASS'}] {name}: {found}{note}")
    return int(any(found != expected for _, found, expected in checks))


if __name__ == "__main__":
    sys.exit(main())
