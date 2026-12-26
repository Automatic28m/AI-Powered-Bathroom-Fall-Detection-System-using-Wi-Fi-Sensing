"""Report of vlm_cv.py: Job B against Job A and the older runs, on made-up scores. No torch."""

import json
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training_nitro"))
import test_vlm_cv as base
import vlm_cv

JOB_B, JOB_A = "A2_112px_s42_DS-005", "A2_112px_s42_DS-005_jobA"
RUN_013_2, RUN_013_5 = "A2_112px_s42", "A2_112px_s43"


def saved_run(root, name, versions, quality, control=0.0):
    """A finished run with 180 clips of each version; control = p_fall of new falls before the cue."""
    frames = []
    for seed, version in enumerate(versions):
        d = base.scores(quality, seed=seed)
        frames.append(d.assign(take_id=f"{version}/" + d.take_id))
    d = pd.concat(frames, ignore_index=True)
    before_cue = (d.part == "control") & (d.label == "fall") & d.take_id.str.startswith("v2x/")
    d.loc[before_cue, "p_fall"] = control
    (root / name).mkdir()
    info = {"minutes": 60.0, "peak_vram_gb": 2.0, "ms_per_window": 200.0}
    for k in range(3):
        d[d.fold == k].to_csv(root / name / f"fold{k}.csv", index=False)
        (root / name / f"fold{k}.json").write_text(json.dumps(info))


def report(root):
    vlm_cv.write_report(root)
    text = (root / "report.md").read_text(encoding="utf-8")
    return text, json.loads((root / "report.json").read_text())


def test_all_four_runs_together(tmp_path):
    saved_run(tmp_path, JOB_B, ["v1", "v2x"], 1.0)
    saved_run(tmp_path, JOB_A, ["v2x"], 0.05)
    saved_run(tmp_path, RUN_013_2, ["v1"], 0.05)
    saved_run(tmp_path, RUN_013_5, ["v1"], 1.0)
    text, saved = report(tmp_path)

    gain, older_2, older_5, control = saved["new_clips"][JOB_B]
    assert gain["value"] > vlm_cv.NEW_GAIN_MIN and gain["passed"] is True
    assert gain["interval"][0] <= gain["value"] <= gain["interval"][1]
    assert "RUN-013.2" in older_2["check"] and older_2["value"] > 0
    assert "RUN-013.5" in older_5["check"] and older_5["value"] == 0
    assert older_2["interval"] and older_5["interval"]
    assert older_2["passed"] is older_5["passed"] is None  # reported, no limit was set
    assert control["value"] == 0.5 and control["passed"] is True
    assert [r["clips"] for r in saved["new_clips"][JOB_B]] == [180] * 4
    assert text.count("| PASS |") == 2

    # Job A and the older runs have no clip in common
    assert saved["auc_differences"][f"{RUN_013_2} -> {JOB_A}"] is None
    assert f"| {RUN_013_2} -> {JOB_A} | not available" in text
    assert JOB_B in saved["conditions"] and JOB_A not in saved["conditions"]


def test_missing_runs_are_shown_as_not_available(tmp_path):
    saved_run(tmp_path, JOB_B, ["v1", "v2x"], 1.0)
    text, saved = report(tmp_path)
    assert [r["value"] is None for r in saved["new_clips"][JOB_B]] == [True, True, True, False]
    assert text.count("| not available |") == 3


def test_report_without_job_b(tmp_path):
    saved_run(tmp_path, RUN_013_2, ["v1"], 1.0)
    text, saved = report(tmp_path)
    assert all(r["value"] is None for r in saved["new_clips"][JOB_B])
    assert text.count("| not available |") == 4


def test_seed_43_has_its_own_rows(tmp_path):
    name = "A2_112px_s43_DS-005"
    saved_run(tmp_path, name, ["v1", "v2x"], 1.0)
    saved_run(tmp_path, RUN_013_5, ["v1"], 1.0)
    rows = report(tmp_path)[1]["new_clips"][name]
    assert [r["value"] is None for r in rows] == [True, True, False, False]


@pytest.mark.parametrize(("value", "passed"), [(0.051, False), (0.0511, True), (-0.2, False)])
def test_the_gain_must_be_above_the_margin(monkeypatch, value, passed):
    d = base.scores(1.0)
    monkeypatch.setattr(vlm_cv, "bootstrap_difference", lambda a, b: (value, value, value))
    assert vlm_cv.new_clip_checks({JOB_A: d, JOB_B: d})[JOB_B][0]["passed"] is passed


@pytest.mark.parametrize(("score", "passed"), [(0.60, True), (0.61, False)])
def test_control_limit(monkeypatch, score, passed):
    monkeypatch.setattr(vlm_cv, "control_score", lambda *_: score)
    assert vlm_cv.new_clip_checks({JOB_B: base.scores(1.0)})[JOB_B][3]["passed"] is passed


def test_control_looks_at_the_new_clips_only(tmp_path):
    saved_run(tmp_path, JOB_B, ["v1", "v2x"], 1.0, control=1.0)
    saved = report(tmp_path)[1]
    control = saved["new_clips"][JOB_B][3]
    assert control["value"] == 1.0 and control["passed"] is False
    assert saved["runs"][JOB_B]["recall95"]["control"] == pytest.approx(0.75)  # all clips


def test_no_difference_when_a_fold_has_no_shared_falls():
    a = base.scores(1.0)
    b = a[~((a.fold == 1) & (a.label == "fall"))]
    assert vlm_cv.bootstrap_difference(a, b, repeats=5) is None
    assert vlm_cv.bootstrap_difference(a, a[a.fold != 1], repeats=5) is None
