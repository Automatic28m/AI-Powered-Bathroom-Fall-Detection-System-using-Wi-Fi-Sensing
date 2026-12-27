"""Trains the R(2+1)D-18 fall classifier on the Acer Nitro (RTX 3050 Laptop, 4 GB).

One file, one command:   python train_nitro.py
Several seeds:           python train_nitro.py --seeds 42 43 44
One person held out:     python train_nitro.py --holdout p03
For the log:             python train_nitro.py --run-id RUN-004 --dataset-id DS-004 --env-id ENV-04
Window variants:         python train_nitro.py --variant B   (or: train_b.py / train_c.py / train_d.py)
Quick check of the setup: python train_nitro.py --smoke
Parameter experiments:    python train_nitro.py --exp E1 --seeds 42 43 44   (see EXPERIMENTS)

Steps: read every take of the original datasets (v1 and v2) -> filter and subtract the
empty-room baseline -> cut 3 s windows -> DAPD images (cached) -> train -> evaluate.
The orange action box in the JSON files is not used: windows start at fixed times relative
to the cue (see ACTION_STARTS_S).
"""

import argparse
import json
import os
import random
import sys
import time
from pathlib import Path

# ======================================================================================
# 1. PATHS: set WORK_DIR before the first run (or set the FW_* environment variables)
# ======================================================================================
HERE = Path(__file__).resolve().parent
# Folder of the repository that holds the `ai` and `firmware` folders (found automatically).
REPO_DIR = os.environ.get("FW_REPO_DIR", str(HERE.parents[1]))
# Where the DAPD cache, trained models and results are written (keep it on D:).
# PLACEHOLDER: edit this path.
WORK_DIR = os.environ.get("FW_WORK_DIR", r"D:\PATH_TO\training_runs")
# Folder that contains the original datasets (the copy next to this script).
DATASET_ROOT = os.environ.get("FW_DATASET_ROOT", str(HERE / "dataset"))

# (dataset version, person, folder relative to DATASET_ROOT, only these trial numbers)
# v2 p01 / p02 are the same people as v1 p01 / p02, so they share the person id.
DATASETS = [
    ("v1", "p01", r"p01", None),
    ("v1", "p02", r"p02", None),
    ("v1", "p03", r"p03", None),
    ("v1", "p04", r"p04", None),
    ("v1", "p02", r"p02-extra", [21, 22, 26]),  # extra falls: always used for training
    ("v2", "p01", r"dataset-v2\2026-12-07\p01", None),
    ("v2", "p02", r"dataset-v2\2026-12-07\p02", None),
    ("v2x", "p01", r"dataset-v2-extra\2026-12-24\p01", None),
    ("v2x", "p02", r"dataset-v2-extra\2026-12-24\p02", None),
    ("v2x", "p03", r"dataset-v2-extra\2026-12-24\p03", None),
    ("v2x", "p04", r"dataset-v2-extra\2026-12-24\p04", None),
    ("v2x", "p05", r"dataset-v2-extra\2026-12-24\p05", None),
]
# Every clip of this version has a note: "train_val" = always training, "test" = sealed test set.
NOTED_VERSION = "v2x"

# ======================================================================================
# 2. SETTINGS
# ======================================================================================
NORMALIZE_AMPLITUDE = True  # 13 * amp / row mean; v2 amplitude is about 4x v1
ACTION_STARTS_S = [1.5, 2.0, 2.5]  # training windows (3 s each), seconds from the clip start
EVAL_START_S = 2.0  # the window used for validation and testing
# windows over the whole clip of a normal take: variant D training and the long_normal check
NORMAL_STARTS_S = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0]
CONTROL_START_S = 0.0  # before the cue: used only for the control check
WINDOW = 300
MONITOR_HOP = 100  # free_move clips: one window per second
SPLIT = (0.70, 0.15, 0.15)

# How training windows are cut and augmented. Validation, test and control are the same in every
# variant, so the results can be compared. B and C change the fall takes, D the normal takes.
#   fall_starts_s:    training window starts of a fall take, seconds from the clip start
#   flip_all:         True = every fall window plus its flipped copy; False = one random copy
#   normal_starts_s:  training window starts of a normal take
#   normal_per_epoch: None = all of them every epoch; n = n drawn at random for each take
_A = {
    "fall_starts_s": ACTION_STARTS_S,
    "flip_all": False,
    "normal_starts_s": ACTION_STARTS_S,
    "normal_per_epoch": None,
}
VARIANTS = {
    "A": _A,
    "B": {**_A, "fall_starts_s": [1.75, 2.0, 2.25], "flip_all": True},
    "C": {**_A, "fall_starts_s": [1.5, 1.75, 2.0, 2.25, 2.5], "flip_all": True},
    "D": {**_A, "normal_starts_s": NORMAL_STARTS_S, "normal_per_epoch": 3},
}

CFG = {
    "batch_size": 8,  # out of memory on 4 GB? use 4 and accum_steps 2
    "accum_steps": 1,
    "max_epochs": 30,
    "unfreeze_epoch": 10,  # epochs before this train only the last block and the fc layer
    "unfreeze_lr": 1e-5,  # learning rate of the blocks that are unfrozen later
    "patience": 6,  # epochs without a better val loss, counted after unfreezing
    "lr": 1e-4,
    "weight_decay": 1e-4,
    "fall_copies": 2,  # fall windows are used twice (second copy augmented)
    "image_size": 112,
    # Windows cannot send the dataset class to worker processes
    "num_workers": 2 if sys.platform.startswith("linux") else 0,
    "mixed_precision": True,  # fp16 on CUDA, saves VRAM
}
COLOR_MAX = 0.266  # DAPD peak for a constant signal, fixed colour scale
RECALL_TARGET = 0.95  # validation recall wanted when choosing the alarm threshold
FROZEN = ["stem", "layer1", "layer2", "layer3"]

# Parameter experiments on top of variant D (RUN-008). Each changes one thing against E0.
EXPERIMENTS = {
    "E0": {},  # baseline: variant D unchanged
    "E1": {"unfreeze_epoch": None},  # stem and layer1-3 stay frozen for the whole run
    "E2": {"lr": 3e-5},
    "E3": {"optimizer": "AdamW", "weight_decay": 1e-2},
    "E4": {"dropout": 0.5},  # before the fc layer
    "E5": {"normal_per_epoch": 5},  # windows drawn per normal take per epoch
}


def parse_args():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seeds", type=int, nargs="+", default=[42])
    ap.add_argument("--holdout", default=None, help="person kept out of training, e.g. p03")
    ap.add_argument("--rebuild", action="store_true", help="rebuild the DAPD cache")
    ap.add_argument("--smoke", action="store_true", help="tiny run to test the setup")
    ap.add_argument(
        "--variant", choices=sorted(VARIANTS), default="A", help="training window setup"
    )
    ap.add_argument(
        "--run-id",
        default=None,
        help="Run ID for the log, e.g. RUN-004 (several seeds get -s<seed>)",
    )
    ap.add_argument(
        "--exp",
        choices=sorted(EXPERIMENTS),
        default=None,
        help="parameter experiment on variant D",
    )
    ap.add_argument("--dataset-id", default="", help="Dataset ID of the log, e.g. DS-004")
    ap.add_argument("--env-id", default="", help="Environment ID of the log, e.g. ENV-04")
    ap.add_argument("--test-set-id", default="", help="Test set ID of the log, e.g. TEST-C")
    ap.add_argument("--purpose", default="Trial")
    ap.add_argument("--notes", default="")
    args = ap.parse_args()
    if args.exp:
        if args.variant not in ("A", "D"):
            ap.error("--exp is defined on variant D")
        args.variant = "D"
        args.run_id = args.run_id or f"RUN-008.{args.exp[1:]}"  # E1 is logged as RUN-008.1
    return args


def check_paths():
    missing = [p for p in (REPO_DIR, DATASET_ROOT) if not Path(p).is_dir()]
    missing += [
        str(Path(DATASET_ROOT) / d[2])
        for d in DATASETS
        if not (Path(DATASET_ROOT) / d[2].replace("\\", "/")).is_dir()
    ]
    if missing:
        print(
            "These paths do not exist. No dataset yet? Run: python prepare_dataset.py (see README)."
        )
        print(
            "Otherwise edit WORK_DIR, REPO_DIR, DATASET_ROOT and DATASETS at the top of the file:"
        )
        for p in missing:
            print("  ", p)
        sys.exit(1)
    Path(WORK_DIR).mkdir(parents=True, exist_ok=True)


# ======================================================================================
# 3. Takes and the split
# ======================================================================================
def is_sealed_test(meta, path):
    """True for a sealed test clip. Any note other than "test" or "train_val" stops the run: a
    typing error must not move a test clip into training."""
    note = meta.get("note")
    if note not in ("test", "train_val"):
        raise SystemExit(f"{path}: the note is {note!r}, expected 'test' or 'train_val'")
    return note == "test"


def sealed_test_ids():
    """take_id of every sealed test clip on disk, to check that none of them was loaded."""
    ids = set()
    for version, _, folder, _ in DATASETS:
        if version != NOTED_VERSION:
            continue
        for js in sorted((Path(DATASET_ROOT) / folder.replace("\\", "/")).glob("[!.]*.json")):
            m = json.loads(js.read_text(encoding="utf-8"))
            if m.get("activity") != "baseline" and is_sealed_test(m, js):
                ids.add(f"{version}/{m['take_id']}")
    return ids


def collect_takes():
    """Returns (action takes, free_move takes) as lists of dicts."""
    actions, monitors = [], []
    for version, person, folder, trials in DATASETS:
        path = Path(DATASET_ROOT) / folder.replace("\\", "/")
        for js in sorted(path.glob("[!.]*.json")):
            m = json.loads(js.read_text(encoding="utf-8"))
            activity = m.get("activity")
            if activity == "baseline":
                continue
            if version == NOTED_VERSION and is_sealed_test(m, js):
                continue
            if "baseline_file" not in m:
                continue
            if trials is not None and m.get("trial") not in trials:
                continue
            row = {
                "stem": js.with_suffix(""),
                "folder": path,
                "take_id": f"{version}/{m['take_id']}",
                "volunteer": person,
                "gen": version,
                "activity": activity,
                "label": m["label"],
                "trial": m.get("trial"),
                "recorded_at": m.get("recorded_at", ""),
                "extra": trials is not None,
                "baseline": Path(m["baseline_file"]).name,
                "duration_s": m.get("duration_s", 10.0),
            }
            if activity == "free_move":
                monitors.append(row)
            elif m.get("train", True) is not False:
                actions.append(row)
    return actions, monitors


def assign_split(takes):
    """70/15/15 by whole take, in recording order, per person + dataset version + label.

    Extra falls and the clips of NOTED_VERSION are always training clips."""
    import pandas as pd

    t = pd.DataFrame(takes)
    t["split"] = "train"
    main = t[~t.extra & (t.gen != NOTED_VERSION)]
    main = main.sort_values(["volunteer", "gen", "activity", "recorded_at", "trial"])
    group = main.groupby(["volunteer", "gen", "activity"])
    main = main.assign(position=(group.cumcount() + 0.5) / group["trial"].transform("size"))
    for _, g in main.groupby(["volunteer", "gen", "label"]):
        order = g.sort_values(["position", "activity"]).index
        a, b = round(SPLIT[0] * len(order)), round(SPLIT[1] * len(order))
        t.loc[order[a : a + b], "split"] = "val"
        t.loc[order[a + b :], "split"] = "test"
    return t


# ======================================================================================
# 4. Windows and DAPD images (cached)
# ======================================================================================
def build_windows(takes, monitors, smoke, variant):
    import numpy as np
    import pandas as pd

    from service import dapd, dsp, ingest, pipeline

    def amp(stem):
        rec = ingest.load_recording(stem)
        a = ingest.resample(rec.t_s, ingest.amplitude(rec.iq), rec.meta["duration_s"])
        return rec, (13 * a / a.mean(axis=1, keepdims=True) if NORMALIZE_AMPLITUDE else a)

    folders = {}
    for r in takes.to_dict("records") + monitors:
        folders.setdefault((r["gen"], r["volunteer"]), set()).add(r["folder"])
    background = {}

    def bg_of(r):
        for folder in [r["folder"], *folders[(r["gen"], r["volunteer"])]]:
            path = folder / r["baseline"]
            if path.is_file():
                if path not in background:
                    background[path] = dsp.background(amp(path.with_suffix(""))[1])
                return background[path]
        raise FileNotFoundError(f"baseline not found for {r['take_id']}: {r['baseline']}")

    images, rows, skipped = [], [], []
    jobs = [(r, "action") for r in takes.to_dict("records")] + [(r, "monitor") for r in monitors]
    if smoke:
        jobs = jobs[::8] + [j for j in jobs if j[1] == "monitor"][:1]
    for n, (r, kind) in enumerate(jobs, 1):
        try:
            rec, a = amp(r["stem"])
            sig = dsp.lowpass(dsp.hampel(a)[0] - bg_of(r))
        except Exception as e:  # noqa: BLE001 - a broken take must not stop the whole build
            skipped.append((r["take_id"], str(e)))
            continue
        if kind == "action":
            fall = r["label"] == "fall"
            starts = [CONTROL_START_S] + (
                VARIANTS[variant]["fall_starts_s"]
                if fall
                else sorted({*ACTION_STARTS_S, *NORMAL_STARTS_S})
            )
            split = r["split"]
        else:
            starts = [s / 100 for s in range(0, len(sig) - WINDOW + 1, MONITOR_HOP)]
            split = "monitor"
        for start_s in starts:
            s = round(start_s * 100)
            if (
                s + WINDOW > len(sig)
                or ingest.window_missing_ratio(rec.t_s, s, WINDOW) > pipeline.MAX_MISSING
            ):
                continue
            images.append(dapd.dapd(sig[s : s + WINDOW]).astype(np.float16))
            rows.append(
                {
                    "take_id": r["take_id"],
                    "volunteer": r["volunteer"],
                    "gen": r["gen"],
                    "activity": r["activity"],
                    "label": r["label"],
                    "split": split,
                    "start_s": start_s,
                }
            )
        if n % 25 == 0:
            print(f"  built {n}/{len(jobs)} takes")
    samples = pd.DataFrame(rows)
    samples["is_control"] = (samples.start_s == CONTROL_START_S) & (samples.split != "monitor")
    samples["is_eval"] = (samples.start_s == EVAL_START_S) & (samples.split != "monitor")
    return np.stack(images), samples, skipped


def check_cache_ids(ids_file, clip_ids):
    """Stops when the cache was not made from exactly the clips of the current metadata."""
    advice = f"Move the folder {ids_file.parent} away, then run the same command again."
    if not ids_file.is_file():
        raise SystemExit(f"The cache has no {ids_file.name}, so its clips are unknown. {advice}")
    cached = json.loads(ids_file.read_text(encoding="utf-8"))
    if cached != clip_ids:
        only_cache, only_disk = set(cached) - set(clip_ids), set(clip_ids) - set(cached)
        raise SystemExit(
            f"The cache holds other clips than the dataset: {len(only_cache)} only in the cache, "
            f"{len(only_disk)} only in the dataset. {advice}"
        )


def load_or_build(args):
    import numpy as np
    import pandas as pd

    name = "smoke_long" if args.smoke else "full_long"  # holds the whole-clip normal windows
    cache = Path(WORK_DIR) / "cache" / (name if args.variant == "A" else f"{name}_{args.variant}")
    actions, monitors = collect_takes()
    # From the metadata, so clips that build_windows skips are in the list too.
    clip_ids = sorted(r["take_id"] for r in actions + monitors)
    ids_file = cache / "clip_ids.json"
    if not args.rebuild and (cache / "dapd.npz").is_file():
        check_cache_ids(ids_file, clip_ids)
        print("using cached DAPD images:", cache)
        return np.load(cache / "dapd.npz")["images"], pd.read_csv(cache / "samples.csv")
    takes = assign_split(actions)
    print(
        f"takes: {len(takes)} action, {len(monitors)} free_move; building DAPD images (a few minutes)"
    )
    images, samples, skipped = build_windows(takes, monitors, args.smoke, args.variant)
    cache.mkdir(parents=True, exist_ok=True)
    ids_file.unlink(missing_ok=True)  # written last: a cache that is only half written is refused
    np.savez_compressed(cache / "dapd.npz", images=images)
    samples.to_csv(cache / "samples.csv", index=False)
    ids_file.write_text(json.dumps(clip_ids, indent=0), encoding="utf-8")
    for take_id, why in skipped:
        print("  skipped", take_id, why)
    return images, samples


# ======================================================================================
# 5. Model and training
# ======================================================================================
def run_training(images, samples, seed, holdout, args, run_dir):
    import matplotlib
    import numpy as np
    import pandas as pd
    import torch
    import torch.nn.functional as F
    import torchvision
    from torch import nn
    from torch.utils.data import DataLoader, Dataset
    from torchvision.models.video import R2Plus1D_18_Weights, r2plus1d_18

    device = (
        "cuda"
        if torch.cuda.is_available()
        else "mps"
        if torch.backends.mps.is_available()
        else "cpu"
    )
    amp_on = CFG["mixed_precision"] and device == "cuda"
    cfg = dict(CFG)
    setup = dict(VARIANTS[args.variant])
    flip_all = setup["flip_all"]
    cfg.update(optimizer="Adam", dropout=0.0)
    if args.smoke:
        cfg.update(max_epochs=2, unfreeze_epoch=2, num_workers=0)
    change = dict(EXPERIMENTS[args.exp]) if args.exp else {}
    if "normal_per_epoch" in change:
        setup["normal_per_epoch"] = change.pop("normal_per_epoch")
    cfg.update(change)
    run_dir.mkdir(parents=True, exist_ok=True)
    print(f"device {device} | torch {torch.__version__} | seed {seed} | holdout {holdout}")

    lut = torch.tensor(
        matplotlib.colormaps["jet"](np.linspace(0, 1, 256))[:, :3], dtype=torch.float32
    )
    mean = torch.tensor([0.43216, 0.394666, 0.37645]).view(3, 1, 1, 1)
    std = torch.tensor([0.22803, 0.22145, 0.216989]).view(3, 1, 1, 1)

    def to_video(density):
        index = (
            (torch.from_numpy(density.astype(np.float32)) / COLOR_MAX).clamp(0, 1).mul(255).long()
        )
        rgb = F.interpolate(
            lut[index].permute(0, 3, 1, 2),
            size=(cfg["image_size"],) * 2,
            mode="bilinear",
            align_corners=False,
        )
        return (rgb.permute(1, 0, 2, 3) - mean) / std

    def augment(density):
        if flip_all:  # reverse the subcarrier order of all 8 frames
            return density[:, ::-1].copy()
        shift, flip = random.choice([(True, False), (False, True), (True, True)])
        if shift:
            order = np.clip(np.arange(len(density)) + random.choice([-1, 1]), 0, len(density) - 1)
            density = density[order]
        if flip:
            density = density[:, ::-1]
        return density.copy()

    class Windows(Dataset):
        def __init__(self, indices, train=False):
            self.images, self.labels = images, (samples.label == "fall").to_numpy()
            self.items = [(i, False) for i in indices]
            if train:
                self.items += [(i, True) for i in indices if self.labels[i]] * (
                    cfg["fall_copies"] - 1
                )

        def __len__(self):
            return len(self.items)

        def __getitem__(self, n):
            i, augmented = self.items[n]
            density = augment(self.images[i]) if augmented else self.images[i]
            return to_video(density), int(self.labels[i]), i

    class PerTake:
        """Each epoch: every fall item and normal_per_epoch random windows of each normal take."""

        def __init__(self, items, per_take):
            self.keep, takes = [], {}
            for n, (i, _) in enumerate(items):
                if samples.label[i] == "fall":
                    self.keep.append(n)
                else:
                    takes.setdefault(samples.take_id[i], []).append(n)
            self.takes, self.per_take = list(takes.values()), per_take

        def __iter__(self):
            chosen = list(self.keep)
            for windows in self.takes:
                chosen += random.sample(windows, min(self.per_take, len(windows)))
            random.shuffle(chosen)
            return iter(chosen)

        def __len__(self):
            return len(self.keep) + sum(min(self.per_take, len(w)) for w in self.takes)

    def select():
        normal = samples.label != "fall"
        usable = ~normal | samples.start_s.isin(setup["normal_starts_s"])
        action = (samples.split != "monitor") & ~samples.is_control & usable
        long_normal = (
            normal & ~samples.is_control & samples.start_s.isin(NORMAL_STARTS_S)
        )  # every part of the held-back normal clips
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
        val_long &= normal & ~samples.is_control & samples.start_s.isin(NORMAL_STARTS_S)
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

    def build_model():
        model = r2plus1d_18(weights=R2Plus1D_18_Weights.KINETICS400_V1)
        model.fc = nn.Linear(model.fc.in_features, 2)
        if cfg["dropout"]:  # a hook keeps the layer names, so best.pt loads like any other
            model.fc.register_forward_pre_hook(
                lambda m, x: (F.dropout(x[0], cfg["dropout"], m.training),)
            )
        for name in FROZEN:
            getattr(model, name).requires_grad_(False)
        return model.to(device)

    @torch.no_grad()
    def predict(model, indices):
        model.eval()
        probs, losses, order = [], [], []
        for x, y, i in DataLoader(Windows(indices), batch_size=cfg["batch_size"]):
            with torch.autocast(device_type="cuda", dtype=torch.float16, enabled=amp_on):
                logits = model(x.to(device)).float().cpu()
            probs += logits.softmax(1)[:, 1].tolist()
            losses += F.cross_entropy(logits, y, reduction="none").tolist()
            order += i.tolist()
        return order, np.array(probs), float(np.mean(losses))

    parts = select()
    print({k: len(v) for k, v in parts.items()})
    started = time.time()
    if device == "cuda":
        torch.cuda.reset_peak_memory_stats()
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    model = build_model()
    train_set = Windows(parts["train"], train=True)
    sampler = None
    if setup["normal_per_epoch"]:
        sampler = PerTake(train_set.items, setup["normal_per_epoch"])
    loader = DataLoader(
        train_set,
        batch_size=cfg["batch_size"],
        shuffle=sampler is None,
        sampler=sampler,
        num_workers=cfg["num_workers"],
        persistent_workers=cfg["num_workers"] > 0,
    )
    optimizer = getattr(torch.optim, cfg["optimizer"])(
        [p for p in model.parameters() if p.requires_grad],
        lr=cfg["lr"],
        weight_decay=cfg["weight_decay"],
    )
    scaler = torch.amp.GradScaler("cuda", enabled=amp_on)

    history, best, stale, frozen = [], float("inf"), 0, True
    for epoch in range(1, cfg["max_epochs"] + 1):
        t0 = time.time()
        if epoch == cfg["unfreeze_epoch"]:
            model.requires_grad_(True)
            optimizer.add_param_group(
                {
                    "params": [p for n in FROZEN for p in getattr(model, n).parameters()],
                    "lr": cfg["unfreeze_lr"],
                }
            )
            frozen, stale = False, 0
        model.train()
        if frozen:  # frozen blocks keep their pretrained batch-norm statistics
            for n in FROZEN:
                getattr(model, n).eval()
        running = correct = seen = 0
        optimizer.zero_grad()
        for step, (x, y, _) in enumerate(loader, 1):
            x, y = x.to(device), y.to(device)
            with torch.autocast(device_type="cuda", dtype=torch.float16, enabled=amp_on):
                logits = model(x)
            loss = F.cross_entropy(logits.float(), y)
            scaler.scale(loss / cfg["accum_steps"]).backward()
            if step % cfg["accum_steps"] == 0:
                scaler.step(optimizer)
                scaler.update()
                optimizer.zero_grad()
            running += loss.item() * len(y)
            correct += (logits.argmax(1) == y).sum().item()
            seen += len(y)
        order, probs, val_loss = predict(model, parts["val"])
        truth = (samples.label[order] == "fall").to_numpy()
        val_acc = float(((probs >= 0.5) == truth).mean())
        history.append(
            {
                "epoch": epoch,
                "train_loss": running / seen,
                "train_acc": correct / seen,
                "val_loss": val_loss,
                "val_acc": val_acc,
            }
        )
        print(
            f"epoch {epoch:3d}  train {running / seen:.3f}/{correct / seen:.2f}  "
            f"val {val_loss:.3f}/{val_acc:.2f}  {time.time() - t0:.0f}s"
        )
        if val_loss < best:
            best, stale = val_loss, 0
            torch.save(model.state_dict(), run_dir / "best.pt")
        else:
            stale += 1
        if stale >= cfg["patience"] and (not frozen or cfg["unfreeze_epoch"] is None):
            break

    model.load_state_dict(torch.load(run_dir / "best.pt", map_location=device, weights_only=True))
    pd.DataFrame(history).to_csv(run_dir / "history.csv", index=False)
    frames = []
    for part in ("val", "test", "control", "monitor", "long_normal", "val_long_normal"):
        if parts[part]:
            order, probs, _ = predict(model, parts[part])
            frames.append(samples.loc[order].assign(part=part, p_fall=probs))
    preds = pd.concat(frames)
    preds.to_csv(run_dir / "predictions.csv", index=False)

    x = to_video(images[parts["test"][0]]).unsqueeze(0).to(device)
    times = []
    model.eval()
    with torch.no_grad():
        for _ in range(33):
            t0 = time.perf_counter()
            model(x).softmax(1).cpu()
            times.append((time.perf_counter() - t0) * 1000)
    import platform

    hist = pd.DataFrame(history)
    info = {
        "seed": seed,
        "holdout": holdout,
        "variant": args.variant,
        "exp": args.exp,
        "fall_starts_s": setup["fall_starts_s"],
        "normal_starts_s": setup["normal_starts_s"],
        "normal_per_epoch": setup["normal_per_epoch"],
        "config": cfg,
        "normalize_amplitude": NORMALIZE_AMPLITUDE,
        "device": device,
        "gpu": torch.cuda.get_device_name(0) if device == "cuda" else None,
        "vram_gb": round(torch.cuda.get_device_properties(0).total_memory / 2**30, 1)
        if device == "cuda"
        else None,
        "peak_vram_gb": round(torch.cuda.max_memory_allocated() / 2**30, 2)
        if device == "cuda"
        else None,
        "cuda": torch.version.cuda,
        "python": platform.python_version(),
        "os": platform.platform(),
        "cpu": platform.processor(),
        "torch": torch.__version__,
        "torchvision": torchvision.__version__,
        "train_minutes": round((time.time() - started) / 60, 1),
        "epochs_run": len(history),
        "best_epoch": int(hist.epoch[hist.val_loss.idxmin()]),
        "best_val_loss": best,
        "latency_ms_median": float(np.median(times[3:])),
        "latency_ms_p95": float(np.percentile(times[3:], 95)),
        "windows": {k: len(v) for k, v in parts.items()},
    }
    if sampler is not None:  # train windows seen in one epoch, copies included
        info["windows"]["train_per_epoch"] = len(sampler)
    (run_dir / "run.json").write_text(json.dumps(info, indent=2))
    return preds, info, parts, hist


# ======================================================================================
# 6. Results
# ======================================================================================
def confusion(y, p, thr):
    pred = p >= thr
    return {
        "tp": int((pred & y).sum()),
        "fn": int((~pred & y).sum()),
        "fp": int((pred & ~y).sum()),
        "tn": int((~pred & ~y).sum()),
    }


def rates(c):
    n = sum(c.values())
    pos, neg = c["tp"] + c["fn"], c["fp"] + c["tn"]
    recall = c["tp"] / pos if pos else float("nan")
    spec = c["tn"] / neg if neg else float("nan")
    return dict(
        n=n,
        accuracy=(c["tp"] + c["tn"]) / n,
        recall=recall,
        specificity=spec,
        balanced_accuracy=(recall + spec) / 2,
        **c,
    )


def choose_threshold(y, p):
    best = None
    for thr in [round(0.05 * k, 2) for k in range(1, 20)]:
        r = rates(confusion(y, p, thr))
        key = (
            r["recall"] >= RECALL_TARGET,
            r["accuracy"] if r["recall"] >= RECALL_TARGET else r["recall"],
            thr,
        )
        if best is None or key > best[0]:
            best = (key, thr)
    return best[1]


RUNS_COLUMNS = [
    "Run ID",
    "Date",
    "Purpose",
    "Model",
    "Dataset ID",
    "Environment ID",
    "Test protocol",
    "Pretrained weights",
    "Frozen at start",
    "Unfreeze epoch",
    "Input size",
    "Frames",
    "Optimizer",
    "Learning rate",
    "LR schedule",
    "Weight decay",
    "Loss",
    "Batch size",
    "Max epochs",
    "Epochs run",
    "Best epoch",
    "Patience",
    "Fall copies",
    "Augmentation",
    "Seed",
    "LoRA rank / alpha",
    "VLM prompt / shots",
    "Train time (min)",
    "Peak VRAM (GB)",
    "Latency median (ms)",
    "Latency p95 (ms)",
    "False alarms",
    "Monitor minutes",
    "False alarms / hour",
    "Model file",
    "Notes",
]


def subsets(d):
    yield "all", d
    for gen, g in d.groupby("gen"):
        yield gen, g
    for person, g in d.groupby("volunteer"):
        yield person, g


def evaluate(preds, run_dir, run_id, info, parts, hist, samples, args):
    """Prints the summary and writes CSV files with the same columns as the Google Sheet tabs."""
    import numpy as np
    import pandas as pd

    part = lambda name: preds[preds.part == name]
    val, test, control, monitor = part("val"), part("test"), part("control"), part("monitor")
    fall = lambda d: (d.label == "fall").to_numpy()
    thr = choose_threshold(fall(val), val.p_fall.to_numpy())
    thresholds = [("Validation", thr, "Yes")] + ([("Default", 0.5, "No")] if thr != 0.5 else [])
    if thr == 0.5:
        thresholds = [("Validation", 0.5, "Yes")]

    # Results tab: TP FN FP TN per part, subset and threshold
    results = []
    for by, t, headline in thresholds:
        for name, d in (("val", val), ("test", test), ("control", control)):
            for sub, g in subsets(d):
                if len(g):
                    c = confusion(fall(g), g.p_fall.to_numpy(), t)
                    results.append(
                        {
                            "Run ID": run_id,
                            "Part": name,
                            "Subset": sub,
                            "Threshold": t,
                            "Threshold chosen by": by,
                            "Headline": headline,
                            "TP": c["tp"],
                            "FN": c["fn"],
                            "FP": c["fp"],
                            "TN": c["tn"],
                        }
                    )
    pd.DataFrame(results).to_csv(run_dir / "log_results.csv", index=False)

    # Activity_Errors tab: test windows at the headline threshold
    wrong = test.assign(wrong=((test.p_fall >= thr) != (test.label == "fall")))
    errors = (
        wrong.groupby(["activity", "label", "gen"])
        .agg(Tested=("wrong", "size"), Wrong=("wrong", "sum"))
        .reset_index()
        .rename(columns={"activity": "Activity", "label": "True label", "gen": "Data version"})
    )
    errors.insert(0, "Run ID", run_id)
    errors.insert(4, "Threshold", thr)
    errors.to_csv(run_dir / "log_activity_errors.csv", index=False)

    # Epochs tab
    h = hist.rename(
        columns={
            "epoch": "Epoch",
            "train_loss": "Train loss",
            "train_acc": "Train acc",
            "val_loss": "Val loss",
            "val_acc": "Val acc",
        }
    )
    h.insert(0, "Run ID", run_id)
    h.to_csv(run_dir / "log_epochs.csv", index=False)

    # false alarms: runs of consecutive alarm windows count as one alarm
    events = seconds = 0
    for _, g in monitor.groupby("take_id"):
        g = g.sort_values("start_s")
        alarm = (g.p_fall >= thr).to_numpy()
        events += int((alarm & ~np.r_[False, alarm[:-1]]).sum())
        seconds += len(g) + 2
    cfg = info["config"]

    # Runs tab (Dataset ID, Environment ID and Purpose come from the command line)
    runs = {c: "" for c in RUNS_COLUMNS}
    runs.update(
        {
            "Run ID": run_id,
            "Date": time.strftime("%Y-%m-%d"),
            "Purpose": args.purpose,
            "Model": "R(2+1)D-18",
            "Dataset ID": args.dataset_id,
            "Environment ID": args.env_id,
            "Test protocol": f"holdout_{info['holdout']}" if info["holdout"] else "time_block",
            "Pretrained weights": "Kinetics-400 (V1)",
            "Frozen at start": "stem, layer1-3",
            "Unfreeze epoch": cfg["unfreeze_epoch"] or "never",
            "Input size": f"{cfg['image_size']}x{cfg['image_size']}",
            "Frames": 8,
            "Optimizer": cfg["optimizer"],
            "Learning rate": cfg["lr"],
            "LR schedule": f"none; {cfg['unfreeze_lr']} for unfrozen blocks"
            if cfg["unfreeze_epoch"]
            else "none",
            "Weight decay": cfg["weight_decay"],
            "Loss": "cross-entropy",
            "Batch size": cfg["batch_size"] * cfg["accum_steps"]
            if cfg["accum_steps"] > 1
            else cfg["batch_size"],
            "Max epochs": cfg["max_epochs"],
            "Epochs run": info["epochs_run"],
            "Best epoch": info["best_epoch"],
            "Patience": cfg["patience"],
            "Fall copies": cfg["fall_copies"],
            "Augmentation": f"variant {args.variant}: fall windows at {info['fall_starts_s']} s, "
            + (
                "each also flipped"
                if VARIANTS[args.variant]["flip_all"]
                else "random shift/flip copy"
            )
            + (
                f"; normal windows at {info['normal_starts_s']} s, "
                f"{info['normal_per_epoch']} drawn per take per epoch"
                if info["normal_per_epoch"]
                else ""
            ),
            "Seed": info["seed"],
            "Train time (min)": info["train_minutes"],
            "Peak VRAM (GB)": info["peak_vram_gb"] or "",
            "Latency median (ms)": round(info["latency_ms_median"]),
            "Latency p95 (ms)": round(info["latency_ms_p95"]),
            "False alarms": events,
            "Monitor minutes": round(seconds / 60, 1),
            "Model file": str(run_dir / "best.pt"),
            "Notes": (
                args.notes
                + (f" Experiment {args.exp}: {EXPERIMENTS[args.exp]}." if args.exp else "")
                + f" Alarm threshold {thr} chosen on validation; mixed precision {cfg['mixed_precision']}."
            ).strip(),
        }
    )
    pd.DataFrame([runs]).to_csv(run_dir / "log_runs.csv", index=False)

    # Datasets tab (recordings per split) and Environments tab
    takes = samples[samples.split != "monitor"].drop_duplicates("take_id")
    count = lambda sp, lb: int(((takes.split == sp) & (takes.label == lb)).sum())
    pd.DataFrame(
        [
            {
                "Dataset ID": args.dataset_id,
                "Description": "original v1 + v2, all falls kept",
                "Firmware data": "v1 + v2",
                "People": takes.volunteer.nunique(),
                "Rooms": "A",
                "Signal scaling": "Yes: 13 * amp / mean" if NORMALIZE_AMPLITUDE else "No",
                "Empty-room subtraction": "Yes",
                "Split method": "By whole recording, time order within person, dataset version and label",
                "Test set ID": args.test_set_id,
                "Train falls": count("train", "fall"),
                "Train normal": count("train", "normal"),
                "Val falls": count("val", "fall"),
                "Val normal": count("val", "normal"),
                "Test falls": count("test", "fall"),
                "Test normal": count("test", "normal"),
                "Train windows": info["windows"]["train"],
                "Notes": f"{samples[samples.split == 'monitor'].take_id.nunique()} free-movement recordings for false alarms.",
            }
        ]
    ).to_csv(run_dir / "log_dataset.csv", index=False)
    try:
        import psutil

        ram = round(psutil.virtual_memory().total / 2**30)
    except ImportError:
        ram = ""
    pd.DataFrame(
        [
            {
                "Environment ID": args.env_id,
                "OS": info["os"],
                "CPU": info["cpu"],
                "GPU": info["gpu"] or info["device"],
                "VRAM (GB)": info["vram_gb"] or "",
                "RAM (GB)": ram,
                "Python": info["python"],
                "PyTorch": info["torch"],
                "torchvision": info["torchvision"],
                "CUDA / backend": info["cuda"] or info["device"],
            }
        ]
    ).to_csv(run_dir / "log_environment.csv", index=False)

    # summary on screen
    t = rates(confusion(fall(test), test.p_fall.to_numpy(), thr))
    t5 = rates(confusion(fall(test), test.p_fall.to_numpy(), 0.5))
    print(
        f"test at threshold {thr} (from validation): acc {t['accuracy']:.3f} recall {t['recall']:.3f} (FN {t['fn']}) FP {t['fp']}"
    )
    print(
        f"test at 0.5:                       acc {t5['accuracy']:.3f} recall {t5['recall']:.3f} (FN {t5['fn']}) FP {t5['fp']}"
    )
    if len(control):
        print(
            "control balanced acc: {:.2f}".format(
                rates(confusion(fall(control), control.p_fall.to_numpy(), thr))["balanced_accuracy"]
            )
        )
    print(
        "test recall by person:",
        {
            k: round(rates(confusion(fall(g), g.p_fall.to_numpy(), thr))["recall"], 2)
            for k, g in test[test.label == "fall"].groupby("volunteer")
        },
    )
    print(
        f"false alarms: {events} in {seconds / 60:.1f} min of free_move ({events / (seconds / 3600):.1f} per hour)"
    )
    long_normal = part("long_normal")
    if len(long_normal):
        alarm = long_normal.p_fall >= thr
        report = {
            "threshold": thr,
            "windows": len(long_normal),
            "alarm_windows": int(alarm.sum()),
            "takes": int(long_normal.take_id.nunique()),
            "takes_with_alarm": int(long_normal[alarm].take_id.nunique()),
        }
        (run_dir / "long_normal.json").write_text(json.dumps(report, indent=2))
        print(
            "normal clips over their whole length: {alarm_windows}/{windows} windows raise an alarm, "
            "{takes_with_alarm}/{takes} clips".format(**report)
        )
    long_val = part("val_long_normal")
    if len(long_val):
        summary = {"exp": info.get("exp"), "seed": info["seed"], "val_loss": info["best_val_loss"]}
        summary["threshold"] = thr
        for tag, t_ in (("thr", thr), ("at05", 0.5)):
            r = rates(confusion(fall(val), val.p_fall.to_numpy(), t_))
            alarm = long_val.p_fall >= t_
            summary[f"val_accuracy_{tag}"] = r["accuracy"]
            summary[f"val_recall_{tag}"] = r["recall"]
            summary[f"val_normal_alarm_windows_{tag}"] = float(alarm.mean())
        (run_dir / "val_summary.json").write_text(json.dumps(summary, indent=2))
        print("validation normal clips, windows that raise an alarm at 0.5: {:.1%}".format(
            summary["val_normal_alarm_windows_at05"]))
    print("log files for the Google Sheet: log_*.csv in", run_dir)


def main():
    args = parse_args()
    check_paths()
    sys.path.insert(0, str(Path(REPO_DIR) / "ai"))
    sys.dont_write_bytecode = True
    os.environ.setdefault("TORCH_HOME", str(Path(WORK_DIR) / "torch"))
    images, samples = load_or_build(args)
    print("windows:", images.shape, "| takes:", samples.take_id.nunique())
    tag = "smoke" if args.smoke else "runs"
    for seed in args.seeds:
        name = f"r2plus1d_{'holdout_' + args.holdout if args.holdout else 'time_block'}_seed{seed}"
        if args.variant != "A":
            name = f"{name}_{args.variant}"
        if args.exp:
            name = f"{name}_{args.exp}"
        run_id = (
            (args.run_id + (f"-s{seed}" if len(args.seeds) > 1 else "")) if args.run_id else name
        )
        run_dir = Path(WORK_DIR) / tag / name
        print("=====", name, "| Run ID", run_id)
        preds, info, parts, hist = run_training(images, samples, seed, args.holdout, args, run_dir)
        evaluate(preds, run_dir, run_id, info, parts, hist, samples, args)
        print("saved to", run_dir)


if __name__ == "__main__":
    main()
