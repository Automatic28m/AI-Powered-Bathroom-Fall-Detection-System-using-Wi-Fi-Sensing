"""Which part of the VLM should be trained? 3-fold cross-validation on the train + val takes.

RUN-012 trained LoRA in the language model only and kept the image encoder frozen. This script
compares that setup with LoRA in the image encoder. Guide: VLM_ENCODER_EXPERIMENT.md (Thai).

  python vlm_cv.py --linear                 reference without a VLM (CPU, a few minutes)
  python vlm_cv.py --smoke --arms A0 A1 A2  checks the whole chain and estimates the time
  python vlm_cv.py --arms A0 A1 A2          the experiment; run it again to continue after a stop
  python vlm_cv.py --report                 tables, decision rules and the zip to send back

Test and free-move takes are dropped right after loading: no mode of this script predicts them.
"""

from __future__ import annotations

import argparse
import json
import math
import platform
import random
import re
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


# ======================================================================================
# 1. Folds and windows
# ======================================================================================
def keep_train_val(images, samples):
    """Images and rows of the train and val takes only, renumbered together: vlm_data uses the
    row index as a position in the image array."""
    keep = samples.split.isin(["train", "val"]).to_numpy()
    return images[keep], samples[keep].reset_index(drop=True)


def assign_folds(samples):
    """take_id -> fold. Consecutive blocks of trials per person, dataset version and activity, so
    neighbouring recordings stay together, like the time-block split of train_nitro.py."""
    cols = ["take_id", "volunteer", "gen", "activity"]
    takes = samples.drop_duplicates("take_id")[cols].copy()
    takes["trial"] = [int((re.findall(r"\d+", t) or ["0"])[-1]) for t in takes.take_id]
    takes = takes.sort_values(["volunteer", "gen", "activity", "trial", "take_id"])
    groups = takes.groupby(["volunteer", "gen", "activity"])
    fold = groups.cumcount() * FOLDS // groups.take_id.transform("size")
    return dict(zip(takes.take_id, fold.astype(int)))


def fold_parts(samples, folds, k):
    """Same window rules as RUN-008 variant D: the held-out fold plays the part of validation."""
    s = samples.copy()
    held = s.take_id.map(folds) == k
    s["split"] = ["val" if h else "train" for h in held]
    parts = vlm_data.select_parts(s, "D")
    return {
        "train": parts["train"],
        "val": parts["val"],
        "control": s.index[held & s.is_control].tolist(),
        "long_normal": parts["val_long_normal"],
    }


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
            out.append(float(scorer.logits(rgb_of(images, i, size)).softmax(0)[1]))
    return np.array(out)


def lr_factor(step, total):
    warm = CV["warmup_steps"]
    if step < warm:
        return (step + 1) / warm
    return 0.5 * (1 + math.cos(math.pi * min(1.0, (step - warm) / max(1, total - warm))))


def train(scorer, images, samples, parts, arm, size, seed, smoke):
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
    history = []
    for epoch in range(1, epochs + 1):
        t0, running, correct = time.time(), 0.0, 0
        plan = planner.plan()
        if smoke:
            plan = plan[: 3 * CV["accum_steps"]]
        scorer.model.train()
        optimizer.zero_grad()
        for n, (i, step, flip, _) in enumerate(plan, 1):
            y = torch.tensor([int(fall[i])], device=scorer.device)
            with autocast(scorer.device):
                z = scorer.logits(rgb_of(images, i, size, step, flip)).unsqueeze(0)
            loss = F.cross_entropy(z, y)
            (loss / CV["accum_steps"]).backward()
            if epoch == 1 and n == 1:
                check_gradients(scorer, arm)
            if not math.isfinite(loss.item()):
                raise SystemExit(f"{arm}: the loss is not finite at epoch {epoch}, window {n}")
            running += loss.item()
            correct += int(z.argmax(1).item() == y.item())
            if n % CV["accum_steps"] == 0 or n == len(plan):
                torch.nn.utils.clip_grad_norm_(params, 1.0)
                optimizer.step()
                schedule.step()
                optimizer.zero_grad()
            if n % 200 == 0:
                print(f"    {n}/{len(plan)} windows, loss {running / n:.3f}", flush=True)
        seconds = time.time() - t0
        row = {
            "epoch": epoch,
            "train_loss": running / len(plan),
            "train_acc": correct / len(plan),
            "seconds": round(seconds, 1),
            "seconds_per_window": round(seconds / len(plan), 3),
        }
        if not smoke:  # for the learning curve only; nothing is chosen from it
            row["held_out_auc"] = vlm_metrics.auc_roc(
                truth, predict(scorer, images, parts["val"], size)
            )
        history.append(row)
        print("  ", row, flush=True)
    return history, len(planner)


# ======================================================================================
# 3. One fold
# ======================================================================================
def cv_dir():
    return Path(tn.WORK_DIR) / "vlm_cv"


def run_name(arm, size, seed):
    return f"{arm}_{size}px_s{seed}"


def run_fold(args, images, samples, folds, arm, k):
    import numpy as np
    import pandas as pd
    import torch
    import vlm_train

    out = cv_dir() / run_name(arm, args.size, args.seed)
    if (out / f"fold{k}.json").is_file() and not args.smoke:
        print(f"{out.name} fold {k}: already done, skipped")
        return None
    print(f"=== {out.name} fold {k}", flush=True)
    parts = fold_parts(samples, folds, k)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    if device == "cpu" and not args.smoke:
        raise SystemExit("no CUDA GPU: run check_setup.bat first")
    if device == "cuda":
        memory = torch.cuda.get_device_properties(0).total_memory / 2**30
        torch.cuda.set_per_process_memory_fraction(min(1.0, CV["vram_cap_gb"] / memory))
        torch.cuda.reset_peak_memory_stats()
    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    started = time.time()
    scorer = vlm_train.Scorer(args.model, "mosaic", (), device)
    speed_up_patch_embed(scorer.model)
    counts = attach_lora(scorer, arm)
    trainable = sum(p.numel() for _, p in scorer.trainable)
    print(f"  LoRA layers {counts}, {trainable / 1e6:.2f} M trainable parameters")
    history, per_epoch = train(
        scorer, images, samples, parts, arm, args.size, args.seed, args.smoke
    )
    frames, t0, n = [], time.time(), 0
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
        "fold": k,
        "model": args.model,
        "settings": CV,
        "lora_layers": counts,
        "trainable_parameters": trainable,
        "train_windows_per_epoch": per_epoch,
        "history": history,
        "minutes": round((time.time() - started) / 60, 1),
        "peak_vram_gb": peak,
        "ms_per_window": round(ms, 1),
        "fold_hash": fold_hash(folds),
        "gpu": torch.cuda.get_device_name(0) if device == "cuda" else None,
        "versions": versions(),
    }
    # Written last: this file marks the fold as finished.
    (out / f"fold{k}.json").write_text(json.dumps(info, indent=2))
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

    out = cv_dir() / "LINEAR"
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
        yc, ac = c.label == "fall", alarm[c.index]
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
            "control": (float(ac[yc].mean()) + float((~ac[~yc]).mean())) / 2,
            "alarm_share": float(alarm[ln.index].mean()),
            "alarms_per_normal_clip": events / ln.take_id.nunique(),
        }
    return out


def bootstrap_difference(a, b, repeats=2000, seed=0):
    """Mean fold AUC of b minus a, with a 95% interval. Takes are resampled within fold and label,
    the same takes for both runs."""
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
        "control <= 0.60": r["control"] <= 0.60,
    }


def load_runs(root):
    import pandas as pd

    runs = {}
    for folder in sorted(p for p in root.iterdir() if p.is_dir()):
        files = [folder / f"fold{k}.csv" for k in range(FOLDS)]
        marks = [folder / f"fold{k}.json" for k in range(FOLDS)]
        complete = all(f.is_file() for f in files)
        if folder.name != "LINEAR":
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
            d, low, high = bootstrap_difference(runs[a], runs[b])
            differences[f"{a} -> {b}"] = [d, low, high]
            clear = "yes" if low > 0 or high < 0 else "no"
            lines.append(f"| {a} -> {b} | {d:+.3f} | {low:+.3f} to {high:+.3f} | {clear} |")
    lines += ["", "## Conditions for the final training", ""]
    checks = {n: decide(m) for n, m in table.items() if n != "LINEAR"}
    for name, c in checks.items():
        lines.append(f"- {name}: {'PASS' if all(c.values()) else 'not passed'}")
        lines += [f"  - [{'x' if ok else ' '}] {what}" for what, ok in c.items()]
    lines += ["", "## Cost", "", "| Run | Minutes per fold | Peak VRAM GB | ms per window |"]
    lines.append("|---|---|---|---|")
    for name in checks:
        infos = [json.loads((root / name / f"fold{k}.json").read_text()) for k in range(FOLDS)]
        cells = [
            ", ".join(str(i[key]) for i in infos)
            for key in ("minutes", "peak_vram_gb", "ms_per_window")
        ]
        lines.append(f"| {name} | " + " | ".join(cells) + " |")
    text = "\n".join(lines) + "\n"
    (root / "report.md").write_text(text, encoding="utf-8")
    payload = {"runs": table, "auc_differences": differences, "conditions": checks}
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
    ap.add_argument("--linear", action="store_true", help="reference without a VLM")
    ap.add_argument("--smoke", action="store_true", help="a few windows of fold 0, saves nothing")
    ap.add_argument("--report", action="store_true")
    args = ap.parse_args(argv)
    if not (args.arms or args.linear or args.report):
        ap.error("nothing to do: use --linear, --arms or --report")
    if args.size % 16:
        ap.error("--size must be a multiple of 16")
    return args


def main(argv=None):
    args = parse_args(argv)
    if args.arms or args.linear:
        tn.check_paths()
        sys.path.insert(0, str(Path(tn.REPO_DIR) / "ai"))
        sys.dont_write_bytecode = True
        # Always the full cache of variant D, also for --smoke, so a smoke test checks the real data.
        images, samples = tn.load_or_build(
            argparse.Namespace(smoke=False, rebuild=False, variant="D")
        )
        images, samples = keep_train_val(images, samples)
        folds = assign_folds(samples)
        takes = samples.drop_duplicates("take_id")
        expected = sum(vlm_data.EXPECTED_TAKES[s] for s in ("train", "val"))
        if len(takes) != expected:
            raise SystemExit(f"{len(takes)} takes instead of {expected}: the dataset is not DS-004")
        print(f"{len(takes)} takes, fold hash {fold_hash(folds)}")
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
    main()
