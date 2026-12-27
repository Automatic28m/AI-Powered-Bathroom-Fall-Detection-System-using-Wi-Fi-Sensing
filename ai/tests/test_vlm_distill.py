"""Teacher blocks, soft labels, loss and the whole chain of vlm_distill.py with small stand-ins."""

import json
import types

import numpy as np
import pandas as pd
import pytest

torch = pytest.importorskip("torch")

import test_vlm_cv as base
import test_vlm_cv_resume as resume
import vlm_cv
import vlm_distill as vd


@pytest.fixture
def data():
    images, kept = base.train_val()
    return images, kept, vlm_cv.assign_folds(kept)


def test_no_teacher_sees_what_it_labels_or_the_held_out_fold(data):
    _, kept, folds = data
    take = kept.take_id
    for k in range(vlm_cv.FOLDS):
        held = {t for t, f in folds.items() if f == k}
        labelled = []
        for j in range(vd.TEACHER["inner_folds"]):
            parts = vd.teacher_parts(kept, folds, k, j)
            learns, labels = set(take[parts["train"]]), set(take[parts["soft"]])
            assert learns and labels
            assert not learns & labels
            assert not (learns | labels) & held
            assert set(kept.label[parts["train"]]) == {"fall", "normal"}
            for name in ("val", "control", "long_normal"):
                assert set(take[parts[name]]) <= held
            labelled += parts["soft"]
        assert sorted(labelled) == sorted(vlm_cv.fold_parts(kept, folds, k)["train"])


def test_loss_without_weight_is_the_loss_of_stage_1(monkeypatch):
    z, y = torch.tensor([[0.3, -0.8]]), torch.tensor([1])
    plain = torch.nn.functional.cross_entropy(z, y)
    monkeypatch.setitem(vd.DISTILL, "weight", 0.0)
    assert torch.equal(vd.distill_loss(z, y, 0.7), plain)


def test_loss_pulls_towards_the_teacher(monkeypatch):
    monkeypatch.setitem(vd.DISTILL, "weight", 1.0)
    p = 0.8
    agree = torch.log(torch.tensor([[1 - p, p]]))
    y = torch.tensor([0])
    assert vd.distill_loss(agree, y, p).item() == pytest.approx(0.0, abs=1e-6)
    z = torch.zeros(1, 2, requires_grad=True)
    vd.distill_loss(z, y, p).backward()
    assert z.grad[0, 1] < 0 < z.grad[0, 0]  # a step raises the fall logit
    assert torch.isfinite(vd.distill_loss(z, y, 1.0)) and torch.isfinite(vd.distill_loss(z, y, 0.0))


class TinyTeacher(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.stem = torch.nn.Linear(4, 4)
        self.layer1, self.layer2, self.layer3 = (torch.nn.Identity() for _ in range(3))
        self.fc = torch.nn.Linear(4, 2)
        self.stem.requires_grad_(False)

    def forward(self, x):
        return self.fc(self.stem(x))


@pytest.fixture
def chain(data, monkeypatch, tmp_path):
    """Real control flow of teachers and students; models, pixels and the GPU are replaced."""
    images, kept, folds = data

    def features(images, i, size, step=0, flip=False):
        fall = float(kept.label[i] == "fall")
        return torch.tensor([fall + (i % 5) / 5, (i % 7) / 7, float(step), float(flip)])

    monkeypatch.setattr(vlm_cv, "cv_dir", lambda: tmp_path)
    monkeypatch.setattr(vlm_cv, "rgb_of", features)
    monkeypatch.setattr(vlm_cv, "speed_up_patch_embed", lambda model: None)
    monkeypatch.setattr(vlm_cv, "attach_lora", lambda scorer, arm: {"vision": 1})
    monkeypatch.setitem(vlm_cv.CV, "epochs", 1)
    monkeypatch.setitem(vlm_cv.STOP, "asked", False)
    monkeypatch.setitem(vd.TEACHER, "epochs", 2)
    monkeypatch.setitem(vd.TEACHER, "seeds", [42, 43])
    monkeypatch.setitem(vd.TEACHER, "lr", 0.05)
    monkeypatch.setattr(vlm_cv, "pick_device", lambda smoke=False: "cpu")
    monkeypatch.setattr(vd, "build_teacher", TinyTeacher)
    monkeypatch.setattr(
        vd, "videos", lambda im, plan: torch.stack([features(im, i, 0, s, f) for i, s, f in plan])
    )
    monkeypatch.setitem(
        __import__("sys").modules,
        "vlm_train",
        types.SimpleNamespace(Scorer=lambda *a: resume.TinyScorer()),
    )
    args = types.SimpleNamespace(size=112, seed=42, arm="A1", model="tiny", smoke=True)
    return types.SimpleNamespace(args=args, data=(images, kept, folds), root=tmp_path)


def stage_1(chain, quality):
    folder = chain.root / "A1_112px_s42_DS-005"
    folder.mkdir()
    d = base.scores(quality)
    info = {"minutes": 1.0, "peak_vram_gb": 2.0, "ms_per_window": 200.0}
    for k in range(3):
        d[d.fold == k].to_csv(folder / f"fold{k}.csv", index=False)
        (folder / f"fold{k}.json").write_text(json.dumps(info))


def test_soft_labels_are_the_mean_of_the_seeds(chain):
    images, kept, folds = chain.data
    vd.run_teachers(images, kept, folds)
    soft = vd.soft_labels(kept, folds, 1)
    assert sorted(soft) == sorted(vlm_cv.fold_parts(kept, folds, 1)["train"])
    i = next(iter(soft))
    each = []
    for job in vd.jobs():
        if job[0] == 1:
            d = pd.read_csv(vd.job_file(*job).with_suffix(".csv"))
            hit = (
                (d.part == "soft") & (d.take_id == kept.take_id[i]) & (d.start_s == kept.start_s[i])
            )
            each += d.p_fall[hit].tolist()
    assert len(each) == 2
    assert soft[i] == pytest.approx(np.mean(each))


def test_teachers_continue_after_a_stop(chain, monkeypatch, capsys):
    images, kept, folds = chain.data
    real, ran = vd.run_teacher, []

    def counted(images, samples, folds, *job):
        if len(ran) == 5:
            vlm_cv.STOP["asked"] = True
        minutes = real(images, samples, folds, *job)
        ran.append(job[:3])
        return minutes

    monkeypatch.setattr(vd, "run_teacher", counted)
    with pytest.raises(vlm_cv.Stopped):
        vd.run_teachers(images, kept, folds)
    assert len(ran) == 5
    with pytest.raises(SystemExit, match="not finished"):
        vd.soft_labels(kept, folds, 0)
    vlm_cv.STOP["asked"] = False
    ran.clear()
    ran.extend([None] * 6)  # past the stop
    vd.run_teachers(images, kept, folds)
    assert len(ran) - 6 == len(vd.jobs()) - 5
    assert "TEACHERS DONE" in capsys.readouterr().out


def test_teacher_of_other_settings_is_refused(chain, monkeypatch):
    images, kept, folds = chain.data
    vd.run_teacher(images, kept, folds, 0, 42, 0, "cpu")
    monkeypatch.setitem(vd.TEACHER, "lr", 0.01)
    with pytest.raises(SystemExit, match="other settings"):
        vd.job_done(folds, 0, 42, 0)


def saved_teachers(chain, margin):
    """Teacher files as --teachers leaves them; margin(part, seed, j) > 0 ranks falls higher."""
    _, kept, folds = chain.data
    for job in vd.jobs():
        k, seed, j = job
        frames = []
        for name, indices in vd.teacher_parts(kept, folds, k, j).items():
            if name != "train":
                d = kept.loc[indices].assign(part=name)
                sign = np.where(d.label == "fall", 1, -1)
                frames.append(d.assign(p_fall=0.5 + sign * margin(name, seed, j)))
        path = vd.job_file(*job)
        path.parent.mkdir(parents=True, exist_ok=True)
        pd.concat(frames).to_csv(path.with_suffix(".csv"), index=False)
        path.write_text(json.dumps({"key": vd.job_key(folds, *job)}))


def test_teacher_that_is_better_on_the_held_out_takes_may_teach(chain, capsys):
    _, kept, folds = chain.data
    stage_1(chain, 0.1)
    saved_teachers(chain, lambda part, *_: 0.4 if part == "val" else -0.4)
    vd.check_teacher(kept, folds, chain.args)
    assert "held-out AUC: teacher 1.000" in capsys.readouterr().out


def test_teacher_that_is_worse_on_the_held_out_takes_stops_the_students(chain):
    _, kept, folds = chain.data
    stage_1(chain, 0.1)
    saved_teachers(chain, lambda part, *_: -0.4 if part == "val" else 0.4)
    with pytest.raises(SystemExit, match="TOO WEAK"):
        vd.check_teacher(kept, folds, chain.args)


def test_missing_stage_1_stops_the_students(chain):
    _, kept, folds = chain.data
    saved_teachers(chain, lambda *_: 0.4)
    with pytest.raises(SystemExit, match="is not finished"):
        vd.check_teacher(kept, folds, chain.args)


def test_held_out_quality_averages_the_seeds_but_not_the_blocks(chain):
    """Seed means rank right in 3 of 4 blocks: 0.75. All models together would give 1.0,
    single models 0.5."""
    _, _, folds = chain.data
    margins = {False: {42: 0.4, 43: -0.1}, True: {42: -0.2, 43: 0.1}}
    saved_teachers(chain, lambda part, seed, j: margins[j == 3][seed])
    assert vd.held_out_quality(folds) == pytest.approx([0.75, 0.75, 0.75])


def test_whole_chain_from_the_command_line(chain, monkeypatch, capsys):
    monkeypatch.setattr(vlm_cv, "load_data", lambda: chain.data)
    monkeypatch.setattr(vd, "arm_auc", lambda *a: 0.1)
    monkeypatch.setattr(vd.tn, "WORK_DIR", str(chain.root))
    monkeypatch.setattr(vd.signal, "signal", lambda *a: None)
    vd.main(["--smoke", "--arm", "A1"])
    assert not (chain.root / "smoke").exists()
    vd.main(["--teachers"])
    vd.main(["--students", "--arm", "A1"])
    vd.main(["--students", "--arm", "A1"])  # finished folds are skipped
    vd.main(["--status", "--arm", "A1"])
    out = capsys.readouterr().out
    assert "DISTILL SMOKE OK" in out
    assert "fold 2: already done" in out
    assert "A1_112px_s42_DS-005_kd: finished folds [0, 1, 2], checkpoints []" in out
    folder = chain.root / "A1_112px_s42_DS-005_kd"
    info = json.loads((folder / "fold0.json").read_text())
    assert info["extra"]["distill"] == vd.DISTILL
    student = pd.read_csv(folder / "fold0.csv")
    teacher = pd.read_csv(chain.root / "TEACHER" / "fold0.csv")
    keys = ["take_id", "start_s", "part"]
    assert sorted(student[keys].itertuples(index=False)) == sorted(
        teacher[keys].itertuples(index=False)
    )
    vlm_cv.write_report(chain.root)
    text = (chain.root / "report.md").read_text(encoding="utf-8")
    assert "| TEACHER |" in text and "A1_112px_s42_DS-005_kd -> TEACHER" in text


def test_students_need_an_arm():
    with pytest.raises(SystemExit):
        vd.parse_args(["--students"])
