"""The clips of 24 December 2026 (v2x): what is loaded, split and cached. Made-up data."""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training_nitro"))
import check_ds005
import train_nitro as tn
import vlm_cv

OLDER = [d for d in tn.DATASETS if d[0] != "v2x"]
NEW = [d for d in tn.DATASETS if d[0] == "v2x"]
NO_NOTE = object()


def write_clip(root, folder, person, activity, trial, note=NO_NOTE):
    path = root / folder.replace("\\", "/")
    path.mkdir(parents=True, exist_ok=True)
    name = f"a_{person}_{activity}_{trial:02d}"
    meta = {
        "take_id": f"{person}/{name}",
        "activity": activity,
        "label": {"fall": "fall", "baseline": "none"}.get(activity, "normal"),
        "trial": trial,
        "recorded_at": f"2026-01-01T10:{trial:02d}:00Z",
    }
    if activity != "baseline":
        meta["baseline_file"] = f"x/{person}/a_{person}_baseline_01.bin"
    if note is not NO_NOTE:
        meta["note"] = note
    file = path / f"{name}.json"
    file.write_text(json.dumps(meta), encoding="utf-8")
    return file


@pytest.fixture
def dataset(tmp_path, monkeypatch):
    """Older clips without a note, and for every person new clips with the same clip names."""
    root = tmp_path / "dataset"
    monkeypatch.setattr(tn, "DATASET_ROOT", str(root))
    monkeypatch.setattr(tn, "WORK_DIR", str(tmp_path / "work"))
    for _, person, folder, trials in OLDER:
        for activity in ("fall",) if trials else ("fall", "walk"):
            for trial in trials or range(1, 21):
                write_clip(root, folder, person, activity, trial)
    for _, person, folder, _ in NEW:
        write_clip(root, folder, person, "baseline", 1, note="")
        for activity in ("fall", "walk"):
            for trial in range(1, 7):
                write_clip(root, folder, person, activity, trial, "train_val")
            for trial in range(7, 10):
                write_clip(root, folder, person, activity, trial, "test")
    return root


def test_dataset_list():
    assert OLDER == [
        ("v1", "p01", "p01", None),
        ("v1", "p02", "p02", None),
        ("v1", "p03", "p03", None),
        ("v1", "p04", "p04", None),
        ("v1", "p02", "p02-extra", [21, 22, 26]),
        ("v2", "p01", "dataset-v2\\2026-12-07\\p01", None),
        ("v2", "p02", "dataset-v2\\2026-12-07\\p02", None),
    ]
    people = ("p01", "p02", "p03", "p04", "p05")
    assert NEW == [("v2x", p, f"dataset-v2-extra\\2026-12-24\\{p}", None) for p in people]


def test_new_test_clips_are_never_loaded(dataset):
    takes, monitors = tn.collect_takes()
    new = [t for t in takes + monitors if t["gen"] == "v2x"]
    assert len(new) == 5 * 2 * 6  # train_val only; the empty note of the baselines is accepted
    assert {t["trial"] for t in new} == set(range(1, 7))
    sealed = tn.sealed_test_ids()
    assert len(sealed) == 5 * 2 * 3
    assert not sealed & {t["take_id"] for t in takes + monitors}


@pytest.mark.parametrize("note", ["", "Test", "test ", "train", None, NO_NOTE])
def test_any_other_note_stops(dataset, note):
    write_clip(dataset, NEW[2][2], "p03", "walk", 30, note)
    with pytest.raises(SystemExit, match="a_p03_walk_30.*the note is"):
        tn.collect_takes()


def test_a_bad_note_stops_even_without_a_baseline_file(dataset):
    file = write_clip(dataset, NEW[0][2], "p01", "walk", 30, "")
    meta = json.loads(file.read_text(encoding="utf-8"))
    del meta["baseline_file"]
    file.write_text(json.dumps(meta), encoding="utf-8")
    with pytest.raises(SystemExit, match="a_p01_walk_30"):
        tn.collect_takes()


def test_older_clips_need_no_note(dataset):
    write_clip(dataset, "p03", "p03", "walk", 30, "anything")
    older = [t for t in tn.collect_takes()[0] if t["gen"] != "v2x"]
    assert len(older) == 6 * 2 * 20 + 3 + 1


def test_new_clips_always_train_and_older_clips_keep_split_and_fold(dataset, monkeypatch):
    split = tn.assign_split(tn.collect_takes()[0])
    folds = vlm_cv.assign_folds(split)
    monkeypatch.setattr(tn, "DATASETS", OLDER)
    before = tn.assign_split(tn.collect_takes()[0])
    folds_before = vlm_cv.assign_folds(before)

    assert set(split[split.gen == "v2x"].split) == {"train"}
    assert set(before.split) == {"train", "val", "test"}
    after = dict(zip(split.take_id, split.split))
    assert dict(zip(before.take_id, before.split)) == {t: after[t] for t in before.take_id}
    assert folds_before == {t: folds[t] for t in folds_before}


def test_check_before_training_fails_on_another_dataset(dataset, capsys):
    found = {name: value for name, value, _ in check_ds005.metadata_checks()}
    assert found["new clips for training"] == 60
    assert found["sealed test clips on disk"] == 30
    assert found["sealed test clips loaded"] == found["repeated clip IDs"] == 0
    assert check_ds005.main([]) == 1
    assert "[FAIL] fold hash, all clips" in capsys.readouterr().out


@pytest.fixture
def cache(dataset, monkeypatch):
    """load_or_build with the slow image building replaced by one small image per clip."""
    built = []

    def build_windows(takes, monitors, smoke, variant):
        built.append(len(takes))
        rows = takes[["take_id", "gen", "split"]].reset_index(drop=True)
        return np.zeros((len(rows), 2)), rows, []

    monkeypatch.setattr(tn, "build_windows", build_windows)
    args = argparse.Namespace(smoke=False, rebuild=False, variant="D")
    folder = Path(tn.WORK_DIR) / "cache" / "full_long_D"
    return argparse.Namespace(args=args, folder=folder, built=built, root=dataset)


def test_cache_of_the_same_clips_is_reused(cache):
    images, samples = tn.load_or_build(cache.args)
    again_images, again = tn.load_or_build(cache.args)
    assert len(cache.built) == 1
    assert np.array_equal(images, again_images)
    pd.testing.assert_frame_equal(samples, again, check_dtype=False)
    ids = json.loads((cache.folder / "clip_ids.json").read_text(encoding="utf-8"))
    assert ids == sorted(samples.take_id)


def test_cache_without_clip_ids_stops(cache):
    tn.load_or_build(cache.args)
    (cache.folder / "clip_ids.json").unlink()  # as every cache made before this change
    with pytest.raises(SystemExit, match="Move the folder"):
        tn.load_or_build(cache.args)
    assert len(cache.built) == 1


@pytest.mark.parametrize("change", ["added", "removed", "became a test clip"])
def test_cache_of_other_clips_stops(cache, change):
    tn.load_or_build(cache.args)
    folder = NEW[2][2]
    if change == "added":
        write_clip(cache.root, folder, "p03", "walk", 30, "train_val")
    elif change == "removed":
        (cache.root / folder.replace("\\", "/") / "a_p03_walk_01.json").unlink()
    else:
        write_clip(cache.root, folder, "p03", "walk", 1, "test")
    with pytest.raises(SystemExit, match="other clips than the dataset"):
        tn.load_or_build(cache.args)
    cache.args.rebuild = True
    tn.load_or_build(cache.args)
    cache.args.rebuild = False
    tn.load_or_build(cache.args)
    assert len(cache.built) == 2


def test_half_written_cache_is_refused(cache, monkeypatch):
    tn.load_or_build(cache.args)
    monkeypatch.setattr(np, "savez_compressed", lambda *a, **k: 1 / 0)
    cache.args.rebuild = True
    with pytest.raises(ZeroDivisionError):
        tn.load_or_build(cache.args)
    cache.args.rebuild = False
    with pytest.raises(SystemExit, match="Move the folder"):
        tn.load_or_build(cache.args)


def test_clip_ids_are_unique(dataset):
    takes = pd.DataFrame(tn.collect_takes()[0])
    assert takes.take_id.is_unique
    # one person has a clip of the same name in all three versions
    same = takes[takes.take_id.str.endswith("/p01/a_p01_fall_01")]
    assert set(same.gen) == {"v1", "v2", "v2x"}
