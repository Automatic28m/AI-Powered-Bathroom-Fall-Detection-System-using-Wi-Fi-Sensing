"""Stopping and continuing vlm_cv.py inside a fold must give the result of an unbroken run."""

import types

import numpy as np
import pytest

torch = pytest.importorskip("torch")

import test_vlm_cv as base
import vlm_cv

NEW = {"arm": "A1", "fold": 0}


class TinyModel(torch.nn.Module):
    """Dropout and Adam state make the result depend on everything a checkpoint has to hold."""

    def __init__(self):
        super().__init__()
        self.lora_B = torch.nn.Linear(4, 8)
        self.drop = torch.nn.Dropout(0.3)
        self.head = torch.nn.Linear(8, 2)

    def forward(self, x):
        return self.head(self.drop(torch.tanh(self.lora_B(x))))


class TinyScorer:
    def __init__(self):
        torch.manual_seed(0)
        self.device = "cpu"
        self.model = TinyModel()
        self.trainable = list(self.model.named_parameters())
        self.calls, self.stop_at = 0, None

    def logits(self, x):
        self.calls += 1
        if self.calls == self.stop_at:
            vlm_cv.STOP["asked"] = True
        return self.model(x).float()


@pytest.fixture
def setup(monkeypatch):
    images, kept = base.train_val()
    parts = vlm_cv.fold_parts(kept, vlm_cv.assign_folds(kept), 0)

    def features(images, i, size, step=0, flip=False):
        fall = float(kept.label[i] == "fall")
        return torch.tensor([fall, (i % 7) / 7, float(step), float(flip)])

    monkeypatch.setattr(vlm_cv, "rgb_of", features)
    monkeypatch.setitem(vlm_cv.CV, "epochs", 2)
    monkeypatch.setitem(vlm_cv.STOP, "asked", False)

    def run(path, stop_at=None, key=NEW):
        vlm_cv.STOP["asked"] = False
        scorer = TinyScorer()
        scorer.stop_at = stop_at
        history, _ = vlm_cv.train(
            scorer, images, kept, parts, "A1", 112, 42, False, vlm_cv.Checkpoint(path, key)
        )
        return scorer, history

    planned = len(vlm_cv.vlm_data.EpochPlanner(kept, parts))
    return types.SimpleNamespace(run=run, planned=planned, held_out=len(parts["val"]))


def assert_same(one, two):
    for (_, a), (_, b) in zip(one[0].trainable, two[0].trainable):
        assert torch.equal(a, b)
    for a, b in zip(one[1], two[1], strict=True):
        for name in ("epoch", "train_loss", "train_acc", "held_out_auc"):
            assert a[name] == b[name], name


@pytest.mark.parametrize("where", ["first epoch", "evaluation", "second epoch"])
def test_continuing_equals_an_unbroken_run(setup, tmp_path, where):
    whole = setup.run(tmp_path / "whole.pt")
    stop_at = {
        "first epoch": 21,
        "evaluation": setup.planned + 2,
        "second epoch": setup.planned + setup.held_out + 13,
    }[where]
    with pytest.raises(vlm_cv.Stopped):
        setup.run(tmp_path / "cut.pt", stop_at)
    again = setup.run(tmp_path / "cut.pt")
    assert again[0].calls < whole[0].calls - stop_at + 2 * vlm_cv.CV["accum_steps"]
    assert_same(whole, again)


def test_power_cut_continues_from_the_last_timed_checkpoint(setup, tmp_path, monkeypatch):
    whole = setup.run(tmp_path / "whole.pt")
    monkeypatch.setattr(vlm_cv, "CHECKPOINT_SECONDS", 0)
    path = tmp_path / "cut.pt"
    real = TinyScorer.logits

    def dies(self, x):
        if self.calls == 30:
            raise RuntimeError("power cut")
        return real(self, x)

    monkeypatch.setattr(TinyScorer, "logits", dies)
    with pytest.raises(RuntimeError, match="power cut"):
        setup.run(path)
    monkeypatch.setattr(TinyScorer, "logits", real)
    again = setup.run(path)
    assert again[0].calls == whole[0].calls - 24  # three groups of eight windows were kept
    assert_same(whole, again)


def test_damaged_checkpoint_falls_back_to_the_previous_one(setup, tmp_path):
    whole = setup.run(tmp_path / "whole.pt")
    path = tmp_path / "cut.pt"
    for stop_at in (10, 20):
        with pytest.raises(vlm_cv.Stopped):
            setup.run(path, stop_at)
    path.write_bytes(path.read_bytes()[:200])
    assert_same(whole, setup.run(path))


def test_checkpoint_of_other_settings_is_refused(setup, tmp_path):
    path = tmp_path / "cut.pt"
    with pytest.raises(vlm_cv.Stopped):
        setup.run(path, 10)
    with pytest.raises(SystemExit, match="other settings"):
        setup.run(path, key={"arm": "A2", "fold": 0})


def test_full_disk_does_not_end_the_training(setup, tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(vlm_cv, "CHECKPOINT_SECONDS", 0)

    def full(*args, **kwargs):
        raise OSError("no space left")

    monkeypatch.setattr(torch, "save", full)
    _, history = setup.run(tmp_path / "x.pt")
    assert len(history) == 2
    assert "checkpoint could not be saved" in capsys.readouterr().out


def test_linear_reference_is_not_repeated(tmp_path, monkeypatch, capsys):
    _, kept = base.train_val()
    folds = vlm_cv.assign_folds(kept)
    monkeypatch.setattr(vlm_cv, "cv_dir", lambda: tmp_path)
    images = np.random.default_rng(0).random((len(kept), 8, 52, 200))
    vlm_cv.run_linear(images, kept, folds)
    vlm_cv.run_linear(None, kept, folds)
    assert "already done" in capsys.readouterr().out
