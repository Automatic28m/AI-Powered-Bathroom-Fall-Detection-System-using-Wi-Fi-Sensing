# VLM experiment: LoRA fine-tuning compared with R(2+1)D (RUN-008)

Files: `vlm_data.py` (data and pre-flight), `vlm_train.py` (zero-shot, tuning, final), `vlm_metrics.py`
(metrics for both models), `../tests/test_vlm_data.py`. Install with `pip install -r requirements_vlm.txt`.

## What makes the comparison fair

| Rule | How it is enforced |
|---|---|
| Same takes and split | `vlm_data.py` imports `collect_takes`, `assign_split` and `build_windows` from `train_nitro.py`; the pre-flight check compares take counts and a split hash |
| Same windows per part | `select_parts` is a copy of `select()` in `run_training`; a test runs the real function from the source and compares |
| Same training samples per epoch, same seeds | `EpochPlanner` repeats `PerTake` and `augment`; a test compares three epochs for seeds 42, 43, 44 (exact on Windows, where `num_workers` is 0) |
| Same pixels | frames are cut from the same DAPD images, jet colour map, fixed colour scale, 112 x 112; compared at 8 bit with `to_video` |
| Same loss, probability and threshold rule | two-way cross-entropy on the first answer token (`fall` vs `normal`); `p_fall` is the two-way softmax; threshold from `choose_threshold` on validation |
| Test set opened once per seed | only `--mode final` predicts test, control and free-move windows; it needs a passing pre-flight check with `--baseline-run-dir` and writes `vlm_test_ledger.json`, which refuses a second look |
| Hyper-parameters chosen on validation only | `--mode tune` never predicts test; three presets (V0, V1, V2), seed 42 |

Known differences (reported, not hidden): the optimiser is AdamW and the learning rate is constant after
a 20-step warm-up; R(2+1)D uses Adam and a lower rate for the unfrozen blocks. The VLM stops after at most
10 epochs with patience 3; R(2+1)D runs up to 30 with patience 6 counted after unfreezing. R(2+1)D's
configuration was chosen after TEST-C was seen; the VLM's is not. Precision is fp16 vs bf16.

## Steps

1. Environment (same machine and venv as RUN-008, ENV-04): `pip install -r requirements_vlm.txt`.
2. Pre-flight, no GPU needed. Fix every FAIL before going on:
   `python vlm_data.py --preflight --variant D --baseline-run-dir <WORK_DIR>\runs\<RUN-008 seed folder>`
3. Pilot (check the model loads, LoRA matches language layers only, VRAM stays under 3.6 GB):
   `python vlm_train.py --mode zeroshot --run-id RUN-009 --images mosaic`
   If VRAM is too high, follow the order: mosaic, shorter text or smaller images, QLoRA 4 bit (not written yet).
4. Zero-shot and few-shot on validation: `--mode zeroshot --run-id RUN-009`, then `--shots 3 --run-id RUN-010`.
5. Tune on validation, seed 42: `--mode tune --preset V0 --run-id RUN-011.0` (then V1, V2).
6. Final, seeds 42 43 44 with the chosen preset:
   `python vlm_train.py --mode final --preset V0 --seeds 42 43 44 --run-id RUN-012`
7. Compare with `vlm_metrics.py` on the `predictions.csv` of both models (same function for both).

Run ids are proposals; check them against the AI_Runs tab before use.

## Not verified yet

Written without a GPU or the `transformers` package on the development machine. The data and metric parts are
tested (`pytest tests/test_vlm_data.py`, 9 tests) and the pre-flight passed on DS-004 (274/60/60 takes,
1,083 training windows per epoch, 294 long-normal windows). It now expects DS-005 (364/60/60 takes, 1,434
windows), see `RUNBOOK_DS005.md`. The model part (`Scorer`, LoRA target names for
Qwen3.5, chat template, memory use) is untested: the pilot in step 3 is the first real check.
