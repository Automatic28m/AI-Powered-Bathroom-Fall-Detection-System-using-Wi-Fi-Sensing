"""Calculations behind IMPROVEMENT_PLAN.md, on made-up data."""

import json
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training_nitro"))
import plan_numbers


def test_windows_per_epoch_matches_the_documented_count():
    # Fixed numbers, not vlm_data.EXPECTED: that constant changes when new clips are added
    assert plan_numbers.windows_per_epoch(87, 187) == 1083  # training split of RUN-008
    assert plan_numbers.windows_per_epoch(114, 250) == 1434  # with the 90 new training clips


def test_closed_test_clips_are_dropped(tmp_path):
    rows = [
        ("p03/a_p03_fall_01", "p03", "fall", "fall", "train_val"),
        ("p03/a_p03_fall_02", "p03", "fall", "fall", "test"),
        ("p03/a_p03_baseline_01", "p03", "baseline", "none", None),
    ]
    path = tmp_path / "manifest.csv"
    pd.DataFrame(rows, columns=["take_id", "volunteer", "activity", "label", "note"]).to_csv(path)
    assert plan_numbers.new_clips(path).take_id.tolist() == ["v2x/p03/a_p03_fall_01"]


def test_fold_table_trains_on_the_other_folds():
    takes = pd.DataFrame(
        [
            (f"v1/p01_{activity}_{n}", "p01", "v1", activity, label)
            for activity, label, count in (("fall", "fall", 6), ("walk", "normal", 9))
            for n in range(1, count + 1)
        ],
        columns=plan_numbers.COLUMNS,
    )
    rows, _ = plan_numbers.fold_table(takes)
    assert rows == [(2, 3, 4 * 6 + 6 * 3)] * 3


def test_compare_seeds_needs_the_same_windows():
    a = pd.DataFrame(
        {
            "take_id": ["x", "y"],
            "fold": [0, 1],
            "part": ["val", "val"],
            "start_s": [2.0, 2.0],
            "label": ["fall", "normal"],
            "p_fall": [0.9, 0.1],
        }
    )
    with pytest.raises(SystemExit):
        plan_numbers.compare_seeds(a, a.assign(take_id=["x", "z"]))
    differ, average = plan_numbers.compare_seeds(a, a.assign(p_fall=[0.7, 0.3]))
    assert set(differ) == {"recall95", "best_acc"}
    assert average.p_fall.tolist() == pytest.approx([0.8, 0.2])


def write_takes(folder, trials, minute, note):
    folder.mkdir(parents=True, exist_ok=True)
    for n in trials:
        meta = {
            "take_id": f"p01/a_p01_fall_{n:02d}",
            "activity": "fall",
            "label": "fall",
            "trial": n,
            "recorded_at": f"2026-12-01T10:{minute + n:02d}:00",
            "baseline_file": "b.bin",
            "note": note,
        }
        (folder / f"a_p01_fall_{n:02d}.json").write_text(json.dumps(meta), encoding="utf-8")


def test_split_check_finds_duplicates_and_closed_test_clips(tmp_path):
    older, new = tmp_path / "older", tmp_path / "new"
    write_takes(older / "dataset-v2" / "2026-12-07" / "p01", range(1, 11), 0, "")
    write_takes(new / "p01", range(1, 7), 20, "train_val")
    write_takes(new / "p01", range(7, 11), 20, "test")

    unsafe = plan_numbers.split_check(older, new, "v2")
    assert unsafe["duplicate_ids"] == 10
    assert unsafe["older_moved"] > 0
    assert sum(unsafe["test_clips"].values()) == 4

    safe = plan_numbers.split_check(older, new, "v2x", note_rule=True)
    closed = {"train": 0, "val": 0, "test": 0}
    assert safe == {"duplicate_ids": 0, "older_moved": 0, "test_clips": closed}
    planned = plan_numbers.split_with(older, new, "v2x", note_rule=True)
    assert planned[planned.is_new].split.tolist() == ["train"] * 6
