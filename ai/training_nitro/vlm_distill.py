"""Does the VLM learn better when R(2+1)D also teaches it? Same 3 folds as vlm_cv.py.

  python vlm_distill.py --smoke --arm A1     checks teacher and student on this computer
  python vlm_distill.py --teachers           trains the teachers and writes their soft labels
  python vlm_distill.py --students --arm A1  trains the VLM with them, then: vlm_cv.py --report
  python vlm_distill.py --status             what is finished; trains nothing

The only change against the run <arm> of vlm_cv.py is the loss, so the two can be compared.

No leak: for held-out fold k every teacher is trained without fold k, and a training take gets its
soft label only from teachers that never saw that take. Test and free-move takes are never used.
Every command can be stopped and run again. Runbook: NITRO_AGENT_RUNBOOK_DISTILL.md (Thai).
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import shutil
import signal
import time
from pathlib import Path

import train_nitro as tn
import vlm_cv
import vlm_data
import vlm_metrics

# Fixed before the first run. Nothing here is tuned on the held-out folds.
TEACHER = {
    "inner_folds": 4,
    "seeds": [42, 43, 44],  # averaged: one seed of R(2+1)D varies a lot (RUN-008)
    "epochs": 6,  # no early stopping: it would need more held-out takes
    "lr": 1e-4,  # then cosine decay to zero
    "weight_decay": 1e-4,
    "batch_size": 8,
    "frozen": tn.FROZEN,  # only layer4 and fc learn, as in RUN-008.1
}
DISTILL = {"weight": 0.5, "temperature": 2.0}
MEAN, STD = (0.43216, 0.394666, 0.37645), (0.22803, 0.22145, 0.216989)  # Kinetics-400


def teacher_dir():
    return vlm_cv.cv_dir() / "TEACHER"


# ======================================================================================
# 1. Who teaches what
# ======================================================================================
def teacher_parts(samples, folds, k, j):
    """Windows of one teacher: held-out fold k, inner block j of the other takes.

    train: what it learns from; soft: the training windows of block j that it labels;
    val, control, long_normal: fold k, only to compare R(2+1)D with the VLM.
    """
    outer = vlm_cv.fold_parts(samples, folds, k)
    student = samples[samples.take_id.map(folds) != k]
    inner = vlm_cv.assign_folds(student, TEACHER["inner_folds"])
    block = samples.take_id.map(inner)  # missing for the takes of fold k
    return {
        "train": [i for i in outer["train"] if block[i] != j],
        "soft": [i for i in outer["train"] if block[i] == j],
        **{name: outer[name] for name in ("val", "control", "long_normal")},
    }


def jobs():
    return [
        (k, seed, j)
        for k in range(vlm_cv.FOLDS)
        for seed in TEACHER["seeds"]
        for j in range(TEACHER["inner_folds"])
    ]


def job_file(k, seed, j):
    return teacher_dir() / "parts" / f"fold{k}_s{seed}_b{j}.json"


# ======================================================================================
# 2. Teacher: R(2+1)D-18
# ======================================================================================
def build_teacher(weights="KINETICS400_V1"):
    from torch import nn
    from torchvision.models.video import r2plus1d_18

    model = r2plus1d_18(weights=weights)
    model.fc = nn.Linear(model.fc.in_features, 2)
    for name in TEACHER["frozen"]:
        getattr(model, name).requires_grad_(False)
    return model


def videos(images, plan):
    """Batch of normalised clips; plan = [(window, step, flip)]. Same pixels as the VLM sees."""
    import numpy as np
    import torch

    clips = np.stack([vlm_cv.rgb_of(images, i, None, step, flip) for i, step, flip in plan])
    x = torch.from_numpy(clips).permute(0, 4, 1, 2, 3).float() / 255
    return (x - torch.tensor(MEAN).view(1, 3, 1, 1, 1)) / torch.tensor(STD).view(1, 3, 1, 1, 1)


def check_stop():
    if vlm_cv.STOP["asked"]:
        raise vlm_cv.Stopped


def half_precision(device):
    import torch

    return torch.autocast(device, dtype=torch.float16, enabled=device == "cuda")


def teacher_scores(model, images, indices, device):
    import torch

    model.eval()
    out, size = [], TEACHER["batch_size"]
    with torch.no_grad(), half_precision(device):
        for a in range(0, len(indices), size):
            check_stop()
            x = videos(images, [(i, 0, False) for i in indices[a : a + size]]).to(device)
            out += model(x).float().softmax(1)[:, 1].cpu().tolist()
    return out


def train_teacher(model, images, samples, parts, seed, device, steps=None):
    """Trains one teacher; steps limits it for the quick check. Returns the loss per epoch."""
    import torch
    import torch.nn.functional as F

    fall = samples.label == "fall"
    params = [p for p in model.parameters() if p.requires_grad]
    optimizer = torch.optim.Adam(params, lr=TEACHER["lr"], weight_decay=TEACHER["weight_decay"])
    scaler = torch.amp.GradScaler("cuda", enabled=device == "cuda")
    planner, size = vlm_data.EpochPlanner(samples, parts), TEACHER["batch_size"]
    total = TEACHER["epochs"] * math.ceil(len(planner) / size)
    losses, done = [], 0
    random.seed(seed)
    for _ in range(1 if steps else TEACHER["epochs"]):
        plan = planner.plan()
        plan = plan[: steps * size] if steps else plan
        model.train()
        for name in TEACHER["frozen"]:  # keep the pretrained batch-norm statistics
            getattr(model, name).eval()
        running = 0.0
        for a in range(0, len(plan), size):
            check_stop()
            batch = plan[a : a + size]
            for group in optimizer.param_groups:
                group["lr"] = TEACHER["lr"] * 0.5 * (1 + math.cos(math.pi * done / total))
            y = torch.tensor([int(fall[i]) for i, *_ in batch], device=device)
            x = videos(images, [(i, step, flip) for i, step, flip, _ in batch]).to(device)
            with half_precision(device):
                z = model(x)
            loss = F.cross_entropy(z.float(), y)
            if not math.isfinite(loss.item()):
                raise SystemExit("teacher: the loss is not finite")
            optimizer.zero_grad()
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            running += loss.item() * len(batch)
            done += 1
        losses.append(running / len(plan))
    return losses


def job_key(folds, k, seed, j):
    return {
        "fold": k,
        "seed": seed,
        "block": j,
        "settings": TEACHER,
        "fold_hash": vlm_cv.fold_hash(folds),
    }


def job_done(folds, k, seed, j):
    path = job_file(k, seed, j)
    if not path.is_file():
        return False
    if json.loads(path.read_text())["key"] != job_key(folds, k, seed, j):
        raise SystemExit(f"{path} was made with other settings: move it away or delete it")
    return True


def run_teacher(images, samples, folds, k, seed, j, device):
    import pandas as pd
    import torch

    started = time.time()
    parts = teacher_parts(samples, folds, k, j)
    torch.manual_seed(seed)
    model = build_teacher().to(device)
    losses = train_teacher(model, images, samples, parts, seed, device)
    frames = [
        samples.loc[parts[name]].assign(
            part=name, p_fall=teacher_scores(model, images, parts[name], device)
        )
        for name in ("soft", "val", "control", "long_normal")
    ]
    path = job_file(k, seed, j)
    path.parent.mkdir(parents=True, exist_ok=True)
    pd.concat(frames).to_csv(path.with_suffix(".csv"), index=False)
    info = {
        "key": job_key(folds, k, seed, j),
        "loss": losses,
        "minutes": round((time.time() - started) / 60, 2),
        "peak_vram_gb": round(torch.cuda.max_memory_allocated() / 2**30, 2)
        if device == "cuda"
        else None,
    }
    partial = path.with_suffix(".partial")
    partial.write_text(json.dumps(info, indent=2))
    vlm_cv.replace_file(partial, path)  # written last: marks this teacher as finished
    return info["minutes"]


def run_teachers(images, samples, folds):
    device = vlm_cv.pick_device()
    todo = [job for job in jobs() if not job_done(folds, *job)]
    print(f"teachers: {len(jobs()) - len(todo)} of {len(jobs())} finished", flush=True)
    for n, job in enumerate(todo, 1):
        check_stop()
        minutes = run_teacher(images, samples, folds, *job, device)
        left = (len(todo) - n) * minutes
        print(
            f"  teacher {job_file(*job).stem}: {minutes} min, about {left:.0f} min left", flush=True
        )
    write_reference(folds)
    quality = teacher_quality(samples, folds)
    print("TEACHERS DONE, soft label AUC per fold", [round(a, 3) for a in quality])


# ======================================================================================
# 3. Soft labels
# ======================================================================================
def read_scores(folds, k):
    """All teacher scores of held-out fold k."""
    import pandas as pd

    frames = []
    for job in (job for job in jobs() if job[0] == k):
        if not job_done(folds, *job):
            raise SystemExit("the teachers are not finished: run --teachers first")
        frames.append(pd.read_csv(job_file(*job).with_suffix(".csv")).assign(block=job[2]))
    return pd.concat(frames, ignore_index=True)


def soft_labels(samples, folds, k):
    """window index -> p(fall), the mean of the seeds. Covers every training window of fold k."""
    d = read_scores(folds, k)
    d = d[d.part == "soft"]
    counts = d.groupby(["take_id", "start_s"]).p_fall.agg(["mean", "size"])
    table = {(t, round(s, 2)): p for (t, s), p in counts["mean"].items()}
    train = vlm_cv.fold_parts(samples, folds, k)["train"]
    out = {i: table.get((samples.take_id[i], round(samples.start_s[i], 2))) for i in train}
    if None in out.values() or (counts["size"] != len(TEACHER["seeds"])).any():
        raise SystemExit(f"fold {k}: the soft labels do not match the training windows")
    return out


def teacher_quality(samples, folds):
    """AUC of the soft labels per fold, on the window that is used for scoring (2 s)."""
    aucs = []
    for k in range(vlm_cv.FOLDS):
        soft = soft_labels(samples, folds, k)
        used = [i for i in soft if samples.start_s[i] == tn.EVAL_START_S]
        y = (samples.label[used] == "fall").to_numpy()
        aucs.append(vlm_metrics.auc_roc(y, [soft[i] for i in used]))
    return aucs


def held_out_quality(folds):
    """AUC of the teachers per fold, on the takes that the arms of vlm_cv.py are scored on.

    As in the soft labels, only the seeds are averaged. Every inner block gives one AUC, and a fold
    gets the mean of its blocks. The TEACHER row averages all models, so it is not used here.
    """
    aucs = []
    for k in range(vlm_cv.FOLDS):
        d = read_scores(folds, k)
        d = d[d.part == "val"]
        mean = d.groupby(["block", "take_id", "start_s", "label"], as_index=False).p_fall.mean()
        blocks = [
            vlm_metrics.auc_roc((g.label == "fall").to_numpy(), g.p_fall.tolist())
            for _, g in mean.groupby("block")
        ]
        aucs.append(sum(blocks) / len(blocks))
    return aucs


def write_reference(folds):
    """R(2+1)D on the same held-out takes: the mean of all teachers of a fold."""
    for k in range(vlm_cv.FOLDS):
        d = read_scores(folds, k)
        d = d[d.part != "soft"]
        columns = [c for c in d.columns if c not in ("p_fall", "block")]
        mean = d.groupby(columns, as_index=False, dropna=False).p_fall.mean()
        mean.assign(fold=k).to_csv(teacher_dir() / f"fold{k}.csv", index=False)


# ======================================================================================
# 4. Student: the VLM of vlm_cv.py with another loss
# ======================================================================================
def distill_loss(z, y, p_teacher):
    """(1 - w) cross-entropy + w T^2 KL(teacher || student), both softened with temperature T."""
    import torch
    import torch.nn.functional as F

    w, t = DISTILL["weight"], DISTILL["temperature"]
    p = torch.as_tensor(p_teacher, dtype=torch.float32, device=z.device).clamp(1e-4, 1 - 1e-4)
    soft = torch.sigmoid(torch.logit(p) / t)
    target = torch.stack([1 - soft, soft]).unsqueeze(0)
    kl = F.kl_div(F.log_softmax(z.float() / t, 1), target, reduction="batchmean")
    return (1 - w) * F.cross_entropy(z, y) + w * t * t * kl


def extra_of(soft):
    key = {"distill": DISTILL, "teacher": TEACHER}
    # The labels themselves are part of the key, so a checkpoint never continues with other ones.
    key["soft_hash"] = vlm_data.plan_hash([[int(i), round(float(p), 6)] for i, p in soft.items()])
    return {"suffix": "_kd", "key": key, "loss_of": lambda z, y, i: distill_loss(z, y, soft[i])}


def arm_auc(arm, size, seed):
    """Mean fold AUC of the same arm without a teacher (stage 1)."""
    import pandas as pd

    folder = vlm_cv.cv_dir() / vlm_cv.run_name(arm, size, seed)
    if not all((folder / f"fold{k}.json").is_file() for k in range(vlm_cv.FOLDS)):
        raise SystemExit(f"{folder.name} is not finished: it is the run to compare with")
    d = pd.concat([pd.read_csv(folder / f"fold{k}.csv") for k in range(vlm_cv.FOLDS)])
    return vlm_cv.summarise(d.reset_index(drop=True))["auc_mean"]


def check_teacher(samples, folds, args):
    """A teacher that ranks worse than the student has nothing to teach.

    Both are compared on the held-out takes. The soft labels are for training takes, so their AUC
    is only printed.
    """
    student = arm_auc(args.arm, args.size, args.seed)
    quality, soft = held_out_quality(folds), teacher_quality(samples, folds)
    teacher = sum(quality) / len(quality)
    print(f"held-out AUC: teacher {teacher:.3f}, {args.arm} without a teacher {student:.3f}")
    print(f"soft label AUC {sum(soft) / len(soft):.3f} (training takes, not compared)")
    if teacher < student:
        raise SystemExit("TEACHER TOO WEAK: stop here and report")


def run_students(args, images, samples, folds):
    check_teacher(samples, folds, args)
    for k in range(vlm_cv.FOLDS):
        extra = extra_of(soft_labels(samples, folds, k))
        vlm_cv.run_fold(args, images, samples, folds, args.arm, k, extra)
    print("STUDENTS DONE. Next: python vlm_cv.py --report")


# ======================================================================================
# 5. Quick check, status, command line
# ======================================================================================
def run_smoke(args, images, samples, folds):
    """A few real steps of the teacher and of the student with made-up soft labels."""
    import torch

    device = vlm_cv.pick_device(smoke=True)
    parts = teacher_parts(samples, folds, 0, 0)
    model = build_teacher().to(device)
    train_teacher(model, images, samples, parts, 42, device, steps=2)  # warm up
    t0 = time.time()
    train_teacher(model, images, samples, parts, 42, device, steps=10)
    per_window = (time.time() - t0) / (10 * TEACHER["batch_size"])
    t0 = time.time()
    p = teacher_scores(model, images, parts["val"][:16], device)
    if not all(math.isfinite(v) for v in p):
        raise SystemExit("teacher: the scores are not finite")
    scoring = (time.time() - t0) / 16 * sum(len(v) for n, v in parts.items() if n != "train")
    epoch = len(vlm_data.EpochPlanner(samples, parts))
    minutes = (TEACHER["epochs"] * epoch * per_window + scoring) * len(jobs()) / 60
    peak = f"{torch.cuda.max_memory_allocated() / 2**30:.2f} GB" if device == "cuda" else "none"
    print(f"TEACHER SMOKE OK: peak VRAM {peak}, about {minutes:.0f} min for {len(jobs())}")
    del model
    if device == "cuda":
        torch.cuda.empty_cache()
    train = vlm_cv.fold_parts(samples, folds, 0)["train"]
    made_up = {i: 0.9 if samples.label[i] == "fall" else 0.1 for i in train}
    vlm_cv.run_fold(args, images, samples, folds, args.arm, 0, extra_of(made_up))
    print("DISTILL SMOKE OK")


def show_status(args):
    finished = sum(job_file(*job).is_file() for job in jobs())
    print(f"teachers finished: {finished} of {len(jobs())}")
    for arm in [args.arm] if args.arm else ["A0", "A1", "A2"]:
        name = vlm_cv.run_name(arm, args.size, args.seed)
        for run in (name, name + "_kd"):
            folder = vlm_cv.cv_dir() / run
            done = [k for k in range(vlm_cv.FOLDS) if (folder / f"fold{k}.json").is_file()]
            open_ = [k for k in range(vlm_cv.FOLDS) if (folder / f"fold{k}.pt").is_file()]
            print(f"{run}: finished folds {done}, checkpoints {open_}")


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    todo = ap.add_mutually_exclusive_group(required=True)
    todo.add_argument("--smoke", action="store_true", help="quick check, saves nothing")
    todo.add_argument("--teachers", action="store_true")
    todo.add_argument("--students", action="store_true")
    todo.add_argument("--status", action="store_true")
    ap.add_argument("--arm", choices=["A0", "A1", "A2"], help="the arm chosen after stage 1")
    args = ap.parse_args(argv)
    if (args.smoke or args.students) and not args.arm:
        ap.error("--arm is needed")
    args.size, args.seed, args.model = 112, 42, "Qwen/Qwen3.5-0.8B"  # as in stage 1
    return args


def main(argv=None):
    args = parse_args(argv)
    if args.status:
        show_status(args)
        return
    signal.signal(signal.SIGINT, vlm_cv.ask_to_stop)
    os.environ.setdefault("TORCH_HOME", str(Path(tn.WORK_DIR) / "torch"))  # as train_nitro.py
    images, samples, folds = vlm_cv.load_data()
    if args.smoke:
        try:
            run_smoke(args, images, samples, folds)
        finally:
            shutil.rmtree(vlm_cv.cv_dir() / "smoke", ignore_errors=True)
    elif args.teachers:
        run_teachers(images, samples, folds)
    else:
        run_students(args, images, samples, folds)


if __name__ == "__main__":
    try:
        main()
    except (vlm_cv.Stopped, KeyboardInterrupt):
        raise SystemExit("STOPPED. Run the same command again to continue.") from None
