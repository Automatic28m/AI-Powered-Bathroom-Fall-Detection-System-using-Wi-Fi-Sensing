"""Metrics of the VLM experiment, computed the same way for the VLM and for R(2+1)D.

Both models are scored from a predictions.csv with the columns of train_nitro.py (samples columns +
part + p_fall). The threshold rule, confusion counts and false-alarm counting are the functions of
train_nitro.py itself, so the two models cannot drift apart. AUC-ROC and the Wilson interval are new
(section 6 of the plan); they work on any predictions.csv, including the one of RUN-008.
"""

from __future__ import annotations

import math

import numpy as np

import train_nitro as tn


def auc_roc(y, p):
    """Area under the ROC curve (Mann-Whitney U, ties count one half). nan with one class only."""
    y, p = np.asarray(y, bool), np.asarray(p, float)
    pos, neg = p[y], p[~y]
    if not len(pos) or not len(neg):
        return float("nan")
    greater = (pos[:, None] > neg[None, :]).sum()
    ties = (pos[:, None] == neg[None, :]).sum()
    return float((greater + 0.5 * ties) / (len(pos) * len(neg)))


def wilson(k, n, z=1.96):
    """95% Wilson score interval of a proportion k/n."""
    if n == 0:
        return (float("nan"), float("nan"))
    ph = k / n
    d = 1 + z * z / n
    centre = (ph + z * z / (2 * n)) / d
    half = z * math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n)) / d
    return (centre - half, centre + half)


def false_alarms(monitor, thr):
    """Runs of consecutive alarm windows count as one alarm (same rule as train_nitro.evaluate)."""
    events = seconds = 0
    for _, g in monitor.groupby("take_id"):
        g = g.sort_values("start_s")
        alarm = (g.p_fall >= thr).to_numpy()
        events += int((alarm & ~np.r_[False, alarm[:-1]]).sum())
        seconds += len(g) + 2
    return events, seconds


def metrics_from_predictions(preds, thr=None):
    """Everything of section 6 for one run. `preds` needs the parts val and test (control, monitor,
    long_normal are used when present). The threshold comes from validation unless given."""
    part = lambda name: preds[preds.part == name]
    fall = lambda d: (d.label == "fall").to_numpy()
    val, test = part("val"), part("test")
    if thr is None:
        thr = tn.choose_threshold(fall(val), val.p_fall.to_numpy())
    out = {"threshold": thr}
    for name, d in (("val", val), ("test", test)):
        if not len(d):
            continue
        c = tn.confusion(fall(d), d.p_fall.to_numpy(), thr)
        r = tn.rates(c)
        precision = c["tp"] / (c["tp"] + c["fp"]) if c["tp"] + c["fp"] else float("nan")
        f1 = (
            2 * precision * r["recall"] / (precision + r["recall"])
            if precision == precision and precision + r["recall"] > 0
            else float("nan")
        )
        pos, neg = c["tp"] + c["fn"], c["fp"] + c["tn"]
        out[name] = {
            **c,
            "accuracy": r["accuracy"],
            "precision": precision,
            "recall": r["recall"],
            "f1": f1,
            "fpr": c["fp"] / neg if neg else float("nan"),
            "auc": auc_roc(fall(d), d.p_fall.to_numpy()),
            "recall_ci95": wilson(c["tp"], pos),
            "fpr_ci95": wilson(c["fp"], neg),
        }
    control = part("control")
    if len(control):
        out["control_balanced_accuracy"] = tn.rates(
            tn.confusion(fall(control), control.p_fall.to_numpy(), thr)
        )["balanced_accuracy"]
    monitor = part("monitor")
    if len(monitor):
        events, seconds = false_alarms(monitor, thr)
        out["false_alarms"] = events
        out["monitor_minutes"] = round(seconds / 60, 1)
        out["false_alarms_per_hour"] = events / (seconds / 3600)
    ln = part("long_normal")
    if len(ln):
        out["long_normal_alarm_windows"] = float((ln.p_fall >= thr).mean())
    return out


def mean_std(values):
    v = np.asarray(values, float)
    return float(v.mean()), float(v.std(ddof=1)) if len(v) > 1 else 0.0
