"""Data side of the VLM experiment.

The VLM must see exactly what R(2+1)D saw in RUN-008: the same takes, the same split, the same
windows, the same training samples per epoch (same random draws for the same seed) and the same
pixels. This module imports the takes, the split and the window builder from train_nitro.py and
re-implements the three pieces that train_nitro.py keeps inside run_training(), so they cannot be
imported: select(), the per-epoch sampler and the augmentation. tests/test_vlm_data.py extracts
those pieces from the source of train_nitro.py and checks that this module draws the same numbers.

Run `python vlm_data.py --preflight` before any training (see README_VLM.md).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import sys
from pathlib import Path

import train_nitro as tn

# Counts of DS-005 (variant D): DS-004 of RUN-008 plus 90 training clips of 24 December 2026.
# Validation and test are those of RUN-008. The pre-flight check stops when a count differs.
EXPECTED = {
    "train_per_epoch": 1434,  # 114 falls x 3 windows x 2 copies + 250 normal takes x 3 windows
    "val": 60,
    "test": 60,
    "control": 60,
    "long_normal": 294,  # 42 normal test clips x 7 windows
}
EXPECTED_TAKES = {"train": 364, "val": 60, "test": 60}
EXPECTED_FALL_ITEMS = 684  # 114 falls x 3 windows x 2 copies
FRAMES = 8


# ======================================================================================
# 1. Which windows belong to which part (same rules as select() in train_nitro.run_training)
# ======================================================================================
def select_parts(samples, variant="D", holdout=None):
    setup = tn.VARIANTS[variant]
    normal = samples.label != "fall"
    usable = ~normal | samples.start_s.isin(setup["normal_starts_s"])
    action = (samples.split != "monitor") & ~samples.is_control & usable
    long_normal = normal & ~samples.is_control & samples.start_s.isin(tn.NORMAL_STARTS_S)
    if holdout is None:
        train = action & (samples.split == "train")
        val = samples.is_eval & (samples.split == "val")
        test = samples.split == "test"
        long_normal &= test
        val_long = samples.split == "val"
    else:
        others = samples.volunteer != holdout
        train = action & others & (samples.split != "val")
        val = samples.is_eval & others & (samples.split == "val")
        test = (samples.split != "monitor") & ~others
        long_normal &= test
        val_long = others & (samples.split == "val")
    val_long &= normal & ~samples.is_control & samples.start_s.isin(tn.NORMAL_STARTS_S)
    parts = {
        "train": train,
        "val": val,
        "test": test & samples.is_eval,
        "control": test & samples.is_control,
        "monitor": (samples.split == "monitor") & (samples.volunteer != holdout),
        "long_normal": long_normal,
        "val_long_normal": val_long,
    }
    return {k: samples.index[v].tolist() for k, v in parts.items()}


# ======================================================================================
# 2. Training samples per epoch (same draws as train_nitro.run_training for the same seed)
# ======================================================================================
def train_items(samples, train_idx, fall_copies=None):
    """(window index, augmented?) list: every window once, then the extra copies of the falls."""
    copies = tn.CFG["fall_copies"] if fall_copies is None else fall_copies
    labels = (samples.label == "fall").to_numpy()
    items = [(i, False) for i in train_idx]
    items += [(i, True) for i in train_idx if labels[i]] * (copies - 1)
    return items


class PerTake:
    """Each epoch: every fall item and `per_take` random windows of each normal take."""

    def __init__(self, samples, items, per_take):
        self.keep, takes = [], {}
        for n, (i, _) in enumerate(items):
            if samples.label[i] == "fall":
                self.keep.append(n)
            else:
                takes.setdefault(samples.take_id[i], []).append(n)
        self.takes, self.per_take = list(takes.values()), per_take

    def draw(self):
        chosen = list(self.keep)
        for windows in self.takes:
            chosen += random.sample(windows, min(self.per_take, len(windows)))
        random.shuffle(chosen)
        return chosen

    def __len__(self):
        return len(self.keep) + sum(min(self.per_take, len(w)) for w in self.takes)


def draw_augmentation(flip_all):
    """The random choices of train_nitro's augment(): (frame shift, flip subcarriers)."""
    if flip_all:
        return 0, True
    shift, flip = random.choice([(True, False), (False, True), (True, True)])
    step = random.choice([-1, 1]) if shift else 0
    return step, flip


def apply_augmentation(density, step, flip):
    import numpy as np

    if step:
        order = np.clip(np.arange(len(density)) + step, 0, len(density) - 1)
        density = density[order]
    if flip:
        density = density[:, ::-1]
    return density.copy()


class EpochPlanner:
    """Call plan() once at the start of every epoch, in order, after random.seed(seed).

    Returns [(window index, step, flip, augmented)]. The calls to the `random` module happen in the
    same order as in train_nitro.py: first the sampler draws the whole epoch, then one augmentation
    draw for every augmented window, in the order the windows are used. Nothing else in the VLM
    code may use the global `random` module between two calls.
    """

    def __init__(self, samples, parts, variant="D"):
        setup = tn.VARIANTS[variant]
        self.flip_all = setup["flip_all"]
        self.items = train_items(samples, parts["train"])
        per_take = setup["normal_per_epoch"]
        self.sampler = PerTake(samples, self.items, per_take) if per_take else None

    def __len__(self):
        return len(self.sampler) if self.sampler else len(self.items)

    def plan(self):
        if self.sampler:
            order = self.sampler.draw()
        else:  # DataLoader(shuffle=True) in train_nitro: a torch permutation, not python random
            raise NotImplementedError("variants without normal_per_epoch are not used")
        out = []
        for n in order:
            i, augmented = self.items[n]
            step, flip = draw_augmentation(self.flip_all) if augmented else (0, False)
            out.append((i, step, flip, augmented))
        return out


def plan_hash(plan):
    return hashlib.sha256(json.dumps(plan).encode()).hexdigest()[:16]


# ======================================================================================
# 3. Pixels: the DAPD frames exactly as R(2+1)D gets them, before its mean/std normalisation
# ======================================================================================
def density_to_rgb(density, size=None):
    """uint8 array (8, size, size, 3): jet colour map at the fixed colour scale, bilinear resize.

    Same steps as to_video() in train_nitro.run_training, stopping before the normalisation. The
    result is rounded to 8 bit because a VLM takes ordinary images, so the check against R(2+1)D
    compares at 8 bit (the float frames of R(2+1)D differ by at most half a grey level).
    """
    import matplotlib
    import numpy as np
    import torch
    import torch.nn.functional as F

    size = size or tn.CFG["image_size"]
    lut = torch.tensor(
        matplotlib.colormaps["jet"](np.linspace(0, 1, 256))[:, :3], dtype=torch.float32
    )
    index = (torch.from_numpy(density.astype(np.float32)) / tn.COLOR_MAX).clamp(0, 1).mul(255).long()
    rgb = F.interpolate(
        lut[index].permute(0, 3, 1, 2), size=(size, size), mode="bilinear", align_corners=False
    )
    return rgb.permute(0, 2, 3, 1).mul(255).round().clamp(0, 255).byte().numpy()


def mosaic(frames, columns=4):
    """Put the 8 frames into one image (2 rows x 4 columns), keeping their time order."""
    import numpy as np

    rows = [np.concatenate(list(frames[r : r + columns]), axis=1) for r in range(0, len(frames), columns)]
    return np.concatenate(rows, axis=0)


# ======================================================================================
# 4. Pre-flight check (criteria 1 to 6 of section 3 of the plan)
# ======================================================================================
def split_hash(samples):
    rows = samples[samples.split != "monitor"].drop_duplicates("take_id")
    keys = sorted(zip(rows.take_id, rows.split, rows.label))
    return hashlib.sha256(json.dumps(keys).encode()).hexdigest()[:16]


def compare_with_baseline(samples, parts, baseline_dir):
    """Compare our evaluation windows with predictions.csv of the R(2+1)D run (RUN-008 seed dir)."""
    import pandas as pd

    base = pd.read_csv(Path(baseline_dir) / "predictions.csv")
    problems = []
    for name in ("val", "test", "control", "monitor", "long_normal"):
        ours = samples.loc[parts[name]]
        a = set(zip(ours.take_id, ours.start_s.round(3)))
        b = set(zip(base[base.part == name].take_id, base[base.part == name].start_s.round(3)))
        if a != b:
            problems.append(f"{name}: {len(a - b)} only here, {len(b - a)} only in baseline")
    return problems


def preflight(args):
    import numpy as np

    images, samples = tn.load_or_build(args)
    parts = select_parts(samples, args.variant)
    checks = []

    def check(name, ok, detail):
        checks.append((name, bool(ok), detail))

    takes = samples[samples.split != "monitor"].drop_duplicates("take_id")
    counts = {s: int((takes.split == s).sum()) for s in ("train", "val", "test")}
    check("takes per split", counts == EXPECTED_TAKES, f"{counts} (expected {EXPECTED_TAKES})")
    sets = {s: set(takes[takes.split == s].take_id) for s in ("train", "val", "test")}
    disjoint = not (sets["train"] & sets["val"] or sets["train"] & sets["test"] or sets["val"] & sets["test"])
    check("no take in two splits", disjoint, "train, val and test share no clip")
    check("split hash", True, split_hash(samples))

    planner = EpochPlanner(samples, parts, args.variant)
    sizes = {k: len(parts[k]) for k in ("val", "test", "control", "long_normal")}
    sizes["train_per_epoch"] = len(planner)
    wrong = {k: (v, EXPECTED[k]) for k, v in sizes.items() if v != EXPECTED[k]}
    check("window counts", not wrong, f"{sizes}" if not wrong else f"got/expected {wrong}")
    check("free-move windows", len(parts["monitor"]) > 0, f"{len(parts['monitor'])} windows")

    falls = [n for n, (i, _) in enumerate(planner.items) if samples.label[i] == "fall"]
    check(
        "falls per epoch",
        len(falls) == EXPECTED_FALL_ITEMS,
        f"{len(falls)} (114 falls x 3 windows x 2 copies = {EXPECTED_FALL_ITEMS})",
    )

    hashes = {}
    for seed in (42, 43, 44):
        random.seed(seed)
        first = planner.plan()
        second = planner.plan()
        random.seed(seed)
        again = planner.plan()
        hashes[seed] = plan_hash(first)
        check(f"seed {seed} repeats", first == again and first != second, f"epoch 1 plan {hashes[seed]}")

    labels = (samples.label == "fall").to_numpy()
    val_idx = parts["val"]
    check(
        "evaluation window",
        bool((samples.start_s[val_idx] == tn.EVAL_START_S).all())
        and bool((samples.start_s[parts["control"]] == tn.CONTROL_START_S).all()),
        "validation and test at 2.0 s, control at 0.0 s",
    )
    rgb = density_to_rgb(images[parts["test"][0]])
    check("pixels", rgb.shape == (FRAMES, 112, 112, 3) and rgb.dtype == np.uint8, f"{rgb.shape}, uint8")
    check("labels", int(labels[parts["test"]].sum()) == 18, "18 falls among the 60 test windows")

    if args.baseline_run_dir:
        problems = compare_with_baseline(samples, parts, args.baseline_run_dir)
        check("same windows as the R(2+1)D run", not problems, "; ".join(problems) or args.baseline_run_dir)
    else:
        check(
            "same windows as the R(2+1)D run",
            False,
            "not checked: pass --baseline-run-dir <RUN-008 seed folder> (needed before the final run)",
        )

    width = max(len(c[0]) for c in checks)
    for name, ok, detail in checks:
        print(f"[{'PASS' if ok else 'FAIL'}] {name:<{width}}  {detail}")
    required = [c for c in checks if c[0] != "same windows as the R(2+1)D run"]
    ok_required = all(c[1] for c in required)
    ok_baseline = all(c[1] for c in checks if c[0] == "same windows as the R(2+1)D run")
    report = {
        "split_hash": split_hash(samples),
        "epoch1_plan_hash": hashes,
        "checks": [{"name": n, "ok": o, "detail": d} for n, o, d in checks],
        "ready_for_training": ok_required,
        "ready_for_final": ok_required and ok_baseline,
    }
    out = Path(tn.WORK_DIR) / "vlm_preflight.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2))
    print("training allowed:", ok_required, "| final (test) run allowed:", ok_required and ok_baseline)
    print("report:", out)
    return report


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--preflight", action="store_true", help="run the fairness checks")
    ap.add_argument("--variant", default="D")
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--rebuild", action="store_true")
    ap.add_argument("--baseline-run-dir", default=None, help="folder of a RUN-008 seed run")
    return ap.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    tn.check_paths()
    sys.path.insert(0, str(Path(tn.REPO_DIR) / "ai"))
    sys.dont_write_bytecode = True
    if not args.preflight:
        print("nothing to do: use --preflight")
        return 0
    report = preflight(args)
    return 0 if report["ready_for_training"] else 1


if __name__ == "__main__":
    sys.exit(main())
