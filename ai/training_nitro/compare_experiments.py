"""Compares experiments E0-E5 on the VALIDATION set (mean and range over the seeds).

python compare_experiments.py            writes experiments_val.csv in WORK_DIR
The test set is left out on purpose: choose on validation, then test the chosen setting once.
"""

import json
from pathlib import Path

from train_nitro import EXPERIMENTS, WORK_DIR

COLUMNS = [
    ("val_loss", "val loss", "{:.3f}"),
    ("val_accuracy_at05", "acc@0.5", "{:.1%}"),
    ("val_recall_at05", "recall@0.5", "{:.1%}"),
    ("val_normal_alarm_windows_at05", "false alarm windows@0.5", "{:.1%}"),
    ("val_normal_alarm_windows_thr", "false alarm windows@chosen", "{:.1%}"),
    ("val_recall_thr", "recall@chosen", "{:.1%}"),
    ("threshold", "chosen threshold", "{:.2f}"),
]


def main():
    runs = {}
    for f in sorted(Path(WORK_DIR, "runs").glob("*_E*/val_summary.json")):
        d = json.loads(f.read_text())
        runs.setdefault(d["exp"], []).append(d)
    if not runs:
        print("no experiment results found under", Path(WORK_DIR, "runs"))
        return
    lines = [",".join(["run", "exp", "change", "seeds", *[c[1] for c in COLUMNS]])]
    for exp in sorted(runs):
        cells = []
        for key, _, fmt in COLUMNS:
            v = [d[key] for d in runs[exp]]
            cells.append(f"{fmt.format(sum(v) / len(v))} ({fmt.format(min(v))} to {fmt.format(max(v))})")
        change = "; ".join(f"{k}={v}" for k, v in EXPERIMENTS[exp].items()) or "baseline"
        lines.append(",".join([f"RUN-008.{exp[1:]}", exp, change, str(len(runs[exp])), *cells]))
        print(f"\nRUN-008.{exp[1:]} ({exp})  {change}  ({len(runs[exp])} seeds)")
        for (_, label, _), cell in zip(COLUMNS, cells):
            print(f"   {label:28s} {cell}")
    out = Path(WORK_DIR) / "experiments_val.csv"
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\nsaved", out)


if __name__ == "__main__":
    main()
