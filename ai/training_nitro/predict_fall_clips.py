"""Step 1 of the false-alarm experiment: score the validation clips over their whole length.

    python predict_fall_clips.py            (seeds 42 43 44 of RUN-008.0)

Nothing is trained. The best.pt of each seed scores a 3 s window every second of every
validation take, fall and normal. Results go to WORK_DIR/step1; the training cache, the run
folders and predictions.csv are only read. The test set is not touched.
See STEP1_EVENT_RECALL.md.
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import train_nitro as tn

RUN_NAME = "r2plus1d_time_block_seed{seed}_D_E0"  # RUN-008.0
# window starts that count as detecting the fall; the cue is at 3 s, windows are 3 s long
EVENT_STARTS_S = (1.0, 4.0)
TOLERANCE = 0.01  # largest accepted difference from the scores of the training run


def validation_takes(actions):
    """The validation takes of the same split as training."""
    split = tn.assign_split(actions)
    wanted = set(split[split.split == "val"].take_id)
    return [t for t in actions if t["take_id"] in wanted]


def recall_summary(scores, threshold):
    """Fall recall of one seed, per clip (event) and for the single window used so far."""
    falls = scores[scores.label == "fall"]
    total = falls.take_id.nunique()
    alarms = falls[falls.p_fall >= threshold]
    event = alarms[alarms.start_s.between(*EVENT_STARTS_S)].take_id.nunique()
    single = alarms[alarms.start_s == tn.EVAL_START_S].take_id.nunique()
    return {
        "falls": total,
        "event_detected": event,
        "event_recall": event / total,
        "single_window_detected": single,
        "single_window_recall": single / total,
    }


def check_against(old, new):
    """Compares with predictions.csv of the training run on the validation windows it holds."""
    old = old[old.part.isin(["val", "val_long_normal"])]
    old = old.drop_duplicates(["take_id", "start_s"])
    both = old.merge(new, on=["take_id", "start_s"], how="left", suffixes=("_old", ""))
    difference = (both.p_fall - both.p_fall_old).abs()
    missing = int(difference.isna().sum())
    largest = float(difference.max()) if missing < len(both) else None
    return {
        "compared": len(both) - missing,
        "missing": missing,
        "max_difference": largest,
        "ok": len(both) > 0 and missing == 0 and largest <= TOLERANCE,
    }


def video_maker():
    """DAPD image -> model input, as to_video in train_nitro.run_training."""
    import matplotlib
    import torch
    import torch.nn.functional as F

    size = (tn.CFG["image_size"],) * 2
    lut = torch.tensor(
        matplotlib.colormaps["jet"](np.linspace(0, 1, 256))[:, :3], dtype=torch.float32
    )
    mean = torch.tensor([0.43216, 0.394666, 0.37645]).view(3, 1, 1, 1)
    std = torch.tensor([0.22803, 0.22145, 0.216989]).view(3, 1, 1, 1)

    def to_video(density):
        index = (
            (torch.from_numpy(density.astype(np.float32)) / tn.COLOR_MAX)
            .clamp(0, 1)
            .mul(255)
            .long()
        )
        rgb = F.interpolate(
            lut[index].permute(0, 3, 1, 2), size=size, mode="bilinear", align_corners=False
        )
        return (rgb.permute(1, 0, 2, 3) - mean) / std

    return to_video


def build_validation_windows():
    """Images and rows of every window (hop 1 s) of every validation take."""
    actions, _ = tn.collect_takes()
    takes = validation_takes(actions)
    print(f"{len(takes)} validation takes; building DAPD images")
    # passed as "monitor" takes, train_nitro cuts them over their whole length
    images, samples, skipped = tn.build_windows(pd.DataFrame(), takes, False, "D")
    for take_id, why in skipped:
        print("  skipped", take_id, why)
    return images, samples.drop(columns=["split", "is_control", "is_eval"]), skipped


def predict(model_file, images, device):
    import torch
    from torch import nn
    from torchvision.models.video import r2plus1d_18

    model = r2plus1d_18()
    model.fc = nn.Linear(model.fc.in_features, 2)
    model.load_state_dict(torch.load(model_file, map_location=device, weights_only=True))
    model.to(device).eval()
    to_video = video_maker()
    amp_on = tn.CFG["mixed_precision"] and device == "cuda"
    probs = []
    with torch.no_grad():
        for start in range(0, len(images), tn.CFG["batch_size"]):
            batch = images[start : start + tn.CFG["batch_size"]]
            x = torch.stack([to_video(d) for d in batch]).to(device)
            with torch.autocast(device_type="cuda", dtype=torch.float16, enabled=amp_on):
                logits = model(x)
            probs += logits.float().cpu().softmax(1)[:, 1].tolist()
    return np.array(probs)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--seeds", type=int, nargs="+", default=[42, 43, 44])
    args = ap.parse_args()

    tn.check_paths()
    runs = Path(tn.WORK_DIR) / "runs"
    folders = {seed: runs / RUN_NAME.format(seed=seed) for seed in args.seeds}
    absent = [
        str(f / name)
        for f in folders.values()
        for name in ("best.pt", "predictions.csv")
        if not (f / name).is_file()
    ]
    if absent:
        sys.exit("files of RUN-008.0 not found (check FW_WORK_DIR):\n  " + "\n  ".join(absent))

    sys.path.insert(0, str(Path(tn.REPO_DIR) / "ai"))
    sys.dont_write_bytecode = True
    import torch

    device = (
        "cuda"
        if torch.cuda.is_available()
        else "mps"
        if torch.backends.mps.is_available()
        else "cpu"
    )
    images, samples, skipped = build_validation_windows()
    print(f"{len(samples)} windows; device {device}")

    out = Path(tn.WORK_DIR) / "step1"
    out.mkdir(parents=True, exist_ok=True)
    frames, seeds = [], {}
    for seed, folder in folders.items():
        scores = samples.assign(seed=seed, p_fall=predict(folder / "best.pt", images, device))
        frames.append(scores)
        old = pd.read_csv(folder / "predictions.csv")
        # the threshold is chosen as in training: the window at 2.0 s of each validation take
        at_eval = scores[scores.start_s == tn.EVAL_START_S]
        threshold = tn.choose_threshold(
            (at_eval.label == "fall").to_numpy(), at_eval.p_fall.to_numpy()
        )
        seeds[seed] = {
            "threshold": threshold,
            **recall_summary(scores, threshold),
            "check": check_against(old, scores),
        }
        print(f"seed {seed}: {json.dumps(seeds[seed])}")

    pd.concat(frames).to_csv(out / "val_window_scores.csv", index=False)
    summary = {
        "run": "RUN-008.0",
        "device": device,
        "event_starts_s": EVENT_STARTS_S,
        "skipped_takes": skipped,
        "seeds": seeds,
    }
    (out / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("saved val_window_scores.csv and summary.json in", out)
    failed = [s for s, r in seeds.items() if not r["check"]["ok"]]
    if failed:
        sys.exit(
            f"CHECK FAILED for seeds {failed}: the scores do not repeat the training run. "
            "Send both files anyway and do not use the recall numbers yet."
        )
    print("check passed: the scores repeat the training run")


if __name__ == "__main__":
    main()
