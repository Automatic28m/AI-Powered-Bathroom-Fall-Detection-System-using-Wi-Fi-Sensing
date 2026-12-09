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

After each run the folder `WORK_DIR\runs\<run name>` holds `best.pt`, `metrics.json`, `predictions.csv` and
`log_*.csv` files whose columns match the tabs of the shared Google Sheet. Send those files back to log the run.

Dataset notes: v2 p01 / p02 are the same people as v1 p01 / p02. The windows start at fixed times relative to
the cue at 3 s; the action boxes in the JSON files are not used. Falls recorded out of line of sight have a weak
signal and are kept on purpose.
