# Training the fall classifier (Windows, NVIDIA GPU)

Trains R(2+1)D-18 on DAPD images built from Wi-Fi CSI recordings. The original dataset (v1 and v2) is shared as `dataset.zip` on Google Drive, not in Git.

1. Python 3.12. Create a virtual environment on a drive with free space and install the packages:
   `pip install -r requirements.txt` (installs the CUDA 12.8 build of PyTorch for Windows).
2. Open `train_nitro.py` and set `WORK_DIR` (output, cache and models; at least 10 GB free).
   The repository path and the dataset path are found automatically.
3. Download `dataset.zip` from the Google Drive folder and run `python prepare_dataset.py <path to dataset.zip>`.
   It unzips into `dataset/` next to the scripts and checks every file (size and SHA-256) against
   `dataset_manifest.json`. Run it again with `--check` any time to re-verify.
4. Run `check_setup.bat` and fix every `[FAIL]` (Python, packages, CUDA GPU, paths, disk space).
5. `python train_nitro.py --smoke` (about a minute, tests the whole chain), then `python train_nitro.py`.

Useful options: `--seeds 42 43 44`, `--holdout p03` (keep one person out), `--run-id RUN-004 --dataset-id DS-004 --env-id ENV-04`.

Window variants. Only the training windows differ; validation, test and control are identical,
so the results compare directly with variant A. B and C change the fall takes, D changes the normal takes.

| Variant | Fall window starts (s) | Fall augmentation | Samples per fall take | Command |
|---|---|---|---|---|
| A (default) | 1.5, 2.0, 2.5 | one random shift/flip copy | 6 | `python train_nitro.py --seeds 42 43 44` |
| B | 1.75, 2.0, 2.25 | every window flipped | 6 | `python train_b.py` |
| C | 1.5, 1.75, 2.0, 2.25, 2.5 | every window flipped | 10 | `python train_c.py` |
| D | as A | as A | 6 | `python train_d.py` |

Normal takes: A, B and C use the windows at 1.5, 2.0 and 2.5 s. D cuts the whole clip (1.0, 2.0 ... 7.0 s)
and draws 3 of those 7 windows for each take every epoch, so an epoch is as large as in A.

Parameter experiments on variant D (`--exp`), one change each:

| Run ID | `--exp` | Change |
|---|---|---|
| RUN-008.0 | E0 | none (baseline) |
| RUN-008.1 | E1 | stem and layer1-3 are never unfrozen |
| RUN-008.2 | E2 | learning rate 3e-5 |
| RUN-008.3 | E3 | AdamW, weight decay 1e-2 |
| RUN-008.4 | E4 | dropout 0.5 before the fc layer |
| RUN-008.5 | E5 | 5 windows per normal take per epoch |

`run_experiments.bat` runs all of them (seeds 42 43 44), then `compare_experiments.py` compares them on the
validation set. Choose on validation; look at the test numbers only for the chosen setting.

Every run also writes `long_normal.json`: how many windows over the whole length of the held-back normal
clips raise an alarm.

Each variant has its own cache folder and run folders (`..._seed42_B`), so nothing is overwritten.

After each run the folder `WORK_DIR\runs\<run name>` holds `best.pt`, `metrics.json`, `predictions.csv` and
`log_*.csv` files whose columns match the tabs of the shared Google Sheet. Send those files back to log the run.

Dataset notes: v2 p01 / p02 are the same people as v1 p01 / p02. The windows start at fixed times relative to
the cue at 3 s; the action boxes in the JSON files are not used. Falls recorded out of line of sight have a weak
signal and are kept on purpose.
