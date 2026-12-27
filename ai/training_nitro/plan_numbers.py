"""Recalculates the derived numbers of IMPROVEMENT_PLAN.md. Reads only; trains and scores nothing.

  python plan_numbers.py <vlm_cv results folder> <manifest.csv of 24 December> <older dataset folder>

Results folder: A2_112px_s42 and A2_112px_s43, each with fold0.csv to fold2.csv.
Manifest: only the rows whose note is train_val are used. The closed test clips are dropped first.
Older dataset folder: the one that holds p01 to p04, p02-extra and dataset-v2 (DS-004). The split
check reads the JSON metadata there and in p01 to p05 beside the manifest, never a recording.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import train_nitro as tn
import vlm_cv

FALL_WINDOWS = len(tn.VARIANTS["D"]["fall_starts_s"]) * tn.CFG["fall_copies"]  # 3 x 2 = 6
NORMAL_WINDOWS = tn.VARIANTS["D"]["normal_per_epoch"]  # 3
COLUMNS = ["take_id", "volunteer", "gen", "activity", "label"]


def compare_seeds(a, b):
    """Clip decisions that differ between two runs, and the run that averages both."""
    keys = ["take_id", "fold", "part", "start_s"]
    if not a[keys].equals(b[keys]):
        raise SystemExit("the two runs do not hold the same windows")
    val = a.part == "val"
    differ = {}
    for name, rule in (
        ("recall95", tn.choose_threshold),
        ("best_acc", vlm_cv.best_accuracy_threshold),
    ):
        first, second = (d.p_fall >= vlm_cv.cross_fitted(d, rule)[0] for d in (a, b))
        differ[name] = int((first != second)[val].sum())
    return differ, a.assign(p_fall=(a.p_fall + b.p_fall) / 2)


def windows_per_epoch(falls, normal):
    return falls * FALL_WINDOWS + normal * NORMAL_WINDOWS


def fold_table(takes):
    """Per fold: held-out falls, held-out normal clips, training windows per epoch."""
    folds = vlm_cv.assign_folds(takes)
    fold, fall = takes.take_id.map(folds), takes.label == "fall"
    rows = []
    for k in range(vlm_cv.FOLDS):
        held = fold == k
        train = windows_per_epoch(int((~held & fall).sum()), int((~held & ~fall).sum()))
        rows.append((int((held & fall).sum()), int((held & ~fall).sum()), train))
    return rows, vlm_cv.fold_hash(folds)


def new_clips(manifest):
    import pandas as pd

    m = pd.read_csv(manifest)
    m = m[(m.note == "train_val") & (m.label != "none")]
    return m.assign(take_id="v2x/" + m.take_id, gen="v2x")[COLUMNS]


def split_with(older_root, new_root, version=None, note_rule=False):
    """Clips and splits when the 24 December folders are added to DATASETS as `version`.

    note_rule: changes 2 and 3 of the plan (drop test clips, keep the others out of the split).
    Without it, this shows collect_takes as it was before those changes.
    """
    older_root, new_root = Path(older_root).resolve(), Path(new_root).resolve()
    older = [(v, p, str(older_root / f.replace("\\", "/")), t) for v, p, f, t in tn.DATASETS[:7]]
    people = sorted(d for d in new_root.glob("p[0-9][0-9]") if d.is_dir())
    new = [(version, d.name, str(d), None) for d in people] if version else []
    before = tn.DATASETS
    tn.DATASETS = older + new  # absolute folders, so tn.DATASET_ROOT has no effect
    try:
        actions, _ = tn.collect_takes()
    finally:
        tn.DATASETS = before
    rows = []
    for row in actions:
        is_new = row["folder"].parent == new_root
        note = json.loads(Path(f"{row['stem']}.json").read_text(encoding="utf-8")).get("note")
        if is_new and note_rule:
            if note != "train_val":
                continue
            row["extra"] = True
        rows.append({**row, "is_new": is_new, "note": note})
    return tn.assign_split(rows)


def split_check(older_root, new_root, version, note_rule=False):
    """Duplicate clip IDs, older clips that change split, and the splits of the closed test clips."""
    now = split_with(older_root, new_root)
    then = split_with(older_root, new_root, version, note_rule)
    old = then[~then.is_new]
    moved = old.stem.map(dict(zip(now.stem, now.split))) != old.split
    closed = then[then.is_new & (then.note == "test")]
    return {
        "duplicate_ids": int(then.take_id.duplicated().sum()),
        "older_moved": int(moved.sum()),
        "test_clips": {s: int((closed.split == s).sum()) for s in ("train", "val", "test")},
    }


def main(argv=None):
    import pandas as pd

    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("results", type=Path)
    ap.add_argument("manifest", type=Path)
    ap.add_argument("older", type=Path)
    args = ap.parse_args(argv)
    runs = vlm_cv.load_runs(args.results)
    a, b = runs["A2_112px_s42"], runs["A2_112px_s43"]

    differ, average = compare_seeds(a, b)
    m = vlm_cv.summarise(average)
    r = m["recall95"]
    gain, low, high = vlm_cv.bootstrap_difference(a, average)
    print("clip decisions that differ:", differ, "of", int((a.part == "val").sum()))
    print("average of both seeds: AUC", f"{m['auc_mean']:.3f}", [f"{x:.3f}" for x in m["auc_folds"]])
    print("  " + ", ".join(f"{k} {r[k]:.3f}" for k in ("accuracy", "recall", "control")))
    print(f"  minus seed 42: {gain:+.4f}, interval {low:+.4f} to {high:+.4f}")
    print("  gates:", vlm_cv.decide(m))

    old = a[a.part == "val"][COLUMNS]
    both = pd.concat([old, new_clips(args.manifest)], ignore_index=True)
    for name, takes in (("older clips", old), ("older + new clips", both)):
        rows, code = fold_table(takes)
        falls = int((takes.label == "fall").sum())
        total = windows_per_epoch(falls, len(takes) - falls)
        print(f"{name}: {len(takes)} clips, {falls} falls, fold hash {code}, all clips {total} windows")
        for k, (f, n, train) in enumerate(rows):
            print(f"  fold {k}: holds out {f} falls + {n} normal, trains on {train} windows per epoch")

    now = split_with(args.older, args.manifest.parent)
    print("older clips per split:", {s: int((now.split == s).sum()) for s in ("train", "val", "test")})
    print("  fold hash", vlm_cv.fold_hash(vlm_cv.assign_folds(now[now.split != "test"])))
    for version, rule in (("v2", False), ("v2x", False), ("v2x", True)):
        result = split_check(args.older, args.manifest.parent, version, rule)
        print(f"24 December as {version}, note rule {rule}:", result)

    planned = split_with(args.older, args.manifest.parent, "v2x", note_rule=True)
    train = planned[planned.split == "train"]
    falls = int((train.label == "fall").sum())
    windows = windows_per_epoch(falls, len(train) - falls)
    code = vlm_cv.fold_hash(vlm_cv.assign_folds(planned[planned.split != "test"]))
    print("planned split:", {s: int((planned.split == s).sum()) for s in ("train", "val", "test")})
    print(f"  train: {falls} falls + {len(train) - falls} normal, {windows} windows per epoch")
    print("  fold hash", code)


if __name__ == "__main__":
    main()
