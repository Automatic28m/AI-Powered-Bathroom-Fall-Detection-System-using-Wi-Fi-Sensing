"""Which part of the VLM should be trained? 3-fold cross-validation on the train + val takes.

RUN-012 trained LoRA in the language model only and kept the image encoder frozen. This script
compares that setup with LoRA in the image encoder. Guide: VLM_ENCODER_EXPERIMENT.md (Thai).

  python vlm_cv.py --linear                 reference without a VLM (CPU, a few minutes)
  python vlm_cv.py --smoke --arms A0 A1 A2  checks the whole chain and estimates the time
  python vlm_cv.py --arms A0 A1 A2          the experiment; run it again to continue after a stop
  python vlm_cv.py --arms A2 --job A        Job A: do the new clips help? (RUNBOOK_DS005.md)
  python vlm_cv.py --report                 tables, decision rules and the zip to send back

A run can stop at any time (Ctrl+C, power cut): the same command continues inside the fold, at most
CHECKPOINT_SECONDS of training earlier, with the result of an unbroken run.

Test and free-move takes are dropped right after loading: no mode of this script predicts them.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import platform
import random
import re
import shutil
import signal
import sys
import time
import zipfile
from pathlib import Path

import train_nitro as tn
import vlm_data
import vlm_metrics

FOLDS = 3
_LANG = r".*language_model.*\.(q_proj|k_proj|v_proj|o_proj|gate_proj|up_proj|down_proj)"
# Three of four language layers of Qwen3.5 use linear attention, whose layers have other names.
# The pattern of RUN-012 does not match them.
_LINEAR_ATTN = r".*language_model.*\.linear_attn\.(in_proj_qkv|in_proj_z|out_proj)"
_VISION = r".*visual\.(blocks\.\d+\.(attn\.(qkv|proj)|mlp\.linear_fc[12])|merger\.linear_fc[12])"
ARMS = {
    "A0": (_LANG,),  # the layers of RUN-012
    "A1": (_VISION,),  # image encoder + merger, language model frozen
    "A2": (_LANG, _VISION),
    "A3": (_LANG, _LINEAR_ATTN, _VISION),
}
CV = {
    "epochs": 5,  # fixed, no early stopping: RUN-012 seed 43 stopped with an untrained model
    "rank": 16,
    "alpha": 32,
    "dropout": 0.05,
    "lr": 1e-4,
    "weight_decay": 1e-4,
    "warmup_steps": 20,  # then cosine decay to zero
    "accum_steps": 8,
    "vram_cap_gb": 3.6,
}
RIDGE = 1.0
DATASET_ID = "DS-005"  # in every run name and checkpoint key; runs without it are from DS-004
LINEAR = f"LINEAR_{DATASET_ID}"
# not a VLM: no settings file per fold, no cost table ("LINEAR" is the reference of DS-004)
REFERENCES = ("LINEAR", LINEAR, "TEACHER")
CHECKPOINT_SECONDS = 120
# Fixed before the first run on DS-005: what the new clips have to show (new_clip_checks).
NEW_GAIN_MIN = 0.051  # AUC on the new clips, Job B minus Job A
CONTROL_MAX = 0.60
OLDER_RUNS = {"RUN-013.2": "A2_112px_s42", "RUN-013.5": "A2_112px_s43"}  # A2 on DS-004
STOP = {"asked": False}


# ======================================================================================
# 0. Stopping and continuing
# ======================================================================================
class Stopped(Exception):
    """Ctrl+C was pressed and everything needed to continue is on disk."""


def ask_to_stop(signum=None, frame=None):
    if STOP["asked"]:
        raise KeyboardInterrupt  # second Ctrl+C: stop now, continue from the last checkpoint
    STOP["asked"] = True
    print("\nstopping after this step, please wait (Ctrl+C again stops at once)", flush=True)


def replace_file(source, target):
    """os.replace, repeated: on Windows a virus scanner can hold a new file for a moment."""
    for attempt in range(10):
        try:
            os.replace(source, target)
            return
        except PermissionError:
            if attempt == 9:
                raise
            time.sleep(0.3)


class Checkpoint:
    """State of one unfinished fold. The new file replaces the old one only when it is complete,
    and the old one is kept, so a power cut while saving never loses both."""

    def __init__(self, path, key):
        self.path, self.key = Path(path), key
        self.previous = self.path.with_name(self.path.name + ".previous")
        self.partial = self.path.with_name(self.path.name + ".partial")

    def save(self, state):
        import torch

        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with open(self.partial, "wb") as f:
                torch.save({"key": self.key, **state}, f)
                f.flush()
                os.fsync(f.fileno())
            if self.path.is_file():
                replace_file(self.path, self.previous)
            replace_file(self.partial, self.path)
        except (OSError, RuntimeError) as error:  # a full disk must not end hours of training
            print(f"  WARNING: the checkpoint could not be saved: {error}", flush=True)
            return False
        return True

    def load(self):
        import torch

        for path in (self.path, self.previous):
            if not path.is_file():
                continue
            try:
                state = torch.load(path, map_location="cpu", weights_only=True)
            except Exception as error:  # noqa: BLE001  a damaged file can fail in many ways
                print(f"  {path.name} cannot be read ({type(error).__name__}), trying an older one")
                continue
            if state["key"] != self.key:
                raise SystemExit(f"{path} was made with other settings: move it away or delete it")
            return state
        return None

    def delete(self):
        for path in (self.path, self.previous, self.partial):
            path.unlink(missing_ok=True)


def random_state():
    import torch

    return {
        "python": random.getstate(),
        "torch": torch.get_rng_state(),
        "cuda": torch.cuda.get_rng_state() if torch.cuda.is_available() else None,
    }


def set_random_state(state):
    import torch

    random.setstate(state["python"])
    torch.set_rng_state(state["torch"])
    if state["cuda"] is not None and torch.cuda.is_available():
        torch.cuda.set_rng_state(state["cuda"])


# ======================================================================================
# 1. Folds and windows
# ======================================================================================
def keep_train_val(images, samples):
    """Images and rows of the train and val takes only, renumbered together: vlm_data uses the
    row index as a position in the image array."""
    keep = samples.split.isin(["train", "val"]).to_numpy()
    return images[keep], samples[keep].reset_index(drop=True)


def is_new(d):
    """Rows of the clips of 24 December 2026."""
    return d.take_id.str.startswith(f"{tn.NOTED_VERSION}/")


def assign_folds(samples, count=FOLDS):
    """take_id -> fold. Consecutive blocks of trials per person, dataset version and activity, so
    neighbouring recordings stay together, like the time-block split of train_nitro.py."""
    cols = ["take_id", "volunteer", "gen", "activity"]
    takes = samples.drop_duplicates("take_id")[cols].copy()
    takes["trial"] = [int((re.findall(r"\d+", t) or ["0"])[-1]) for t in takes.take_id]
    takes = takes.sort_values(["volunteer", "gen", "activity", "trial", "take_id"])
    groups = takes.groupby(["volunteer", "gen", "activity"])
    fold = groups.cumcount() * count // groups.take_id.transform("size")
    return dict(zip(takes.take_id, fold.astype(int)))


def fold_parts(samples, folds, k, job="B"):
    """Same window rules as RUN-008 variant D: the held-out fold plays the part of validation.

    Job B uses every clip. Job A has the same folds, but it trains without the new clips and is
    scored on the new clips only, so the two differ in the new training clips and nothing else."""
    s = samples.copy()
    held = s.take_id.map(folds) == k
    s["split"] = ["val" if h else "train" for h in held]
    parts = vlm_data.select_parts(s, "D")
    parts = {
        "train": parts["train"],
        "val": parts["val"],
        "control": s.index[held & s.is_control].tolist(),
        "long_normal": parts["val_long_normal"],
    }
    if job == "A":
        new = is_new(s)
        parts = {name: [i for i in p if new[i] == (name != "train")] for name, p in parts.items()}
    return parts


# ======================================================================================
# 2. Model
# ======================================================================================
def speed_up_patch_embed(model):
    """Patch layer as a matrix product: conv3d took about 4 s per window on the RTX 3050.

    Same fix as PR #23, repeated here so this experiment does not depend on it.
    """
    import torch.nn.functional as F

    for module in model.modules():
        if type(module).__name__.endswith("VisionPatchEmbed"):
            conv = module.proj
            if tuple(conv.kernel_size) != tuple(conv.stride) or any(conv.padding):
                raise SystemExit("the patch layer is not a plain patch projection")

            def forward(x, conv=conv):
                x = x.reshape(-1, conv.weight[0].numel()).to(conv.weight.dtype)
                return F.linear(x, conv.weight.flatten(1), conv.bias)

            module.forward = forward


def group_of(name):
    if "visual" in name:
        return "vision"
    return "linear_attn" if "linear_attn" in name else "language"


def attach_lora(scorer, arm):
    """Adds LoRA to the layers of one arm and stops when the layers are not the intended ones."""
    from peft import LoraConfig, get_peft_model

    patterns = ARMS[arm]
    config = LoraConfig(
        r=CV["rank"],
        lora_alpha=CV["alpha"],
        lora_dropout=CV["dropout"],
        target_modules="|".join(f"(?:{p})" for p in patterns),
        task_type="CAUSAL_LM",
    )
    # Reentrant checkpointing would give the image encoder no gradient: its input needs none.
    scorer.model.gradient_checkpointing_enable(
        gradient_checkpointing_kwargs={"use_reentrant": False}
    )
    scorer.model = get_peft_model(scorer.model, config)
    scorer.trainable = [(n, p) for n, p in scorer.model.named_parameters() if p.requires_grad]
    for _, p in scorer.trainable:
        p.data = p.data.float()
    counts = {"language": 0, "linear_attn": 0, "vision": 0}
    for n, _ in scorer.trainable:
        if "lora_A" in n:
            counts[group_of(n)] += 1
    wanted = {
        "language": _LANG in patterns,
        "linear_attn": _LINEAR_ATTN in patterns,
        "vision": _VISION in patterns,
    }
    wrong = [g for g in counts if bool(counts[g]) != wanted[g]]
    if wrong:
        raise SystemExit(f"{arm}: LoRA is on the wrong layers {wrong}: {counts}")
    return counts


def check_gradients(scorer, arm):
    """After the first backward pass every trained group must have received a gradient."""
    got = {}
    for n, p in scorer.trainable:
        if "lora_B" in n:
            ok = p.grad is not None and bool(p.grad.abs().sum() > 0)
            got[group_of(n)] = got.get(group_of(n), False) or ok
    dead = [g for g, ok in got.items() if not ok]
    if dead:
        raise SystemExit(f"{arm}: no gradient reaches {dead}; the result would be meaningless")


def rgb_of(images, i, size, step=0, flip=False):
    density = images[i]
    if step or flip:
        density = vlm_data.apply_augmentation(density, step, flip)
    return vlm_data.density_to_rgb(density, size)


def autocast(device):
    import torch

    return torch.autocast(device, dtype=torch.bfloat16)


def predict(scorer, images, indices, size):
    import numpy as np
    import torch

    scorer.model.eval()
    out = []
    with torch.no_grad(), autocast(scorer.device):
        for i in indices:
            if STOP["asked"]:
                raise Stopped
            out.append(float(scorer.logits(rgb_of(images, i, size)).softmax(0)[1]))
    return np.array(out)


def lr_factor(step, total):
    warm = CV["warmup_steps"]
    if step < warm:
        return (step + 1) / warm
    return 0.5 * (1 + math.cos(math.pi * min(1.0, (step - warm) / max(1, total - warm))))


def train(scorer, images, samples, parts, arm, size, seed, smoke, checkpoint, loss_of=None):
    """Trains one fold, from its checkpoint when there is one.

    loss_of(logits, label, window index) replaces the cross-entropy (vlm_distill.py)."""
    import torch
    import torch.nn.functional as F

    params = [p for _, p in scorer.trainable]
    optimizer = torch.optim.AdamW(params, lr=CV["lr"], weight_decay=CV["weight_decay"])
    planner = vlm_data.EpochPlanner(samples, parts)
    epochs = 1 if smoke else CV["epochs"]
    total = epochs * math.ceil(len(planner) / CV["accum_steps"])
    schedule = torch.optim.lr_scheduler.LambdaLR(optimizer, lambda s: lr_factor(s, total))
    fall = samples.label == "fall"
    truth = fall[parts["val"]].to_numpy()
    random.seed(seed)  # the plan draws from the global generator, so every arm sees the same plan
    torch.manual_seed(seed)
    # epoch, plan of that epoch, windows done, and the running sums of that epoch
    at = {"epoch": 1, "plan": None, "n": 0, "loss": 0.0, "correct": 0, "seconds": 0.0}
    history = []

    saved = checkpoint.load()
    if saved:
        with torch.no_grad():
            for name, p in scorer.trainable:
                p.copy_(saved["weights"][name])
        optimizer.load_state_dict(saved["optimizer"])
        schedule.load_state_dict(saved["schedule"])
        at, history = saved["at"], saved["history"]
        set_random_state(saved["random"])
        if at["epoch"] <= epochs:
            print(f"  continuing at epoch {at['epoch']}, after window {at['n']}", flush=True)
        else:
            print("  training was already finished, only the scores are missing", flush=True)
    last_save = time.time()

    def save():
        nonlocal last_save
        last_save = time.time()
        return checkpoint.save(
            {
                "weights": {name: p.detach().cpu() for name, p in scorer.trainable},
                "optimizer": optimizer.state_dict(),
                "schedule": schedule.state_dict(),
                "at": at,
                "history": history,
                "random": random_state(),
            }
        )

    while at["epoch"] <= epochs:
        epoch = at["epoch"]
        if at["plan"] is None:
            plan = [(int(i), int(s), bool(f), bool(a)) for i, s, f, a in planner.plan()]
            at["plan"] = plan[: 3 * CV["accum_steps"]] if smoke else plan
        plan = at["plan"]
        scorer.model.train()
        optimizer.zero_grad()
        t0 = time.time()
        for n, (i, step, flip, _) in enumerate(plan[at["n"] :], at["n"] + 1):
            y = torch.tensor([int(fall[i])], device=scorer.device)
            with autocast(scorer.device):
                z = scorer.logits(rgb_of(images, i, size, step, flip)).unsqueeze(0)
            loss = loss_of(z, y, i) if loss_of else F.cross_entropy(z, y)
            (loss / CV["accum_steps"]).backward()
            if epoch == 1 and n == 1:
                check_gradients(scorer, arm)
            if not math.isfinite(loss.item()):
                raise SystemExit(f"{arm}: the loss is not finite at epoch {epoch}, window {n}")
            at["loss"] += loss.item()
            at["correct"] += int(z.argmax(1).item() == y.item())
            if n % 200 == 0:
                print(f"    {n}/{len(plan)} windows, loss {at['loss'] / n:.3f}", flush=True)
            if n % CV["accum_steps"] == 0 or n == len(plan):
                torch.nn.utils.clip_grad_norm_(params, 1.0)
                optimizer.step()
                schedule.step()
                optimizer.zero_grad()
                # Only here: between two optimizer steps no gradient has to be saved.
                at["n"] = n
                at["seconds"] += time.time() - t0
                t0 = time.time()
                late = time.time() - last_save >= CHECKPOINT_SECONDS
                if STOP["asked"] or late or n == len(plan):
                    save()
                    t0 = time.time()
                if STOP["asked"]:
                    raise Stopped
        row = {
            "epoch": epoch,
            "train_loss": at["loss"] / len(plan),
            "train_acc": at["correct"] / len(plan),
            "seconds": round(at["seconds"], 1),
            "seconds_per_window": round(at["seconds"] / len(plan), 3),
        }
        if not smoke:  # for the learning curve only; nothing is chosen from it
            row["held_out_auc"] = float(
                vlm_metrics.auc_roc(truth, predict(scorer, images, parts["val"], size))
            )
        history.append(row)
        print("  ", row, flush=True)
        at = {"epoch": epoch + 1, "plan": None, "n": 0, "loss": 0.0, "correct": 0, "seconds": 0.0}
        save()
    return history, len(planner)


# ======================================================================================
# 3. One fold
# ======================================================================================
def cv_dir():
    return Path(tn.WORK_DIR) / "vlm_cv"


def run_name(arm, size, seed, job="B"):
    return f"{arm}_{size}px_s{seed}_{DATASET_ID}" + ("_jobA" if job == "A" else "")


def checkpoint_key(name, args, folds, k, job="B"):
    """A checkpoint is continued only when all of this is the same."""
    return {
        "run": name,
        "dataset": DATASET_ID,
        "job": job,
        "fold": k,
        "model": args.model,
        "settings": CV,
        "fold_hash": fold_hash(folds),
    }


def pick_device(smoke=False):
    import torch

    if torch.cuda.is_available():
        return "cuda"
    if not smoke:
        raise SystemExit("no CUDA GPU: run check_setup.bat first")
    return "cpu"


def run_fold(args, images, samples, folds, arm, k, extra=None):
    """extra: {"suffix", "key", "loss_of"} of an experiment that changes the loss only."""
    import numpy as np
    import pandas as pd
    import torch
    import vlm_train

    job = getattr(args, "job", "B")  # vlm_distill.py has no such option
    name = run_name(arm, args.size, args.seed, job) + (extra["suffix"] if extra else "")
    out = cv_dir() / name
    if (out / f"fold{k}.json").is_file() and not args.smoke:
        print(f"{out.name} fold {k}: already done, skipped")
        return None
    if args.smoke and any(p.suffix in (".json", ".pt") for p in out.glob("fold*")):
        print(f"{out.name}: already training, no quick check needed")
        return None
    print(f"=== {out.name} fold {k}", flush=True)
    parts = fold_parts(samples, folds, k, job)
    device = pick_device(args.smoke)
    if device == "cuda":
        memory = torch.cuda.get_device_properties(0).total_memory / 2**30
        torch.cuda.set_per_process_memory_fraction(min(1.0, CV["vram_cap_gb"] / memory))
        torch.cuda.reset_peak_memory_stats()
    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    scorer = vlm_train.Scorer(args.model, "mosaic", (), device)
    speed_up_patch_embed(scorer.model)
    counts = attach_lora(scorer, arm)
    trainable = sum(p.numel() for _, p in scorer.trainable)
    print(f"  LoRA layers {counts}, {trainable / 1e6:.2f} M trainable parameters")
    key = checkpoint_key(out.name, args, folds, k, job)
    if extra:
        key["extra"] = extra["key"]
    if args.smoke:
        shutil.rmtree(cv_dir() / "smoke", ignore_errors=True)
    folder = cv_dir() / "smoke" if args.smoke else out
    checkpoint = Checkpoint(folder / f"fold{k}.pt", key)
    fold_args = (images, samples, parts, arm, args.size, args.seed, args.smoke, checkpoint)
    fold_args += (extra["loss_of"],) if extra else ()
    history, per_epoch = train(scorer, *fold_args)
    if args.smoke:  # the checkpoint must also work with the real model on this computer
        if not checkpoint.path.is_file():
            raise SystemExit(f"{arm}: no checkpoint was written to {folder}")
        megabytes = checkpoint.path.stat().st_size / 2**20
        if train(scorer, *fold_args)[0] != history:
            raise SystemExit(f"{arm}: the checkpoint does not give back the training state")
        print(f"  checkpoint saved and read back, {megabytes:.0f} MB")
        shutil.rmtree(folder, ignore_errors=True)
    scoring = time.time()
    frames, t0, n = [], scoring, 0
    for name in ("val", "control", "long_normal"):
        indices = parts[name][:8] if args.smoke else parts[name]
        p = predict(scorer, images, indices, args.size)
        frames.append(samples.loc[indices].assign(part=name, p_fall=p))
        n += len(indices)
    ms = 1000 * (time.time() - t0) / n
    peak = round(torch.cuda.max_memory_allocated() / 2**30, 2) if device == "cuda" else None
    del scorer
    if device == "cuda":
        torch.cuda.empty_cache()
    if args.smoke:
        windows = sum(len(parts[p]) for p in ("val", "control", "long_normal"))
        seconds = CV["epochs"] * (
            per_epoch * history[0]["seconds_per_window"] + len(parts["val"]) * ms / 1000
        )
        hours = FOLDS * (seconds + windows * ms / 1000) / 3600
        print(f"SMOKE OK {arm}: peak VRAM {peak} GB, about {hours:.1f} h for {FOLDS} folds")
        return hours
    out.mkdir(parents=True, exist_ok=True)
    pd.concat(frames).assign(fold=k, arm=arm, size=args.size, seed=args.seed).to_csv(
        out / f"fold{k}.csv", index=False
    )
    info = {
        "arm": arm,
        "size": args.size,
        "seed": args.seed,
        "dataset": DATASET_ID,
        "job": job,
        "fold": k,
        "model": args.model,
        "settings": CV,
        "lora_layers": counts,
        "trainable_parameters": trainable,
        "train_windows_per_epoch": per_epoch,
        "history": history,
        # training over all sessions, plus the final scoring
        "minutes": round((sum(h["seconds"] for h in history) + time.time() - scoring) / 60, 1),
        "peak_vram_gb": peak,
        "ms_per_window": round(ms, 1),
        "fold_hash": fold_hash(folds),
        "gpu": torch.cuda.get_device_name(0) if device == "cuda" else None,
        "versions": versions(),
    }
    if extra:
        info["extra"] = extra["key"]
    # Written last: this file marks the fold as finished.
    partial = out / f"fold{k}.json.partial"
    partial.write_text(json.dumps(info, indent=2))
    replace_file(partial, out / f"fold{k}.json")
    checkpoint.delete()
    return None


def fold_hash(folds):
    return vlm_data.plan_hash(sorted((t, int(k)) for t, k in folds.items()))


def versions():
    from importlib.metadata import PackageNotFoundError, version

    found = {"python": platform.python_version(), "os": platform.platform()}
    for name in ("torch", "transformers", "peft", "accelerate"):
        try:
            found[name] = version(name)
        except PackageNotFoundError:
            found[name] = None
    return found


# ======================================================================================
# 4. Reference without a VLM: linear classifier on the raw DAPD images
# ======================================================================================
def ridge_scores(x, y, z, lam=RIDGE):
    """Class-balanced kernel ridge regression (linear kernel), squashed to 0..1."""
    import numpy as np

    mean, std = x.mean(0), x.std(0) + 1e-3
    x, z = (x - mean) / std, (z - mean) / std
    weight = np.sqrt(np.where(y, 0.5 / y.sum(), 0.5 / (~y).sum()) * len(y))
    kernel = x @ x.T / x.shape[1]
    target = np.where(y, 1.0, -1.0)
    a = np.linalg.solve(
        weight[:, None] * kernel * weight[None] + lam * np.eye(len(y)), weight * target
    )
    return 1 / (1 + np.exp(-2 * (z @ x.T / x.shape[1]) @ (weight * a)))


def run_linear(images, samples, folds):
    import numpy as np
    import pandas as pd

    out = cv_dir() / LINEAR
    done = out / "info.json"  # written last
    if done.is_file() and json.loads(done.read_text())["fold_hash"] == fold_hash(folds):
        print("LINEAR: already done, skipped")
        return
    out.mkdir(parents=True, exist_ok=True)
    fall = samples.label == "fall"

    def pixels(indices):
        return np.stack(
            [
                images[i].astype(np.float64).reshape(8, 13, 4, 40, 5).mean((2, 4)).ravel()
                for i in indices
            ]
        )

    for k in range(FOLDS):
        parts = fold_parts(samples, folds, k)
        x, y = pixels(parts["train"]), fall[parts["train"]].to_numpy()
        frames = []
        for name in ("val", "control", "long_normal"):
            p = ridge_scores(x, y, pixels(parts[name]))
            frames.append(samples.loc[parts[name]].assign(part=name, p_fall=p))
        pd.concat(frames).assign(fold=k).to_csv(out / f"fold{k}.csv", index=False)
        print(f"LINEAR fold {k} done")
    (out / "info.json").write_text(json.dumps({"fold_hash": fold_hash(folds), "ridge": RIDGE}))


# ======================================================================================
# 5. Report
# ======================================================================================
def best_accuracy_threshold(y, p):
    """Threshold with the best accuracy; the middle one when several tie."""
    grid = [round(0.05 * k, 2) for k in range(1, 20)]
    acc = [((p >= t) == y).mean() for t in grid]
    tied = [t for t, a in zip(grid, acc) if a == max(acc)]
    return tied[len(tied) // 2]


def cross_fitted(d, rule):
    """Threshold of each fold comes from the other folds. Returns one threshold per row."""
    val = d[d.part == "val"]
    thr = {}
    for k in sorted(d.fold.unique()):
        other = val[val.fold != k]
        thr[k] = rule((other.label == "fall").to_numpy(), other.p_fall.to_numpy())
    return d.fold.map(thr), thr


def fold_aucs(val):
    return [
        vlm_metrics.auc_roc((g.label == "fall").to_numpy(), g.p_fall.to_numpy())
        for _, g in val.groupby("fold")
    ]


def control_score(control, alarm):
    """Balanced accuracy on the windows before the cue: 0.5 is chance, more means that the
    recording gives the answer away. nan without falls or without normal clips."""
    fall, a = control.label == "fall", alarm[control.index]
    return (float(a[fall].mean()) + float((~a[~fall]).mean())) / 2


def summarise(d):
    """All metrics of one finished run (every fold present)."""
    val = d[d.part == "val"]
    aucs = fold_aucs(val)
    out = {"auc_mean": sum(aucs) / len(aucs), "auc_folds": aucs, "auc_min": min(aucs)}
    for name, rule in (("recall95", tn.choose_threshold), ("best_acc", best_accuracy_threshold)):
        thr, by_fold = cross_fitted(d, rule)
        alarm = d.p_fall >= thr
        y, a = val.label == "fall", alarm[val.index]
        tp, fp = int((a & y).sum()), int((a & ~y).sum())
        fn, tn_ = int((~a & y).sum()), int((~a & ~y).sum())
        precision = tp / (tp + fp) if tp + fp else float("nan")
        recall = tp / (tp + fn)
        c, ln = d[d.part == "control"], d[d.part == "long_normal"].sort_values("start_s")
        events = 0
        for _, g in ln.groupby("take_id"):
            on = alarm[g.index].to_numpy()
            events += int(on[0]) + int((on[1:] & ~on[:-1]).sum())
        out[name] = {
            "thresholds": [float(by_fold[k]) for k in sorted(by_fold)],
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "tn": tn_,
            "accuracy": (tp + tn_) / len(val),
            "accuracy_ci95": vlm_metrics.wilson(tp + tn_, len(val)),
            "precision": precision,
            "recall": recall,
            "recall_ci95": vlm_metrics.wilson(tp, tp + fn),
            "f1": 2 * tp / (2 * tp + fp + fn) if tp + fp + fn else float("nan"),
            "fpr": fp / (fp + tn_),
            "control": control_score(c, alarm),
            "alarm_share": float(alarm[ln.index].mean()),
            "alarms_per_normal_clip": events / ln.take_id.nunique(),
        }
    return out


def bootstrap_difference(a, b, repeats=2000, seed=0):
    """Mean fold AUC of b minus a, with a 95% interval. Takes are resampled within fold and label,
    the same takes for both runs. None when the runs do not share falls and normal takes in every
    fold."""
    import numpy as np

    keys = ["take_id", "fold", "label"]
    m = a[a.part == "val"][keys + ["p_fall"]].merge(
        b[b.part == "val"][keys + ["p_fall"]], on=keys, suffixes=("_a", "_b")
    )
    rng = np.random.default_rng(seed)
    cells = []
    for _, g in m.groupby("fold"):
        f = (g.label == "fall").to_numpy()
        pairs = g[["p_fall_a", "p_fall_b"]].to_numpy()
        cells.append((pairs[f], pairs[~f]))
    if len(cells) < a.fold.nunique() or not all(len(f) and len(n) for f, n in cells):
        return None

    def difference(pick):
        total = 0.0
        for fall, normal in cells:
            f, n = pick(fall), pick(normal)
            y = np.r_[np.ones(len(f), bool), np.zeros(len(n), bool)]
            p = np.concatenate([f, n])
            total += vlm_metrics.auc_roc(y, p[:, 1]) - vlm_metrics.auc_roc(y, p[:, 0])
        return total / len(cells)

    draws = [difference(lambda x: x[rng.integers(len(x), size=len(x))]) for _ in range(repeats)]
    low, high = np.percentile(draws, [2.5, 97.5])
    return difference(lambda x: x), float(low), float(high)


def decide(m):
    """Conditions for training the final model, fixed before the first run (guide, section 6)."""
    r = m["recall95"]
    return {
        "mean AUC >= 0.93": m["auc_mean"] >= 0.93,
        "worst fold AUC >= 0.90": m["auc_min"] >= 0.90,
        "accuracy >= 88%": r["accuracy"] >= 0.88,
        "recall >= 95%": r["recall"] >= 0.95,
        "control <= 0.60": r["control"] <= CONTROL_MAX,
    }


def new_clip_checks(runs):
    """Do the new clips help, and at what price? Four rows for every Job B run (A2, 112 px).

    A run that is missing gives a row without a value, so the report never hides a gap."""

    def difference(name, first, second, limit=None):
        row = {"check": name, "clips": 0, "value": None, "interval": None, "passed": None}
        a, b = runs.get(first), runs.get(second)
        found = None if a is None or b is None else bootstrap_difference(a, b)
        if found:
            row["clips"] = len({*a.take_id[a.part == "val"]} & {*b.take_id[b.part == "val"]})
            row["value"], row["interval"] = found[0], list(found[1:])
            if limit is not None:
                row["passed"] = bool(found[0] > limit)
        return row

    def control(name, run):
        row = {"check": name, "clips": 0, "value": None, "interval": None, "passed": None}
        if run in runs:
            d = runs[run]
            alarm = d.p_fall >= cross_fitted(d, tn.choose_threshold)[0]  # rule 1, as in decide()
            c = d[(d.part == "control") & is_new(d)]
            score = control_score(c, alarm)
            if math.isfinite(score):
                row |= {"clips": len(c), "value": score, "passed": score <= CONTROL_MAX}
        return row

    pattern = rf"A2_112px_s(\d+)_{DATASET_ID}(_jobA)?"
    seeds = {int(hit[1]) for hit in (re.fullmatch(pattern, name) for name in runs) if hit}
    out = {}
    for seed in sorted(seeds | {42}):
        a, b = (run_name("A2", 112, seed, job) for job in ("A", "B"))
        # Only the clips that both runs scored are compared: new ones with Job A, older ones with
        # RUN-013.
        out[b] = [
            difference(f"AUC on new clips, Job B - Job A (> {NEW_GAIN_MIN})", a, b, NEW_GAIN_MIN),
            *(
                difference(f"AUC on older clips, Job B - {run_id}", name, b)
                for run_id, name in OLDER_RUNS.items()
            ),
            control(f"Control on new clips, Job B (<= {CONTROL_MAX:.2f})", b),
        ]
    return out


def new_clip_lines(checks):
    lines = ["", "## New clips of 24 December: Job B against Job A and RUN-013", ""]
    lines += [
        "| Run | Check | Clips | Value | 95% interval | Result |",
        "|---|---|---|---|---|---|",
    ]
    results = {True: "PASS", False: "not passed", None: "no limit"}
    for run, rows in checks.items():
        for row in rows:
            clips, value, interval, result = row["clips"], "not available", "", ""
            if row["value"] is not None:
                value, result = f"{row['value']:.4f}", results[row["passed"]]
            if row["interval"]:
                value = f"{row['value']:+.4f}"
                interval = f"{row['interval'][0]:+.4f} to {row['interval'][1]:+.4f}"
            lines.append(f"| {run} | {row['check']} | {clips} | {value} | {interval} | {result} |")
    return lines


def load_runs(root):
    import pandas as pd

    runs = {}
    for folder in sorted(p for p in root.iterdir() if p.is_dir()):
        files = [folder / f"fold{k}.csv" for k in range(FOLDS)]
        marks = [folder / f"fold{k}.json" for k in range(FOLDS)]
        complete = all(f.is_file() for f in files)
        if folder.name not in REFERENCES:
            complete = complete and all(f.is_file() for f in marks)
        if not complete:
            print(f"{folder.name}: not all {FOLDS} folds are finished, left out")
            continue
        runs[folder.name] = pd.concat([pd.read_csv(f) for f in files], ignore_index=True)
    return runs


def write_report(root):
    if not root.is_dir():
        raise SystemExit(f"no results in {root}")
    runs = load_runs(root)
    if not runs:
        raise SystemExit("no finished run yet")
    table = {name: summarise(d) for name, d in runs.items()}
    lines = ["# vlm_cv results", "", "Held-out folds of the train + val takes. No test data.", ""]
    lines += ["| Run | AUC mean | AUC per fold | Worst fold |", "|---|---|---|---|"]
    for name, m in table.items():
        each = ", ".join(f"{a:.3f}" for a in m["auc_folds"])
        lines.append(f"| {name} | {m['auc_mean']:.3f} | {each} | {m['auc_min']:.3f} |")
    for rule, title in (
        ("recall95", "Threshold rule 1: recall >= 95% first (the rule of RUN-008 and RUN-012)"),
        ("best_acc", "Threshold rule 2: best accuracy"),
    ):
        lines += ["", f"## {title}", ""]
        lines += [
            (
                "| Run | Acc. % (95% CI) | Prec. % | Recall % (95% CI) | F1 % | FPR % | Control "
                "| Alarm share % | Alarms per normal clip | Thresholds |"
            ),
            "|" + "---|" * 10,
        ]
        for name, m in table.items():
            r = m[rule]
            ci = [f"{100 * a:.0f}-{100 * b:.0f}" for a, b in (r["accuracy_ci95"], r["recall_ci95"])]
            lines.append(
                f"| {name} | {100 * r['accuracy']:.1f} ({ci[0]}) | {100 * r['precision']:.1f} "
                f"| {100 * r['recall']:.1f} ({ci[1]}) | {100 * r['f1']:.1f} | {100 * r['fpr']:.1f} "
                f"| {r['control']:.2f} | {100 * r['alarm_share']:.1f} "
                f"| {r['alarms_per_normal_clip']:.2f} | {r['thresholds']} |"
            )
    lines += ["", "## AUC difference (second minus first, 95% bootstrap interval)", ""]
    lines += ["| Pair | Difference | Interval | Clear? |", "|---|---|---|---|"]
    differences, names = {}, list(runs)
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            found = bootstrap_difference(runs[a], runs[b])
            differences[f"{a} -> {b}"] = found and list(found)
            if not found:
                lines.append(f"| {a} -> {b} | not available | too few shared clips | |")
                continue
            d, low, high = found
            clear = "yes" if low > 0 or high < 0 else "no"
            lines.append(f"| {a} -> {b} | {d:+.3f} | {low:+.3f} to {high:+.3f} | {clear} |")
    new_clips = new_clip_checks(runs)
    lines += new_clip_lines(new_clips)
    lines += ["", "## Conditions for the final training", ""]
    trained = [n for n in table if n not in REFERENCES]
    # Job A only measures the effect of the new clips; it is no candidate for the final model.
    checks = {n: decide(table[n]) for n in trained if not n.endswith("_jobA")}
    for name, c in checks.items():
        lines.append(f"- {name}: {'PASS' if all(c.values()) else 'not passed'}")
        lines += [f"  - [{'x' if ok else ' '}] {what}" for what, ok in c.items()]
    lines += ["", "## Cost", "", "| Run | Minutes per fold | Peak VRAM GB | ms per window |"]
    lines.append("|---|---|---|---|")
    for name in trained:
        infos = [json.loads((root / name / f"fold{k}.json").read_text()) for k in range(FOLDS)]
        cells = [
            ", ".join(str(i[key]) for i in infos)
            for key in ("minutes", "peak_vram_gb", "ms_per_window")
        ]
        lines.append(f"| {name} | " + " | ".join(cells) + " |")
    text = "\n".join(lines) + "\n"
    (root / "report.md").write_text(text, encoding="utf-8")
    payload = {"runs": table, "auc_differences": differences, "conditions": checks}
    payload["new_clips"] = new_clips
    (root / "report.json").write_text(json.dumps(payload, indent=2, default=float))
    print(text)
    target = root / "vlm_cv_results.zip"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(root.rglob("*")):
            if f.suffix in (".csv", ".json", ".md", ".txt") and not f.name.startswith("._"):
                z.write(f, f.relative_to(root))
    print("send back:", target)


# ======================================================================================
# 6. Command line
# ======================================================================================
def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--arms", nargs="+", choices=sorted(ARMS), default=[])
    ap.add_argument("--size", type=int, default=112, help="pixels per DAPD frame (112 or 128)")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--model", default="Qwen/Qwen3.5-0.8B")
    ap.add_argument(
        "--job",
        choices=["A", "B"],
        default="B",
        help="B: train and score on all clips; A: train on the older clips, score the new ones",
    )
    ap.add_argument("--linear", action="store_true", help="reference without a VLM")
    ap.add_argument("--smoke", action="store_true", help="a few windows of fold 0, saves nothing")
    ap.add_argument("--report", action="store_true")
    args = ap.parse_args(argv)
    if not (args.arms or args.linear or args.report):
        ap.error("nothing to do: use --linear, --arms or --report")
    if args.job == "A" and (args.linear or not args.arms):
        ap.error("--job A needs --arms and does not go with --linear")
    if args.size % 16:
        ap.error("--size must be a multiple of 16")
    return args


def load_data():
    """Images, rows and folds of the 424 train and val takes: 334 older and 90 new ones."""
    tn.check_paths()
    sys.path.insert(0, str(Path(tn.REPO_DIR) / "ai"))
    sys.dont_write_bytecode = True
    # Always the full cache of variant D, also for --smoke, so a smoke test checks the real data.
    images, samples = tn.load_or_build(argparse.Namespace(smoke=False, rebuild=False, variant="D"))
    sealed = sorted(tn.sealed_test_ids() & set(samples.take_id))
    if sealed:
        raise SystemExit(f"{len(sealed)} test clips of 24 December were loaded, e.g. {sealed[0]}")
    images, samples = keep_train_val(images, samples)
    folds = assign_folds(samples)
    takes = samples.drop_duplicates("take_id")
    expected = sum(vlm_data.EXPECTED_TAKES[s] for s in ("train", "val"))
    if len(takes) != expected:
        raise SystemExit(
            f"{len(takes)} takes instead of {expected}: the dataset is not {DATASET_ID}, "
            "or the cache skipped a clip"
        )
    print(f"{len(takes)} takes, fold hash {fold_hash(folds)}")
    older = assign_folds(samples[~is_new(samples)])
    print(f"{len(older)} older takes alone, fold hash {fold_hash(older)}")
    return images, samples, folds


def main(argv=None):
    args = parse_args(argv)
    if args.arms:
        signal.signal(signal.SIGINT, ask_to_stop)
    if args.arms or args.linear:
        images, samples, folds = load_data()
        if args.linear:
            run_linear(images, samples, folds)
        hours = 0.0
        for arm in args.arms:
            for k in range(1 if args.smoke else FOLDS):
                hours += run_fold(args, images, samples, folds, arm, k) or 0.0
        if args.smoke and args.arms:
            print(f"SMOKE OK for all arms, about {hours:.1f} h in total")
    if args.report:
        write_report(cv_dir())


if __name__ == "__main__":
    try:
        main()
    except (Stopped, KeyboardInterrupt):
        raise SystemExit("STOPPED. Run the same command again to continue.") from None
