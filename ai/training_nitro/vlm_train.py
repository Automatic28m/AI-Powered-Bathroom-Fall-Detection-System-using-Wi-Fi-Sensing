"""Fine-tune a small vision-language model (LoRA) on the DAPD windows of RUN-008.

Same takes, split, windows and per-epoch samples as R(2+1)D (see vlm_data.py). The model answers
with one word, fall or normal; p_fall is the two-way softmax of the first answer token, so the
alarm threshold, loss and metrics are the same kind of number as for R(2+1)D.

Stages (--mode):
  zeroshot  no training; --shots K puts K fall + K normal training examples in the prompt (few-shot)
  tune      train one preset (V0, V1, V2) with seed 42; only validation windows are predicted
  final     train the chosen preset for each seed, then predict validation, test, control and
            free-move windows ONCE; needs a passing `vlm_data.py --preflight --baseline-run-dir ...`

Nothing here touches the test set before --mode final. See README_VLM.md.
Needs: pip install -r requirements_vlm.txt (transformers, peft, accelerate, pillow).
"""

from __future__ import annotations

import argparse
import json
import platform
import random
import sys
import time
from pathlib import Path

import train_nitro as tn
import vlm_data
import vlm_metrics

DEFAULT_MODEL = "Qwen/Qwen3.5-0.8B"
PROMPT = (
    "The 8 images are consecutive DAPD frames of Wi-Fi CSI in a bathroom.\n"
    "Does this show a person falling? Answer with one word: fall or normal."
)
MOSAIC_PROMPT = (
    "This image holds 8 consecutive DAPD frames of Wi-Fi CSI in a bathroom (2 rows x 4 columns, "
    "time runs left to right, then top to bottom).\n"
    "Does this show a person falling? Answer with one word: fall or normal."
)
# Hyper-parameter budget of section 4 of the plan: three presets, chosen on validation only.
PRESETS = {
    "V0": {"rank": 16, "alpha": 32, "lr": 1e-4},
    "V1": {"rank": 8, "alpha": 16, "lr": 1e-4},
    "V2": {"rank": 16, "alpha": 32, "lr": 5e-5},
}
# Everything else is fixed and listed in table 2 of the plan.
FIXED = {
    "dropout": 0.05,
    "weight_decay": 1e-4,
    "warmup_steps": 20,
    "accum_steps": 8,  # micro-batch 1 x 8 = effective batch 8, same as R(2+1)D
    "max_epochs": 10,
    "patience": 3,
    "vram_cap_gb": 3.6,
    "lora_targets": r".*language_model.*\.(q_proj|k_proj|v_proj|o_proj|gate_proj|up_proj|down_proj)",
}


# ======================================================================================
# 1. Model and one-word scoring
# ======================================================================================
def speed_up_patch_embed(model):
    """Run the image patch layer as a matrix product instead of conv3d.

    Its kernel size equals its stride and each input is exactly one patch, so both compute the same
    sum. conv3d took about 4 s per window with torch 2.9.0 (cu128) on the RTX 3050; the product takes ms.
    """
    import torch.nn.functional as F

    for module in model.modules():
        if type(module).__name__.endswith("VisionPatchEmbed"):
            conv = module.proj
            if tuple(conv.kernel_size) != tuple(conv.stride) or any(conv.padding) or conv.groups != 1:
                raise SystemExit("the patch layer is not a plain patch projection; keep conv3d")

            def forward(x, conv=conv):
                x = x.reshape(-1, conv.weight[0].numel()).to(conv.weight.dtype)
                return F.linear(x, conv.weight.flatten(1), conv.bias)

            module.forward = forward


class Scorer:
    """Wraps processor + model. score() returns the two logits (normal, fall) of the first answer token."""

    def __init__(self, model_id, images_mode, shots=(), device="cuda"):
        import torch
        from transformers import AutoModelForImageTextToText, AutoProcessor

        self.torch, self.device, self.mode = torch, device, images_mode
        self.processor = AutoProcessor.from_pretrained(model_id)
        self.model = AutoModelForImageTextToText.from_pretrained(model_id, torch_dtype=torch.bfloat16)
        self.model.to(device)
        speed_up_patch_embed(self.model)
        tok = self.processor.tokenizer
        ids = [tok.encode(w, add_special_tokens=False)[0] for w in ("normal", "fall")]
        if ids[0] == ids[1]:
            raise SystemExit("the words 'normal' and 'fall' start with the same token; change the answer words")
        self.answer_ids = ids
        self.shots = list(shots)  # [(rgb frames, "fall" | "normal")]

    def _pictures(self, rgb):
        from PIL import Image

        if self.mode == "mosaic":
            return [Image.fromarray(vlm_data.mosaic(rgb))]
        return [Image.fromarray(f) for f in rgb]

    def _inputs(self, rgb):
        question = MOSAIC_PROMPT if self.mode == "mosaic" else PROMPT
        content, pictures = [], []
        for shot_rgb, word in self.shots:
            pics = self._pictures(shot_rgb)
            pictures += pics
            content += [{"type": "image"} for _ in pics]
            content.append({"type": "text", "text": f"{question}\nAnswer: {word}\n\n"})
        pics = self._pictures(rgb)
        pictures += pics
        content += [{"type": "image"} for _ in pics]
        content.append({"type": "text", "text": question})
        messages = [{"role": "user", "content": content}]
        try:
            text = self.processor.apply_chat_template(
                messages, add_generation_prompt=True, tokenize=False, enable_thinking=False
            )
        except TypeError:
            text = self.processor.apply_chat_template(messages, add_generation_prompt=True, tokenize=False)
        batch = self.processor(text=[text], images=pictures, return_tensors="pt")
        return {k: v.to(self.device) for k, v in batch.items()}

    def logits(self, rgb):
        out = self.model(**self._inputs(rgb)).logits[0, -1]
        return out[self.answer_ids].float()  # (normal, fall)

    def add_lora(self, rank, alpha):
        import torch
        from peft import LoraConfig, get_peft_model

        config = LoraConfig(
            r=rank,
            lora_alpha=alpha,
            lora_dropout=FIXED["dropout"],
            target_modules=FIXED["lora_targets"],
            task_type="CAUSAL_LM",
        )
        self.model.gradient_checkpointing_enable()
        self.model.enable_input_require_grads()
        self.model = get_peft_model(self.model, config)
        trainable = [(n, p) for n, p in self.model.named_parameters() if p.requires_grad]
        if not trainable:
            raise SystemExit("LoRA matched no layer: fix FIXED['lora_targets'] for this model")
        bad = [n for n, _ in trainable if "visual" in n or "vision" in n]
        if bad:
            raise SystemExit(f"LoRA touched the vision encoder: {bad[:3]}")
        for _, p in trainable:
            p.data = p.data.float()  # adapters train in fp32, the base model stays bf16
        self.trainable = trainable
        n = sum(p.numel() for _, p in trainable)
        print(f"LoRA r={rank} alpha={alpha}: {n / 1e6:.2f} M trainable parameters")
        return n

    def adapter_state(self):
        return {n: p.detach().cpu().clone() for n, p in self.trainable}

    def load_adapter_state(self, state):
        with self.torch.no_grad():
            for n, p in self.trainable:
                p.copy_(state[n].to(p.device))


# ======================================================================================
# 2. Prediction and training
# ======================================================================================
def rgb_of(images, i, step=0, flip=False):
    density = images[i]
    if step or flip:
        density = vlm_data.apply_augmentation(density, step, flip)
    return vlm_data.density_to_rgb(density)


def predict(scorer, images, samples, indices, label=""):
    import numpy as np
    import torch
    import torch.nn.functional as F

    scorer.model.eval()
    probs, losses = [], []
    truth = (samples.label == "fall").to_numpy()
    with torch.no_grad(), torch.autocast("cuda", dtype=torch.bfloat16):
        for n, i in enumerate(indices, 1):
            z = scorer.logits(rgb_of(images, i)).cpu().unsqueeze(0)
            probs.append(float(z.softmax(1)[0, 1]))
            losses.append(float(F.cross_entropy(z, torch.tensor([int(truth[i])]))))
            if label and n % 50 == 0:
                print(f"  {label}: {n}/{len(indices)}")
    return np.array(probs), float(np.mean(losses))


def train(scorer, images, samples, parts, preset, seed, run_dir):
    import torch
    import torch.nn.functional as F

    scorer.add_lora(preset["rank"], preset["alpha"])
    params = [p for _, p in scorer.trainable]
    optimizer = torch.optim.AdamW(params, lr=preset["lr"], weight_decay=FIXED["weight_decay"])
    warm = FIXED["warmup_steps"]
    scheduler = torch.optim.lr_scheduler.LambdaLR(optimizer, lambda s: min(1.0, (s + 1) / warm))
    truth = (samples.label == "fall").to_numpy()
    planner = vlm_data.EpochPlanner(samples, parts)
    random.seed(seed)  # the sampler draws from the global generator, as in train_nitro.py
    torch.manual_seed(seed)
    history, best, best_state, stale, step = [], float("inf"), None, 0, 0
    plan_hashes = []
    for epoch in range(1, FIXED["max_epochs"] + 1):
        t0 = time.time()
        plan = planner.plan()
        plan_hashes.append(vlm_data.plan_hash(plan))
        scorer.model.train()
        running = correct = seen = 0
        optimizer.zero_grad()
        for n, (i, aug_step, flip, _) in enumerate(plan, 1):
            y = torch.tensor([int(truth[i])], device=scorer.device)
            with torch.autocast("cuda", dtype=torch.bfloat16):
                z = scorer.logits(rgb_of(images, i, aug_step, flip)).unsqueeze(0)
            loss = F.cross_entropy(z, y)
            (loss / FIXED["accum_steps"]).backward()
            running += loss.item()
            correct += int(z.argmax(1).item() == y.item())
            seen += 1
            if n % FIXED["accum_steps"] == 0 or n == len(plan):
                torch.nn.utils.clip_grad_norm_(params, 1.0)
                optimizer.step()
                scheduler.step()
                optimizer.zero_grad()
                step += 1
            if n % 200 == 0:
                print(f"  epoch {epoch}: {n}/{len(plan)} windows, loss {running / seen:.3f}")
        probs, val_loss = predict(scorer, images, samples, parts["val"])
        val_acc = float(((probs >= 0.5) == truth[parts["val"]]).mean())
        history.append(
            {"epoch": epoch, "train_loss": running / seen, "train_acc": correct / seen,
             "val_loss": val_loss, "val_acc": val_acc}
        )
        print(f"epoch {epoch:3d}  train {running / seen:.3f}/{correct / seen:.2f}  "
              f"val {val_loss:.3f}/{val_acc:.2f}  {time.time() - t0:.0f}s")
        if val_loss < best:
            best, stale, best_state = val_loss, 0, scorer.adapter_state()
            torch.save(best_state, run_dir / "best_adapter.pt")
        else:
            stale += 1
        if stale >= FIXED["patience"]:
            break
    scorer.load_adapter_state(best_state)
    return history, best, plan_hashes


# ======================================================================================
# 3. Guards: the test set is opened once per seed, and only after the pre-flight check
# ======================================================================================
def guard_final(run_key):
    report = Path(tn.WORK_DIR) / "vlm_preflight.json"
    if not report.is_file() or not json.loads(report.read_text()).get("ready_for_final"):
        raise SystemExit(
            "final run refused: run `python vlm_data.py --preflight --baseline-run-dir <RUN-008 seed folder>` "
            "first and fix every FAIL"
        )
    ledger = Path(tn.WORK_DIR) / "vlm_test_ledger.json"
    used = json.loads(ledger.read_text()) if ledger.is_file() else {}
    if run_key in used:
        raise SystemExit(f"{run_key} already looked at the test set on {used[run_key]}; it is used once per seed")
    return ledger, used


def pick_shots(images, samples, parts, k, seed=0):
    """k fall + k normal training windows at 2.0 s (the window used for evaluation), fixed by seed."""
    rng = random.Random(seed)
    train = [i for i in parts["train"] if samples.start_s[i] == tn.EVAL_START_S]
    chosen = []
    for label in ("fall", "normal"):
        pool = [i for i in train if (samples.label[i] == "fall") == (label == "fall")]
        chosen += [(rgb_of(images, i), label) for i in rng.sample(pool, k)]
    rng.shuffle(chosen)
    return chosen


# ======================================================================================
# 4. Run
# ======================================================================================
def run_one(args, images, samples, parts, seed):
    import numpy as np
    import pandas as pd
    import torch

    run_id = args.run_id + (f"-s{seed}" if args.mode == "final" else "")
    run_dir = Path(tn.WORK_DIR) / "vlm_runs" / run_id
    run_dir.mkdir(parents=True, exist_ok=True)
    preset = PRESETS[args.preset]
    ledger = used = None
    if args.mode == "final":
        ledger, used = guard_final(run_id)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    if device == "cuda":
        total = torch.cuda.get_device_properties(0).total_memory / 2**30
        torch.cuda.set_per_process_memory_fraction(min(1.0, FIXED["vram_cap_gb"] / total))
        torch.cuda.reset_peak_memory_stats()
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    shots = pick_shots(images, samples, parts, args.shots) if args.shots else []
    scorer = Scorer(args.model, args.images, shots, device)
    started = time.time()
    history, best, plan_hashes, n_trainable = [], None, [], 0
    if args.mode != "zeroshot":
        history, best, plan_hashes = train(scorer, images, samples, parts, preset, seed, run_dir)
        n_trainable = sum(p.numel() for _, p in scorer.trainable)
        pd.DataFrame(history).to_csv(run_dir / "history.csv", index=False)
    names = ["val", "val_long_normal"]
    if args.mode == "final":
        names += ["test", "control", "monitor", "long_normal"]
    frames = []
    for name in names:
        if parts[name]:
            print("predicting", name, len(parts[name]))
            probs, _ = predict(scorer, images, samples, parts[name], name)
            frames.append(samples.loc[parts[name]].assign(part=name, p_fall=probs))
    preds = pd.concat(frames)
    preds.to_csv(run_dir / "predictions.csv", index=False)
    if args.mode == "final":
        ledger.write_text(json.dumps({**used, run_id: time.strftime("%Y-%m-%d %H:%M")}, indent=2))

    window = parts["test" if args.mode == "final" else "val"][0]
    times = []
    scorer.model.eval()
    with torch.no_grad(), torch.autocast("cuda", dtype=torch.bfloat16):
        for _ in range(33):
            t0 = time.perf_counter()
            scorer.logits(rgb_of(images, window)).softmax(0).cpu()
            times.append((time.perf_counter() - t0) * 1000)
    metrics = vlm_metrics.metrics_from_predictions(preds)
    info = {
        "run_id": run_id, "mode": args.mode, "seed": seed, "model": args.model,
        "preset": args.preset if args.mode != "zeroshot" else None,
        "lora": preset if args.mode != "zeroshot" else None,
        "fixed": FIXED, "images": args.images, "shots": args.shots,
        "trainable_parameters": n_trainable,
        "epochs_run": len(history),
        "best_val_loss": best,
        "plan_hash_epoch1": plan_hashes[0] if plan_hashes else None,
        "split_hash": vlm_data.split_hash(samples),
        "train_minutes": round((time.time() - started) / 60, 1),
        "peak_vram_gb": round(torch.cuda.max_memory_allocated() / 2**30, 2) if device == "cuda" else None,
        "latency_ms_median": float(np.median(times[3:])),
        "latency_ms_p95": float(np.percentile(times[3:], 95)),
        "gpu": torch.cuda.get_device_name(0) if device == "cuda" else None,
        "torch": torch.__version__, "python": platform.python_version(), "os": platform.platform(),
        "metrics": metrics,
    }
    (run_dir / "run.json").write_text(json.dumps(info, indent=2, default=float))
    print(json.dumps(metrics, indent=2, default=float))
    print("saved to", run_dir)
    del scorer
    if device == "cuda":
        torch.cuda.empty_cache()
    return info


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--mode", choices=["zeroshot", "tune", "final"], required=True)
    ap.add_argument("--preset", choices=sorted(PRESETS), default="V0")
    ap.add_argument("--seeds", type=int, nargs="+", default=[42])
    ap.add_argument("--shots", type=int, default=0, help="few-shot: K fall + K normal examples (zeroshot mode)")
    ap.add_argument("--images", choices=["mosaic", "frames"], default="mosaic")
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--run-id", required=True, help="e.g. RUN-009; final adds -s<seed>")
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--rebuild", action="store_true")
    ap.add_argument("--variant", default="D")
    args = ap.parse_args(argv)
    if args.mode == "tune" and args.seeds != [42]:
        ap.error("tuning uses seed 42 only (section 4 of the plan)")
    if args.shots and args.mode != "zeroshot":
        ap.error("--shots is for --mode zeroshot")
    return args


def main(argv=None):
    args = parse_args(argv)
    tn.check_paths()
    sys.path.insert(0, str(Path(tn.REPO_DIR) / "ai"))
    sys.dont_write_bytecode = True
    images, samples = tn.load_or_build(args)
    parts = vlm_data.select_parts(samples, args.variant)
    print({k: len(v) for k, v in parts.items()})
    for seed in args.seeds:
        run_one(args, images, samples, parts, seed)


if __name__ == "__main__":
    main()
