"""Folds, window selection, LoRA targets and metrics of vlm_cv.py, on made-up data (no GPU)."""

import json
import random
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training_nitro"))
import train_nitro as tn
import vlm_cv


def fake_samples():
    rows = []
    for split, trials in (("train", range(1, 13)), ("val", range(13, 16)), ("test", range(16, 19))):
        for person in ("p01", "p02"):
            for activity in ("fall", "walk"):
                fall = activity == "fall"
                starts = [1.5, 2.0, 2.5] if fall else sorted({1.5, 2.5, *tn.NORMAL_STARTS_S})
                for trial in trials:
                    for s in [0.0, *starts]:
                        rows.append(
                            {
                                "take_id": f"v1/{person}_{activity}_{trial}",
                                "volunteer": person,
                                "gen": "v1",
                                "activity": activity,
                                "label": "fall" if fall else "normal",
                                "split": split,
                                "start_s": s,
                            }
                        )
    rows.append({**rows[-1], "take_id": "v1/p01_free_1", "split": "monitor"})
    d = pd.DataFrame(rows)
    d["is_control"] = (d.start_s == tn.CONTROL_START_S) & (d.split != "monitor")
    d["is_eval"] = (d.start_s == tn.EVAL_START_S) & (d.split != "monitor")
    return d.sample(frac=1, random_state=0).reset_index(drop=True)  # splits are mixed in the cache


def train_val():
    samples = fake_samples()
    images = np.arange(len(samples))  # each "image" is its original row number
    return vlm_cv.keep_train_val(images, samples)


def test_no_test_or_free_move_take_is_used():
    samples = fake_samples()
    images, kept = train_val()
    folds = vlm_cv.assign_folds(kept)
    for k in range(vlm_cv.FOLDS):
        for indices in vlm_cv.fold_parts(kept, folds, k).values():
            original = samples.loc[images[indices]]
            assert set(original.split) <= {"train", "val"}
            assert original.take_id.tolist() == kept.take_id[indices].tolist()


def test_only_falls_are_augmented():
    _, kept = train_val()
    parts = vlm_cv.fold_parts(kept, vlm_cv.assign_folds(kept), 0)
    random.seed(0)
    plan = vlm_cv.vlm_data.EpochPlanner(kept, parts).plan()
    copies = [i for i, _, _, augmented in plan if augmented]
    assert set(kept.label[copies]) == {"fall"}
    assert len(copies) == int((kept.label[parts["train"]] == "fall").sum())


def test_folds_are_balanced_blocks():
    _, kept = train_val()
    folds = vlm_cv.assign_folds(kept)
    for person in ("p01", "p02"):
        for activity in ("fall", "walk"):
            blocks = [folds[f"v1/{person}_{activity}_{t}"] for t in range(1, 16)]
            assert blocks == [0] * 5 + [1] * 5 + [2] * 5


def test_held_out_takes_never_train():
    _, kept = train_val()
    folds = vlm_cv.assign_folds(kept)
    scored = []
    for k in range(vlm_cv.FOLDS):
        parts = vlm_cv.fold_parts(kept, folds, k)
        train = set(kept.take_id[parts["train"]])
        held = set(kept.take_id[parts["val"]])
        assert not train & held
        assert len(train | held) == kept.take_id.nunique()
        assert set(kept.take_id[parts["control"]]) == held
        assert set(kept.take_id[parts["long_normal"]]) <= held
        assert (kept.start_s[parts["val"]] == tn.EVAL_START_S).all()
        scored += parts["val"]
    assert len(scored) == len(set(scored)) == kept.take_id.nunique()


def qwen_layers():
    """Layer names of Qwen3.5-0.8B: full attention in every fourth layer, linear attention else."""
    names = []
    for n in range(24):
        base = f"model.language_model.layers.{n}."
        if n % 4 == 3:
            names += [f"{base}self_attn.{p}_proj" for p in "qkvo"]
        else:
            names += [
                f"{base}linear_attn.{p}"
                for p in ("in_proj_qkv", "in_proj_z", "in_proj_a", "in_proj_b", "out_proj")
            ]
        names += [f"{base}mlp.{p}_proj" for p in ("gate", "up", "down")]
    for n in range(12):
        base = f"model.visual.blocks.{n}."
        names += [base + p for p in ("attn.qkv", "attn.proj", "mlp.linear_fc1", "mlp.linear_fc2")]
    return names + [
        "model.visual.merger.linear_fc1",
        "model.visual.merger.linear_fc2",
        "model.visual.patch_embed.proj",
        "lm_head",
    ]


@pytest.mark.parametrize(
    ("arm", "language", "linear_attn", "vision"),
    [("A0", 96, 0, 0), ("A1", 0, 0, 50), ("A2", 96, 0, 50), ("A3", 96, 54, 50)],
)
def test_lora_targets(arm, language, linear_attn, vision):
    pattern = "|".join(f"(?:{p})" for p in vlm_cv.ARMS[arm])
    hit = [vlm_cv.group_of(n) for n in qwen_layers() if re.fullmatch(pattern, n)]
    assert hit.count("language") == language
    assert hit.count("linear_attn") == linear_attn
    assert hit.count("vision") == vision


def test_a0_trains_the_layers_of_run_012():
    import vlm_train

    assert vlm_cv.ARMS["A0"] == (vlm_train.FIXED["lora_targets"],)


def test_learning_rate_warms_up_and_decays():
    values = [vlm_cv.lr_factor(s, 200) for s in range(201)]
    assert values[0] == pytest.approx(0.05)
    assert max(values) == pytest.approx(1.0)
    assert values[-1] == pytest.approx(0.0, abs=1e-9)


def scores(quality, seed=0):
    rng = np.random.default_rng(seed)
    rows = []
    for k in range(3):
        for n in range(60):
            fall = n < 20
            p = float(np.clip(0.5 + quality * (0.4 if fall else -0.4) + rng.normal(0, 0.1), 0, 1))
            base = {"take_id": f"{k}-{n}", "fold": k, "label": "fall" if fall else "normal"}
            rows.append({**base, "part": "val", "start_s": 2.0, "p_fall": p})
            rows.append({**base, "part": "control", "start_s": 0.0, "p_fall": 0.0})
            if not fall:
                for s, q in enumerate((0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0), 1):
                    rows.append({**base, "part": "long_normal", "start_s": float(s), "p_fall": q})
    return pd.DataFrame(rows)


def test_summary_of_a_perfect_run():
    m = vlm_cv.summarise(scores(1.0))
    assert m["auc_mean"] == pytest.approx(1.0)
    r = m["best_acc"]
    assert (r["accuracy"], r["recall"], r["fpr"]) == (1.0, 1.0, 0.0)
    assert r["control"] == pytest.approx(0.5)
    assert r["alarm_share"] == pytest.approx(3 / 7)
    assert r["alarms_per_normal_clip"] == pytest.approx(2.0)  # two runs of alarms in each clip
    assert all(vlm_cv.decide(m).values())


def test_threshold_of_a_fold_ignores_that_fold():
    d = scores(1.0)
    before = vlm_cv.cross_fitted(d, vlm_cv.best_accuracy_threshold)[1]
    val = (d.fold == 0) & (d.part == "val")
    d.loc[val, "p_fall"] = np.where(d.label[val] == "fall", 0.97, 0.75)
    after = vlm_cv.cross_fitted(d, vlm_cv.best_accuracy_threshold)[1]
    assert before[0] == after[0]
    assert before[1] != after[1]


def test_bootstrap_sees_a_real_difference_only():
    d, low, high = vlm_cv.bootstrap_difference(scores(0.1), scores(1.0, seed=1), repeats=200)
    assert low > 0 and low <= d <= high
    assert vlm_cv.bootstrap_difference(scores(0.1), scores(0.1), repeats=50) == (0.0, 0.0, 0.0)


def test_ridge_separates_simple_classes():
    rng = np.random.default_rng(0)
    y = np.arange(80) % 4 == 0
    x = rng.normal(size=(80, 30)) + y[:, None] * 2.0
    p = vlm_cv.ridge_scores(x[:60], y[:60], x[60:])
    assert p.min() >= 0 and p.max() <= 1
    assert p[y[60:]].min() > p[~y[60:]].max()


def test_report_needs_every_fold(tmp_path, capsys):
    d = scores(1.0)
    for name, folds in (("LINEAR", 3), ("A1_112px_s42", 2)):
        (tmp_path / name).mkdir()
        for k in range(folds):
            d[d.fold == k].to_csv(tmp_path / name / f"fold{k}.csv", index=False)
    vlm_cv.write_report(tmp_path)
    assert "A1_112px_s42: not all 3 folds" in capsys.readouterr().out
    assert "A1_112px" not in (tmp_path / "report.md").read_text(encoding="utf-8")
    assert (tmp_path / "vlm_cv_results.zip").is_file()


def test_same_plan_for_every_arm():
    _, kept = train_val()
    parts = vlm_cv.fold_parts(kept, vlm_cv.assign_folds(kept), 0)
    plans = []
    for _ in range(2):
        random.seed(42)
        plans.append(vlm_cv.vlm_data.EpochPlanner(kept, parts).plan())
    assert plans[0] == plans[1]


def test_report_compares_finished_runs(tmp_path):
    for name, quality in (("A0_112px_s42", 0.1), ("A1_112px_s42", 1.0)):
        (tmp_path / name).mkdir()
        d = scores(quality)
        for k in range(3):
            d[d.fold == k].to_csv(tmp_path / name / f"fold{k}.csv", index=False)
            info = {"minutes": 60.0, "peak_vram_gb": 2.0, "ms_per_window": 200.0}
            (tmp_path / name / f"fold{k}.json").write_text(json.dumps(info))
    vlm_cv.write_report(tmp_path)
    text = (tmp_path / "report.md").read_text(encoding="utf-8")
    assert "- A1_112px_s42: PASS" in text
    assert "- A0_112px_s42: not passed" in text
    saved = json.loads((tmp_path / "report.json").read_text())
    assert saved["auc_differences"]["A0_112px_s42 -> A1_112px_s42"][1] > 0
