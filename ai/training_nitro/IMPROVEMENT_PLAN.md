# VLM improvement plan after the 24 December recordings

Written on 26 December 2026 and updated the same day with the RUN-013.5 result. No model was trained and no test clip was scored for this plan.

## 1. Answer

- **No VLM run meets the target.** The only VLM test-set result is 57.8% accuracy against a target of 85% (RUN-012). The chosen setup, A2, fails all five gates in cross-validation with both seeds (RUN-013.2 and RUN-013.5).
- **Do this first:** make the data code safe, then retrain A2 with the 90 new training clips and change nothing else.
- **Do not add the new folders to the current code as they are.** 33 of the 75 closed test clips would go into training or validation: 10 + 23 (section 5.1).
- **Reaching 85% by 27 December is not certain.** If the gates fail, the 75 test clips stay closed and there is no new test-set accuracy to report (section 6.3).
- **A2 is stable on average but not in each fold.** Seeds 42 and 43 give a mean AUC of 0.880 and 0.883, but one fold moves by 0.051 (section 2.4). A "go" therefore now needs two seeds to pass (section 4.4).
- **The 85.6% of RUN-013.5 does not meet the target.** It is a cross-validation result with the best-accuracy threshold rule. Seed 42 gives 78.1% in the same test.

### Sources

Citations have the form `KEY:line`.

| Key | File |
|---|---|
| MP | `_company/shared/Outside_Git/report_model_plan_2026-12-24/make.py` |
| TL | `_company/shared/Outside_Git/report_timeline_2026-12-23/make.py` |
| VR | `_company/shared/Outside_Git/report_vlm_run009_012/make.py` |
| DC | `_company/shared/Outside_Git/report_dataset_compare_2026-12-24/make.py` |
| PD | `_company/shared/Outside_Git/plan_dataset_2026-12-23_165clips/make.py` |
| AN | `_company/shared/Outside_Git/report_model_plan_2026-12-24/analysis/` (file name given) |
| MF | `_company/shared/Outside_Git/Original Dataset Recent/dataset-v2-extra/2026-12-24/manifest.csv` |
| OV | `_company/shared/OVERVIEW.md` |
| RS | `_company/shared/training_results/vlm_cv_results/report.md` |
| LG | `_company/shared/training_results/vlm_cv_results/AGENT_LOG.md` |
| CV | `ai/training_nitro/vlm_cv.py` |
| VD | `ai/training_nitro/vlm_data.py` |
| TN | `ai/training_nitro/train_nitro.py` |
| VT | `ai/training_nitro/vlm_train.py` |
| VM | `ai/training_nitro/vlm_metrics.py` |
| EN | `ai/training_nitro/VLM_ENCODER_EXPERIMENT.md` |
| KD | `ai/training_nitro/NITRO_AGENT_RUNBOOK_DISTILL.md` |
| PN | `ai/training_nitro/plan_numbers.py`, which recalculates the derived numbers of sections 2.4, 4.2, 5.1 and 5.3 |

PN only reads files. Its inputs are:

- **Scores:** `fold0.csv` to `fold2.csv` in `A2_112px_s42/` and `A2_112px_s43/` beside RS.
- **New clips:** MF, and the JSON metadata in `p01` to `p05` beside it.
- **Older clips (DS-004):** the JSON metadata in `_company/shared/Outside_Git/Original Dataset/`, in the seven folders of TN:39-47.

From the repository root:

```sh
python ai/training_nitro/plan_numbers.py \
  _company/shared/training_results/vlm_cv_results \
  "_company/shared/Outside_Git/Original Dataset Recent/dataset-v2-extra/2026-12-24/manifest.csv" \
  "_company/shared/Outside_Git/Original Dataset"
```

**Which results were checked:**

- **RUN-009 to RUN-012, and the 0.908 and 0.880 of RUN-014.0, are report-only.** They come from VR, KD and LG and were not recomputed.
- **RUN-013.0 to 013.5, RUN-014.1 and the `TEACHER` row of RUN-014.0 were recomputed** from the per-clip scores beside RS (`<run>/fold0.csv` to `fold2.csv`) with the project's own `summarise` (CV:630). The AUCs, confusion counts and control values agree with RS.
- "Derived" marks a value calculated here, with the calculation shown.

## 2. What the VLM runs show

### 2.1 Results by run

Cross-validation (CV) results are **not comparable with test-set accuracy**: the clips, the split and the way the threshold is chosen are different (EN:287-288, MP:72). The CV rows therefore cannot meet or miss the 85% target.

| Run | Method | Evaluation set | Clips | Reported metrics | 85% accuracy target | Source |
|---|---|---|---|---|---|---|
| RUN-009 | Qwen3.5-0.8B, zero-shot | Validation | 60 | Accuracy 30.0%, recall 100.0%, AUC 0.63, threshold 0.40, inference 187 ms | Below 85%; validation only | VR:23, VR:59 |
| RUN-010 | Few-shot, 3 + 3 examples | Validation | 60 | Accuracy 33.3%, recall 100.0%, AUC 0.45, threshold 0.15, inference 607 ms | Below 85%; validation only | VR:23, VR:59 |
| RUN-011.0 | Language LoRA V0, seed 42 | Validation | 60 | Accuracy 81.7%, recall 88.9%, AUC 0.85, threshold 0.20, validation loss 0.496, training 99.2 min | Below 85%; validation only | VR:23, VR:62 |
| RUN-011.1 | Language LoRA V1, seed 42 | Validation | 60 | Accuracy 61.7%, recall 94.4%, AUC 0.80, threshold 0.05, validation loss 0.567, training 92.8 min | Below 85%; validation only | VR:23, VR:62 |
| RUN-011.2 | Language LoRA V2, seed 42 | Validation | 60 | Accuracy 53.3%, recall 100.0%, AUC 0.85, threshold 0.20, validation loss 0.566, training 95.4 min | Below 85%; validation only | VR:23, VR:62 |
| **RUN-012** | Language LoRA V0, seeds 42, 43, 44 (mean) | **Test (TEST-C)** | 60 | Accuracy 57.8%, precision 46.8%, recall 90.7%, F1 59.2%, FPR 56.3%, 365 false alarms/h, control 0.60, inference median 192–225 ms and p95 224–295 ms, training 59–100 min per seed, peak VRAM 1.89 GB. Each seed is shown below | **Fail** | VR:22-23, VR:66, VR:90 |
| RUN-013.0 | A0: language LoRA, seed 42 | 3-fold CV | 334 | AUC 0.812 (0.744, 0.892, 0.799), accuracy 63.5%, precision 46.0%, recall 94.3%, F1 61.9%, FPR 50.7%, control 0.62, inference 191–195 ms | Not comparable (CV) | RS:7, RS:21, RS:135 |
| RUN-013.1 | A1: image-encoder LoRA, seed 42 | 3-fold CV | 334 | AUC 0.849 (0.857, 0.898, 0.793), accuracy 72.5%, precision 53.8%, recall 88.6%, F1 66.9%, FPR 34.9%, control 0.65, inference 202–211 ms | Not comparable (CV) | RS:8, RS:22, RS:136 |
| **RUN-013.2** | **A2: language + image-encoder LoRA, seed 42** | 3-fold CV | 334 | AUC 0.880 (0.859, 0.938, 0.844), accuracy 75.7%, precision 57.9%, recall 83.8%, F1 68.5%, FPR 27.9%, control 0.62, inference 202–205 ms | Not comparable (CV) | RS:9, RS:23, RS:137 |
| RUN-013.3 | A2 with 128-pixel frames, seed 42 | 3-fold CV | 334 | AUC 0.869 (0.860, 0.957, 0.789), accuracy 79.9%, precision 63.0%, recall 87.6%, F1 73.3%, FPR 23.6%, control 0.67, inference 219–235 ms | Not comparable (CV) | RS:12, RS:26, RS:140 |
| RUN-013.4 | A3: A2 + linear-attention LoRA, seed 42 | 3-fold CV | 334 | AUC 0.884 (0.906, 0.949, 0.797), accuracy 76.0%, precision 57.3%, recall 93.3%, F1 71.0%, FPR 31.9%, control 0.62, inference 220–235 ms | Not comparable (CV) | RS:13, RS:27, RS:141 |
| **RUN-013.5** | **A2 as RUN-013.2, seed 43** | 3-fold CV | 334 | AUC 0.883 (0.892, 0.963, 0.793), accuracy 77.8%, precision 60.0%, recall 88.6%, F1 71.5%, FPR 27.1%, control 0.67, inference 231–253 ms | Not comparable (CV) | RS:11, RS:25, RS:139; run and seed: LG:28, LG:30 |
| RUN-014.0 | R(2+1)D teachers. Not a VLM; needed for RUN-014.1 | 3-fold CV | 334 | **Teacher check:** AUC 0.908 on held-out clips; 0.880 (0.887, 0.869, 0.883) on the clips it labels, the earlier check. **`TEACHER` row, the mean of 12 teachers per fold, for reference only (KD:48):** AUC 0.931 (0.899, 0.987, 0.907), accuracy 76.9%, precision 58.2%, recall 94.3%, F1 72.0%, FPR 31.0%, control 0.70. Training about 48 min for 36 teachers, 0.59 GB VRAM | Not comparable (CV) | KD:43, LG:16-17, RS:15, RS:29 |
| RUN-014.1 | A2 taught by RUN-014.0, seed 42 | 3-fold CV | 334 | AUC 0.864 (0.833, 0.929, 0.829), accuracy 65.3%, precision 47.4%, recall 95.2%, F1 63.3%, FPR 48.5%, control 0.67, inference 230–250 ms; failed all three adoption criteria | Not comparable (CV) | RS:10, RS:24, RS:138, LG:26 |

The 334 clips are stated in LG:4 and in CV:818.

In the table above, CV accuracy, precision, recall, F1, FPR and control use the "recall ≥ 95% first" rule, which the gates also use. The next three tables hold the other reported metrics.

**CV runs, "recall ≥ 95% first" rule: remaining metrics**

| Run | Accuracy, 95% interval | Recall, 95% interval | Alarm share | Alarms per normal clip | Thresholds (folds 0, 1, 2) | Training, min per fold | Peak VRAM, GB | Source |
|---|---|---|---|---|---|---|---|---|
| RUN-013.0 | 58–68% | 88–97% | 45.9% | 1.29 | 0.05, 0.05, 0.05 | 59.5, 66.7, 57.6 | 1.89 | RS:21, RS:135 |
| RUN-013.1 | 67–77% | 81–93% | 32.1% | 0.91 | 0.05, 0.05, 0.05 | 71.9, 57.9, 62.5 | 1.84–1.85 | RS:22, RS:136 |
| RUN-013.2 | 71–80% | 76–90% | 26.8% | 0.83 | 0.05, 0.05, 0.05 | 59.2, 62.9, 65.9 | 1.94 | RS:23, RS:137 |
| RUN-013.3 | 75–84% | 80–93% | 24.6% | 0.76 | 0.05, 0.05, 0.10 | 66.8, 70.7, 72.0 | 1.97 | RS:26, RS:140 |
| RUN-013.4 | 71–80% | 87–97% | 29.4% | 0.87 | 0.05, 0.05, 0.05 | 66.5, 70.6, 90.6 | 2.0 | RS:27, RS:141 |
| RUN-013.5 | 73–82% | 81–93% | 27.4% | 0.92 | 0.05, 0.05, 0.05 | 85.6, 75.2, 81.7 | 1.94 | RS:25, RS:139 |
| RUN-014.0, `TEACHER` row | 72–81% | 88–97% | 22.2% | 0.79 | 0.25, 0.10, 0.15 | Not reported per fold | 0.59 | RS:29, LG:16 |
| RUN-014.1 | 60–70% | 89–98% | 41.5% | 0.97 | 0.05, 0.05, 0.05 | 78.3, 68.9, 93.4 | 1.94 | RS:24, RS:138 |

Alarm share and alarms per normal clip come from scripted normal clips. They must not be reported as false alarms per hour (EN:206).

**CV runs, best-accuracy rule**

| Run | Accuracy (95% interval) | Precision | Recall (95% interval) | F1 | FPR | Control | Alarm share | Alarms per normal clip | Thresholds (folds 0, 1, 2) | Source |
|---|---|---|---|---|---|---|---|---|---|---|
| RUN-013.0 | 73.4% (68–78) | 58.3% | 53.3% (44–63) | 55.7% | 17.5% | 0.54 | 12.2% | 0.51 | 0.40, 0.90, 0.85 | RS:35 |
| RUN-013.1 | 80.2% (76–84) | 67.3% | 72.4% (63–80) | 69.7% | 16.2% | 0.55 | 13.3% | 0.58 | 0.60, 0.60, 0.60 | RS:36 |
| RUN-013.2 | 78.1% (73–82) | 64.3% | 68.6% (59–77) | 66.4% | 17.5% | 0.56 | 15.3% | 0.54 | 0.15, 0.75, 0.85 | RS:37 |
| RUN-013.3 | 79.3% (75–83) | 64.1% | 78.1% (69–85) | 70.4% | 20.1% | 0.62 | 18.0% | 0.62 | 0.25, 0.15, 0.45 | RS:40 |
| RUN-013.4 | 82.6% (78–86) | 72.8% | 71.4% (62–79) | 72.1% | 12.2% | 0.57 | 14.7% | 0.59 | 0.65, 0.50, 0.65 | RS:41 |
| RUN-013.5 | 85.6% (81–89) | 77.1% | 77.1% (68–84) | 77.1% | 10.5% | 0.62 | 12.0% | 0.53 | 0.75, 0.75, 0.60 | RS:39 |
| RUN-014.0, `TEACHER` row | 88.0% (84–91) | 80.4% | 81.9% (73–88) | 81.1% | 9.2% | 0.58 | 5.1% | 0.26 | 0.50, 0.55, 0.55 | RS:43 |
| RUN-014.1 | 80.5% (76–84) | 68.9% | 69.5% (60–78) | 69.2% | 14.4% | 0.52 | 11.4% | 0.48 | 0.40, 0.40, 0.40 | RS:38 |

The AUC difference and interval for every pair of CV runs are in RS:47-84.

**RUN-012 by seed, test set TEST-C (report-only)**

| Seed | Threshold | Accuracy | Recall (95% interval) | FPR (95% interval) | False alarms/h | Control | AUC | Recall v1 / v2 |
|---|---|---|---|---|---|---|---|---|
| 42 | 0.20 | 81.7% | 77.8% (55–91) | 16.7% (8–31) | 355 | 0.64 | 0.87 | 66.7% / 100% |
| 43 | 0.15 | 30.0% | 100.0% (82–100) | 100.0% (92–100) | 130 | 0.50 | 0.62 | 100% / 100% |
| 44 | 0.05 | 61.7% | 94.4% (74–99) | 52.4% (38–67) | 610 | 0.66 | 0.86 | 91.7% / 100% |

Source: VR:76 holds the threshold, true positives, false positives, false alarms per hour and control. VR:75 and VR:82 calculate the percentages from 18 falls and 42 normal clips, and VR:70-72 the intervals. AUC and recall by firmware version are in VR:82.

**Not reported** in the sources cited for these runs:

- **False alarms per hour:** every run except RUN-012. CV leaves the free-move clips out (CV:161-165).
- **p95 inference time:** every run except RUN-012. CV records only a mean per window (CV:490).
- **Any inference time:** RUN-011.0 to 011.2 and RUN-014.0.
- **Precision, F1, FPR and control:** RUN-009 to RUN-011.2. Precision and F1 are derived below.
- **Training time and VRAM:** RUN-009 and RUN-010 were not trained, and no VRAM is given for RUN-009 to RUN-011.2.

**Derived precision and F1.** The confusion counts follow from the rounded accuracy and recall and the known class sizes: 18 falls and 42 normal clips in validation (VR:23). Only one set of counts fits each row.

| Run | TP / FP / FN / TN | Precision = TP / (TP + FP) | F1 = 2TP / (2TP + FP + FN) |
|---|---|---|---|
| RUN-009 | 18 / 42 / 0 / 0 | 30.0% | 46.2% |
| RUN-010 | 18 / 40 / 0 / 2 | 31.0% | 47.4% |
| RUN-011.0 | 16 / 9 / 2 / 33 | 64.0% | 74.4% |
| RUN-011.1 | 17 / 22 / 1 / 20 | 43.6% | 59.6% |
| RUN-011.2 | 18 / 28 / 0 / 14 | 39.1% | 56.2% |

### 2.2 The five gates (`ai/training_nitro/vlm_cv.py:699-708`)

A CV run must pass all five before the final model is trained. They were written for CV with the "recall ≥ 95% first" threshold rule (CV:701, EN:205). Values for RUN-009 to RUN-012 are for reference only.

| Run | Mean AUC ≥ 0.93 | Worst fold AUC ≥ 0.90 | Accuracy ≥ 88% | Recall ≥ 95% | Control ≤ 0.60 |
|---|---|---|---|---|---|
| RUN-009 | Not reported (one AUC, no folds: 0.63) | Not reported | Fail (30.0%) | Pass (100.0%), because it calls every clip a fall | Not reported |
| RUN-010 | Not reported (one AUC, no folds: 0.45) | Not reported | Fail (33.3%) | Pass (100.0%), because it calls 58 of 60 clips a fall | Not reported |
| RUN-011.0 | Not reported (one AUC, no folds: 0.85) | Not reported | Fail (81.7%) | Fail (88.9%) | Not reported |
| RUN-011.1 | Not reported (one AUC, no folds: 0.80) | Not reported | Fail (61.7%) | Fail (94.4%) | Not reported |
| RUN-011.2 | Not reported (one AUC, no folds: 0.85) | Not reported | Fail (53.3%) | Pass (100.0%), with 28 false alarms on 42 normal clips | Not reported |
| RUN-012 | Not reported (no folds; AUC by seed 0.87, 0.62, 0.86, VR:82) | Not reported | Fail (57.8%) | Fail (90.7%) | Pass (0.60), helped by seed 43, which alarms on every clip (VR:83, VR:94) |
| RUN-013.0 | Fail (0.812) | Fail (0.744) | Fail (63.5%) | Fail (94.3%) | Fail (0.62) |
| RUN-013.1 | Fail (0.849) | Fail (0.793) | Fail (72.5%) | Fail (88.6%) | Fail (0.65) |
| **RUN-013.2** | **Fail (0.880)** | **Fail (0.844)** | **Fail (75.7%)** | **Fail (83.8%)** | **Fail (0.62)** |
| RUN-013.3 | Fail (0.869) | Fail (0.789) | Fail (79.9%) | Fail (87.6%) | Fail (0.67) |
| RUN-013.4 | Fail (0.884) | Fail (0.797) | Fail (76.0%) | Fail (93.3%) | Fail (0.62) |
| **RUN-013.5** | **Fail (0.883)** | **Fail (0.793)** | **Fail (77.8%)** | **Fail (88.6%)** | **Fail (0.67)** |
| RUN-014.0, `TEACHER` row (not a VLM; reference only) | Pass (0.931) | Fail (0.899) | Fail (76.9%) | Fail (94.3%) | Fail (0.70) |
| RUN-014.1 | Fail (0.864) | Fail (0.829) | Fail (65.3%) | Pass (95.2%), with 111 false alarms on 229 normal clips | Fail (0.67) |

The RUN-013 and RUN-014.1 verdicts are the script's own (RS:88-129). The script gives no verdict for `TEACHER` (CV:771), so that row is derived here from RS:15 and RS:29. The teacher check's own AUC of 0.908 (KD:43) would fail the first gate. The 111 false alarms are 48.5% of 229 (RS:24).

### 2.3 What to learn from the runs

- **Training the image encoder with the language model helps.** A2 beats A0 by 0.068 AUC with seed 42 and 0.071 with seed 43, and both intervals are above 0 (RS:50, RS:52).
- **More changes to the model have not helped.** 128-pixel frames, linear-attention LoRA and teaching by R(2+1)D show no clear gain over A2 (RS:64, RS:66, RS:67).
- **Averaging helps a little.** A2 + A3 gives 0.892, which is 0.012 above A2 (interval 0.001 to 0.024) and still below 0.93 (MP:79).
- **Data quality matters.** Without the falls that carry a weak-movement warning, the AUC of A2 goes from 0.880 to 0.911 (TL:103). This is a diagnosis, not a model result.
- **A2 does better on firmware v2:** 0.956 on 110 clips against 0.858 on 224 v1 clips (MP:76). The v2 clips come only from p01 and p02 on channel 6 (MP:80).

### 2.4 RUN-013.5: how much does A2 vary between seeds?

**The average hardly changes, but single folds and single clips do.** Both runs use the same 334 clips, folds and settings.

| A2, 112 pixels, 334 clips | Seed 42 (RUN-013.2) | Seed 43 (RUN-013.5) | Seed 43 minus seed 42 |
|---|---|---|---|
| Mean AUC | 0.880 | 0.883 | +0.003, interval −0.029 to +0.031: not clear (RS:65) |
| AUC, fold 0 | 0.859 | 0.892 | +0.033 |
| AUC, fold 1 | 0.938 | 0.963 | +0.025 |
| AUC, fold 2 (the worst fold) | 0.844 | 0.793 | **−0.051** |
| Accuracy | 75.7% | 77.8% | +2.1 points |
| Precision | 57.9% | 60.0% | +2.1 points |
| Recall | 83.8% | 88.6% | +4.8 points |
| F1 | 68.5% | 71.5% | +3.0 points |
| FPR | 27.9% | 27.1% | −0.8 points |
| Control | 0.62 | 0.67 | +0.05 |
| Accuracy, best-accuracy rule | 78.1% | 85.6% | **+7.5 points** |

Sources: RS:9 and RS:11, RS:23 and RS:25, RS:37 and RS:39. Differences are derived from these rounded values.

- **Clip decisions:** 39 of 334 (11.7%) differ between the seeds with the "recall ≥ 95% first" rule, and 47 (14.1%) with the best-accuracy rule. Derived by PN:25-38 from the `p_fall` column of the six score files listed under Sources, rows with `part` = `val`. Each fold uses its own threshold (CV:613-620).
- **What still holds:** A2 is clearly better than A0 and A1 with both seeds (RS:50, RS:52, RS:57, RS:59), and fails all five gates with both.
- **What no longer holds:** one reason for choosing A2 over A3 was its better worst fold, 0.844 against 0.797 (TL:102). With seed 43 it is 0.793, so that advantage is not reliable. A2 stays the setup for experiment 1 because it now has two baseline runs.
- **Averaging the two seeds:** AUC 0.895 (0.896, 0.954, 0.836), which is 0.015 above seed 42 (interval −0.0001 to +0.030, not clear). Accuracy is 76.3%, recall 86.7% and control 0.65, so all five gates still fail. Derived by PN:118-126 from the same six files: `p_fall` is averaged per window (PN:38), scored with `summarise` (CV:630) and compared with seed 42 by `bootstrap_difference` (CV:669).
- **Limit:** two seeds show that variation exists, but are too few to estimate its size well. RUN-012 varied far more (81.7%, 30.0% and 61.7%, MP:64), but used early stopping, which CV has removed (CV:50).

**Rules changed because of this:** the meaning of "clear" and the baseline for old clips (4.3), the decision table (4.4), the timetable and go/no-go (6.1, 6.2) and the fallback (6.3).

## 3. The 24 December data (without `_discarded`)

### 3.1 Clips

| Person | train_val clips (falls) | test clips (falls) | All clips (falls) | Rows in MF |
|---|---|---|---|---|
| p01 | 0 (0) | 15 (5) | 15 (5) | 68-83 |
| p02 | 0 (0) | 15 (5) | 15 (5) | 84-99 |
| p03 | 20 (6) | 15 (5) | 35 (11) | 136-171 |
| p04 | 20 (6) | 15 (5) | 35 (11) | 100-135 |
| p05 | 50 (15) | 15 (5) | 65 (20) | 2-67 |
| **Total** | **90 (27)** | **75 (25)** | **165 (52)** | 2-171 |

Counted from the columns `volunteer`, `label` and `note` of MF, leaving out the five `baseline` rows. The `note` value in each clip's JSON file agrees for all 165 clips. MP:34-40 gives the same totals. p01 and p02 have no new training clips, and p05 has no older action clips (OV:65-73).

### 3.2 Three known problems

**1. Weak movement in the falls**

- 41 of the 52 new falls (79%) carry the recorder's warning that almost no movement is visible. Earlier sessions had 9 of 35, 33 of 45 and 14 of 40 (MP:45).
- The recorder warns when movement after the cue is less than twice the movement before it (MP:46).
- In the training part, 23 of 27 falls carry it: p03 5 of 6, p04 3 of 6, p05 15 of 15. Counted from `quality.warnings` in the JSON files under `dataset-v2-extra/2026-12-24/`; MP:111 also gives 23.

**2. The Wi-Fi channel changed from 6 to 11**

- All earlier sessions used channel 6 (MP:48). Every 24 December recording has `device.ch` = 11.
- The change came together with weaker movement, but no test shows that it is the cause (MP:48).

**3. A score that is too high before any movement**

- A model reached **AUC 0.762** using only the 3 seconds before the cue, where about 0.50 is expected (MP:49, MP:84).
- **Model:** Extra Trees, averaged over 8 seeds, on reduced DAPD images (MP:85). It is **not the VLM**.
- **Data:** trained and scored by 3-fold CV on the pre-cue windows of the 90 new train_val clips (AN `exp2.py:3`, `exp2.py:6-7`, `exp2.py:14`, `exp2.py:28`).
- **Likely reason:** falls were recorded in blocks (MP:49). In the `recorded_at` order of MF, p03 and p04 each have 6 falls and then 14 normal training clips. A model can learn the time of recording instead of the fall.
- **Not the same as the control gate.** That gate is a balanced accuracy at the alarm threshold (CV:662). On the 334 older clips A2 has 0.62 with seed 42 and 0.67 with seed 43 (RS:23, RS:25). The VLM's control value on the new clips is not known.

### 3.3 Where the sources disagree

| Subject | Values | Explanation |
|---|---|---|
| Size of the 24 December set | 170 (OV:14-18) or 165 (MP:34) | 170 includes five empty-room baselines |
| Falls of p05 | 22 (OV:36) or 20 (OV:18, MF) | 22 includes two discarded falls |
| Test clips | `test_only` is false for every clip (OV:14-18) and `train` is true, but `note` says `test` for 75 | **Only `note` marks the test clips** |
| Older action clips | 394 (VR:23) or 391 (MP:34) | The newest folder discards five p02 falls that DS-004 uses (DC:8), and keeps two that DS-004 leaves out (trials 24 and 25, TN:44) |
| Total after the new session | 559 planned (PD:25) or 556 (MP:34) | The same p02 falls: 394 - 5 + 2 = 391 |
| Older falls with the warning | 55 of 105 (TL:68) or 56 of 120 (sum of MP:45) | 105 is train + val of DS-004; 120 is every older fall kept in the newest folder |
| Clear and weak falls for A2 | 50 / 50 / 5 unknown (MP:76-77) or 50 / 55 (TL:68) | The five unknown are consistent with the five falls discarded in the newest folder. All five carry the warning |
| Clips with more than 1% signal loss | 31 of 130 and 1 of 165 (MP:38), or 34 of 134 and 1 of 170 (DC:45) | The second pair includes baseline and free-move recordings |
| RUN-013.5 | "Result file not received" (MP:71) or finished on 24 December at 17:55 (LG:30) | MP was written without the file. RS is used here |
| Teacher method | Stopped on 23 December (TL:97), later trained as RUN-014.1 (MP:70) | The teacher check was changed after its result was seen (KD:34-46) |

### 3.4 Rule for the 75 test clips

The 75 clips stay closed until all five gates in CV:699-708 pass. Until then:

- No model scores them, and no DAPD image is built from them.
- Data checks, clip review and threshold selection use only the 90 train_val clips and the older clips.
- Work already done used only recording metadata of these clips: the split and warning counts here, and recording-quality values in the 24 December report (MP:40, AN `feat.py:23`). MP:47 compares p01 and p02, whose new clips are all test clips. No decision in this plan uses that comparison.

## 4. Actions and the first experiment

### 4.1 Ranked actions

| Rank | Action | Evidence | When |
|---|---|---|---|
| 1 | Fix the data code and keep the 75 clips out | The current rule puts 33 of them (10 + 23) in train or validation (section 5.1) | Before any training |
| 2 | **Experiment 1:** retrain A2 with the 90 new clips | A small non-VLM model trained on old data only reached AUC 0.718 on the new clips, and 0.929 with new data added (MP:84). Caution: the 0.762 pre-cue score shows part of that may be a shortcut | 26 December |
| 3 | Review the 23 flagged training falls and the channel change | AUC rises from 0.880 to 0.911 without flagged falls (TL:103); channel 6 became 11 (MP:48) | 26 December, no GPU; does not change experiment 1 |
| 4 | Train A3 on the same data and average it with A2 | +0.012 AUC (MP:79). Averaging two A2 seeds gives a similar +0.015, not clear (section 2.4) | Only if section 4.4 leads there |
| 5 | Record again: falls and normal actions in mixed order, one channel, plus free movement | Block order and pre-cue score (MP:49); no free_move on 24 December (OV:37) | After 27 December |
| 6 | Pre-train the image encoder on DapFall, or try Qwen3.5-2B | Proposed in EN:234; no result in this project yet | After 27 December |

**Not recommended now:** more teaching by R(2+1)D, 128-pixel frames or small setting changes. None showed a clear gain (MP:56, MP:68, MP:70).

### 4.2 Experiment 1: fixed setup

**Question:** does adding the 90 new clips improve A2 on new recordings without harming the older ones?

| Item | Fixed value | Source |
|---|---|---|
| Model | `Qwen/Qwen3.5-0.8B`, arm A2 | CV:46, CV:805 |
| LoRA | Rank 16, alpha 32, dropout 0.05 | CV:51-53 |
| Training | AdamW, learning rate 1e-4, weight decay 1e-4, 20 warm-up steps then cosine decay, batch 1 × 8 accumulation | CV:54-57, CV:312 |
| Epochs | 5, no early stopping | CV:50 |
| Images | 8 frames of 112 pixels as one 2 × 4 image | CV:803, EN:59 |
| Windows | Variant D | TN:78 |
| Seed | 42 for jobs A and B; 43 for the confirmation run B43 only | CV:804 |

| Job | Trains on | Scores | Estimated Nitro time |
|---|---|---|---|
| **B (first)** | 3-fold CV on 424 clips: 334 older + 90 new (132 falls, 292 normal) | Each of the 424 clips once, by a model that did not see it | **4.0–5.1 h** |
| **A (second)** | The 334 older clips (105 falls, 229 normal), one model | The 90 new train_val clips only (27 falls, 63 normal) | **1.6–2.0 h** |
| **Total for experiment 1** | | | **5.5–7.1 h** |
| **B43 (only if decision row 3 applies)** | As job B, seed 43 | As job B | **4.0–5.1 h** |

- **Source of the time:** RUN-013.2 took 59.2 + 62.9 + 65.9 = 188.0 min (RS:137) and RUN-013.5 took 85.6 + 75.2 + 81.7 = 242.5 min (RS:139). Both had 5 × (825 + 879 + 930) = 13,170 training windows (line 24 of each run's `fold0.json` to `fold2.json`), so they needed 0.86 and 1.10 s per window, scoring included.
- **Training windows per epoch:** each training fall gives 6 windows (3 starts × 2 copies, TN:53, TN:90) and each normal clip gives 3 (TN:78). The folds come from `assign_folds` (CV:168-177):

| Fold held out | Held-out falls | Held-out normal | Training falls (132 − held out) | Training normal (292 − held out) | Windows = falls × 6 + normal × 3 |
|---|---|---|---|---|---|
| 0 | 46 | 116 | 86 | 176 | 1,044 |
| 1 | 46 | 94 | 86 | 198 | 1,110 |
| 2 | 40 | 82 | 92 | 210 | 1,182 |

- **Source of these counts:** PN:45-54, from the 334 clips in the `A2_112px_s42` score files and the 90 `train_val` rows of MF. For the older clips alone, the same calculation gives 825, 879 and 930, the values recorded in the runs.
- **Calculation:** B has 5 × (1,044 + 1,110 + 1,182) = 16,680 training windows. A has 5 × (105 × 6 + 229 × 3) = 5 × 1,317 = 6,585. At 0.86 and 1.10 s, that is 4.0–5.1 h and 1.6–2.0 h. The 24 December report gives almost the same: 4–5 h and 1.5–2 h (MP:103).
- **The same job can be 29% slower** (242.5 / 188.0). The reason is not recorded, so the timetable uses the slower speed.
- **No clip is removed**, including the flagged falls. Removing clips after a review would change the experiment.

### 4.3 Measurements and what "clear" means

All of these are fixed now, before training.

| Name | Definition |
|---|---|
| **Gates** | The five conditions of CV:699-708 on job B, all 424 held-out clips, "recall ≥ 95% first" rule. Each fold's threshold comes from the other two folds (CV:613-620) |
| **Gain on new clips** | Mean fold AUC of B minus A on the 90 new clips, same folds for both |
| **Change on old clips** | Mean fold AUC of B on the 334 older clips, minus RUN-013.2 and, separately, minus RUN-013.5. Same folds for all |
| **Control on new clips** | Balanced accuracy on the 0–3 s windows of the 90 new clips, with job B's thresholds |

The interval is the 95% bootstrap interval from `bootstrap_difference` with its defaults: 2,000 repeats, seed 0 (CV:669, CV:768). It covers the choice of clips but not the choice of seed, so a second condition covers the seed:

| Result | Conditions, all required |
|---|---|
| **New clips clearly better** | The lower end of the interval is above 0, **and** the gain is more than 0.051 |
| **Old clips clearly worse** | The upper end of the interval is below 0 against RUN-013.2 **and** against RUN-013.5 |

- **Why 0.051:** it is the largest change in any fold when only the seed of A2 changed (section 2.4). A smaller gain could come from the seed alone.
- **Is it too strict?** The small non-VLM model gained 0.208 from the new data (MP:87), about four times this margin.
- **Limits:** the margin is a judgement based on two seeds and on the older clips. Each fold has only 9 new falls, so the seed may matter more there, and a small gain will probably not be clear.

### 4.4 Decision table

Read from the top and stop at the first row that matches. The last row catches everything else, so every result leads to exactly one next step.

| # | Result | Only next step |
|---|---|---|
| 1 | A job is incomplete, or a check in section 5.3 fails | Correct the fault and run that job again. Read no result until it is valid |
| 2 | Control on new clips > 0.60 in job B or B43 (even if all five gates pass) | Do not train the final model. Record new clips in mixed order, because the model recognises the session |
| 3 | All five gates pass on job B, and B43 has not been run | Run B43, then read this table again from the top |
| 4 | All five gates pass on job B **and** on B43 | Train the final A2 on the 424 clips with seeds 42, 43 and 44, then open the 75 test clips once |
| 5 | All five gates pass on job B but not on B43 | Do not train the final model: the pass depends on the seed. Train A3 on the same 424 clips and folds, average it with both A2 seeds, and check the gates again |
| 6 | Old clips are clearly worse | Do not mix the sessions. Record a short paired set on channels 6 and 11 to find the cause |
| 7 | New clips are clearly better **and** mean AUC on 424 clips ≥ 0.90 | Train A3 on the same 424 clips and folds, average it with A2, and check the gates again |
| 8 | New clips are clearly better **and** mean AUC on 424 clips < 0.90 | Pre-train the image encoder on DapFall and repeat job B |
| 9 | Anything else (the gain on new clips is not clear, or is negative) | Stop training. Review the flagged falls and record weak ones again |

Rows 6–9 use job B with seed 42 only. Rows 2, 3 and 5–9 all keep the 75 clips closed. For the 27 December deadline, rows 2 and 5–9 lead to the fallback in section 6.3; the next step in the table is work for later.

**Why two seeds before a "go":** the test clips can be opened only once. Between seeds 42 and 43, the worst fold moved by 0.051, recall by 4.8 points and control by 0.05, so one seed could pass or fail a gate by chance.

## 5. Code changes needed before training

None of these changes is made yet. This task delivers the plan and PN, which only recalculates its numbers.

### 5.1 Why the current code is unsafe

PN runs the project's own `collect_takes` (TN:168), `assign_split` (TN:201) and `assign_folds` (CV:168) on the JSON metadata only. The inputs and the command are in section 1. The older data gives 274 / 60 / 60 clips and the documented fold hash `0892ab66e0ae13ba` (KD:184), so the check matches the real setup (PN:138-140).

| How the new folders are added | Duplicate clip IDs | Older clips that change split | Where the 75 test clips go |
|---|---|---|---|
| As version `v2`, no other change | 28 | 38 | 10 train, 23 validation, 42 test |
| As a new version `v2x`, no other change | 0 | 0 | 32 train, 23 validation, 20 test |
| **As `v2x`, with the `note` rule below** | **0** | **0** | **Never loaded** |

**How each column is calculated** (PN:93-104, printed by PN:141-143):

- **Loading:** PN:65-90 adds `p01` to `p05` of 24 December to the seven older folders and splits all clips together. The `note` rule is PN:85-88, the same as changes 2 and 3.
- **Duplicate clip IDs:** clips whose `take_id` already occurred (PN:101). `v2` repeats IDs because p01 and p02 have the same trial numbers in both sessions.
- **Older clips that change split:** older clips whose split differs from the split without the new folders (PN:98).
- **Test clips:** the split given to the clips with `note` = `test` (PN:99, PN:103). 10 + 23 + 42 = 75 and 32 + 23 + 20 = 75. In train or validation: 10 + 23 = **33** as `v2`, and 32 + 23 = 55 as `v2x` without the `note` rule.

With the `note` rule, the split is 364 / 60 / 60. Training has 114 falls and 250 normal clips, so 1,434 windows per epoch (PN:145-152). The fold hash is the one in section 5.3.

Run PN for the first two rows before changes 2 and 3 are made. After them, `collect_takes` itself drops the test clips of `v2x`.

### 5.2 Changes

| # | File and line | Now | Required change |
|---|---|---|---|
| 1 | TN:39-47 `DATASETS` | Seven older folders | Add `("v2x", "p03", r"dataset-v2-extra\2026-12-24\p03", None)` and the same for p04 and p05. Also add p01 and p02, so the exclusion rule is tested on them. Keep the seven older lines and folders as they are: the newest layout discards five clips of DS-004 (section 3.3) |
| 2 | TN:173-197 `collect_takes` | Ignores `note`. All 75 test clips have `train: true`, so they pass TN:196 | For `v2x`: skip a clip when `note` is `test`, accept `train_val`, and stop with an error on any other value. Skipping here means no image, training or scoring |
| 3 | TN:201-214 `assign_split` | Splits every clip 70/15/15 | Give each `v2x` clip a fixed split of `train` and leave it out of `main` (TN:207), as is already done for `extra` clips. The older rows then keep their split |
| 4 | TN:299-303 `load_or_build` and CV:823 | Reuses the cache `full_long_D` without checking the dataset; `vlm_cv.py` always passes `rebuild=False` | Store the list of clip IDs with the cache and stop when it differs. Also use a new `FW_WORK_DIR` (TN:33) |
| 5 | CV:417-418 and CV:439-441 | The run name has no dataset, so the new run would be skipped as "already done" if the old results are in the folder | Add a dataset ID to the run name and to the checkpoint key (CV:459-465) |
| 6 | VD:25-32 | 1,083 windows per epoch; 274 / 60 / 60 clips | `train_per_epoch` 1,434 = 114 falls × 6 + 250 normal × 3. `EXPECTED_TAKES` train 364, val 60, test 60. The older test set stays the same, so `val`, `test`, `control` (60 each) and `long_normal` (294) do not change. No test depends on the old value: `ai/tests/test_plan_numbers.py:14-17` checks fixed counts (1,083 and 1,434), not `EXPECTED` |
| 7 | VD:246 | 522 fall items | 684 = 114 × 3 windows × 2 copies |
| 8 | VD:268 | 18 falls in 60 test windows | Keep 18. It refers to the older test set and must fail if new test clips get in |
| 9 | CV:824-830 `load_data` | Expects 334 clips; the error names DS-004 | The sum of `EXPECTED_TAKES` becomes 364 + 60 = 424. Change the message and the docstring (CV:818), and stop if any 24 December test clip is present |
| 10 | CV:180-191 `fold_parts`, CV:800-814 options | Can only train on "all folds except k" | Add job A: train on every older clip, score the new clips, and write them with the same folds as job B |
| 11 | CV:728-794 `write_report` | Compares whole runs only | Add the gain on new clips with the 0.051 margin, the change on old clips against both RUN-013.2 and RUN-013.5, and the control on new clips (section 4.3). Read the two older runs from a copy of the old results folder, because change 4 uses a new work folder |
| 12 | `ai/training_nitro/dataset_manifest.json` | No 24 December files | Create it again with `prepare_dataset.py --make-zip` on the owner's computer, so the Nitro copy can be verified |
| 13 | VD:46-47, VT:56, VT:210, VT:239-253, VT:314-320 | The final mode trains on `parts["train"]` only, which would be 364 of the 424 clips. It uses the 60 older validation clips to stop early and pick the best epoch. It trains language LoRA only, and scores the older test and free-move clips | Only needed after a "go": a new final mode, described below |

**Change 13, the final mode.** It must do all of the following:

1. **Train on all 424 clips:** the 364 `train` clips **and** the 60 older `val` clips. Add the mode to `vlm_cv.py`, where `keep_train_val` (CV:161-165) already loads both, and call `fold_parts` (CV:180-191) with no fold held out. Every clip is then in `parts["train"]`.
2. **Check the size before training:** stop unless there are 424 clips (132 falls, 292 normal) and 132 × 6 + 292 × 3 = 1,668 windows per epoch. The 1,434 of change 6 is for the 364-clip split and does not apply here.
3. **Use no validation set:** 5 fixed epochs with the last weights kept, A2 and the settings of section 4.2. Skip the held-out AUC (CV:399-402), because no clip is held out. The threshold comes from job B and B43, as described below.
4. **Save the weights of each seed.** `run_fold` deletes its checkpoint at the end (CV:532).
5. **Open the 75 clips last:** load them with a separate function, because change 2 keeps them out of `collect_takes`. Call it only when job B and B43 have both passed the gates, all three seeds are trained and the threshold is written down. Keep the ledger, so each seed scores them once (VT:261-272).
6. **Time the model:** keep the 30 timed runs, so that A2 gets a median and p95 inference time (VT:332-339, VT:353-354).

**For the final model:** choose the threshold with `choose_threshold` (TN:646) on the 424 held-out scores, averaged over job B and B43, and write it down before the test clips are opened. Apply it to the mean score of the three seeds.

**Tests to add in `ai/tests/`:**

- The 75 test clips never appear in `collect_takes`, and an unknown `note` stops the run.
- Older clips keep their split and fold when `v2x` clips are added.
- Clip IDs are unique.
- An old cache or an old result folder is not reused.
- Job A trains on no new clip.
- The final mode trains on all 424 clips, including the 60 older validation clips, and on none of the 75 test clips.
- The final mode refuses to load the 75 clips when a gate has failed or a seed is not trained.

### 5.3 Checks before the Nitro starts

1. `python -m pytest ai/tests` passes. Changes 1–3, 6 and 7 were tried in a temporary copy, since removed: 61 passed and 4 skipped, the same as without them. Two tests in `test_alerts.py` could not run in either case, because they need a local network port that was not allowed here.
2. `python vlm_data.py --preflight --variant D` reports 364 / 60 / 60 clips and 1,434 windows per epoch.
3. `vlm_cv.py` prints 424 clips and the fold hash `cf85361b892ddbd2`. PN:54 calculates this value with version name `v2x` (PN:62); another name gives another hash.
4. The older clips on their own still give the fold hash `0892ab66e0ae13ba`.
5. The smoke test prints `SMOKE OK` and a time estimate. The stage 1 smoke test estimated about 1.6 times the real time (LG:14), so plan with the times in section 4.2. If the estimate for job B is above 8.2 h (1.6 × 5.1 h), find the cause before starting.

## 6. Order of work, 25 to 27 December

### 6.1 Timetable

| Date and time | Work | Nitro time |
|---|---|---|
| 25 December | Already past when this plan was written. There is no record here of a Nitro job on that day | None recorded |
| 26 December, until 16:00 | Approve this plan. Make code changes 1–12 and their tests | None |
| 26 December, in parallel | Review the 23 flagged training falls; ask what changed the channel | None |
| 26 December, 16:00–18:00 | Copy the data, then run the checks in section 5.3 | The cache takes "a few minutes" (TN:307); smoke-test time is not known |
| 26 December, 18:00–23:10 | **Job B** | 4.0–5.1 h (section 4.2) |
| 26 December, 23:10 – 27 December, 01:15 | **Job A** | 1.6–2.0 h (section 4.2) |
| 27 December, 01:15–06:25 | **B43**, only if decision row 3 applies. Otherwise spare time | 4.0–5.1 h (section 4.2) |
| 27 December, 06:25–08:00 | Spare time. Code change 13 must be ready by 08:00 | None planned |
| **27 December, 08:00** | **Go/no-go** | None |
| 27 December, 08:30–16:30 (go only) | Final A2 on all 424 clips with seeds 42, 43 and 44 | 6–8 h (MP:111). Check: 3 seeds × 5 epochs × 1,668 windows = 25,020, at 0.86–1.10 s = 6.0–7.6 h |
| 27 December, 16:30–20:00 | Go: score the 75 clips once and report. No-go: write the fallback report | Scoring time is not known, but is short: 75 clips at about 0.2 s per window (VR:90) |

**It fits, with little room.** Planned Nitro time is 5.5–7.1 h for experiment 1, or about 15.5–20.2 h with B43 and the final training.

- **Latest start for a possible "go": 26 December, 19:40.** Jobs B, A and B43 need up to 12.3 h before 08:00.
- **Latest start for experiment 1 alone: 27 December, 00:50.** Between these two times, run jobs B and A as evidence, but use the fallback for the deadline. After 00:50, use the fallback without them.
- **Main risk:** the code changes have to be finished on 26 December.
- **Stops are safe:** a stopped run continues from a checkpoint and loses about 2 minutes (CV:11-12).

### 6.2 Go/no-go: 27 December, 08:00

**Go** only if all of these are true:

1. Jobs A, B and B43 are complete and the checks in section 5.3 passed.
2. All five gates pass on job B and on B43, each on its own: mean AUC ≥ 0.93, worst fold AUC ≥ 0.90, accuracy ≥ 88% (at least 374 of 424 clips), recall ≥ 95% (at least 126 of 132 falls), control ≤ 0.60.
3. Control on the new clips is ≤ 0.60 in both.
4. Code change 13 is ready and tested.

**No-go** in every other case. If the final training has not finished all three seeds by 20:00 on 27 December, the test clips also stay closed.

After a "go", the target needs at least 64 of 75 correct: 64 / 75 = 85.3% (MP:91). The 95% Wilson interval for 64 of 75 is 75.6–91.6% (formula VM:29-37), so one pass would still leave real uncertainty.

### 6.3 Fallback

| Case | What to report | Set |
|---|---|---|
| The gates do not pass, or time runs out | **57.8% accuracy, target not met.** RUN-012 stays the only VLM test-set result (VR:66) | TEST-C, 60 older clips, 3 seeds |
| Same case, as supporting evidence | Job B if it is valid (and B43 if it was run); otherwise both A2 seeds: AUC 0.880 and 0.883, accuracy 75.7% and 77.8% (RS:9, RS:11, RS:23, RS:25). Never report only the better seed. Label it "cross-validation, used to choose the method" | 424 or 334 train + val clips |
| Same case, for comparison | R(2+1)D RUN-008: 85.0% accuracy. It is not a VLM (VR:66) | TEST-C, 60 older clips, 3 seeds |
| The gates pass but the VLM is below 85% on the test clips | That accuracy with its confidence interval, target not met. No second attempt on the same clips | 75 new test clips, opened once |

**If the 75 clips stay closed, there is no new test-set accuracy to report.** A cross-validation result, however high, must not be presented as meeting the 85% target (EN:288). This includes the 85.6% of RUN-013.5 (RS:39). Tell the advisors on 27 December which case applies.

## 7. Can each required metric be measured?

The first five metrics have the same limit: a new **test-set** value needs a "go".

| Metric | Data | Calculation | Threshold rule | Measurable now? |
|---|---|---|---|---|
| Accuracy | CV: 424 held-out clips. Test: 75 closed clips | (TP + TN) / all; CV:655, VM:74 | Recall ≥ 95% first, then best accuracy (TN:646-657), from the other folds (CV:613-620) | CV on the 334 older clips: **yes**, done (section 2.1). CV on 424: after job B. New test value: **no**, clips closed |
| Precision | Same | TP / (TP + FP); CV:641, VM:65 | Same | Same |
| Recall | Same; 132 falls in CV, 25 in the test clips | TP / (TP + FN); CV:642, VM:76 | Same | Same |
| F1 | Same | 2TP / (2TP + FP + FN); CV:660, VM:66-70 | Same | Same |
| False alarms per hour | Free-move recordings only | Runs of alarm windows ÷ hours; VM:40-48, VM:88-93 | Same threshold as the final model | **Not for the new conditions**, see below |
| Inference time, mean | The held-out windows of each fold, on the Nitro GPU | Scoring time ÷ number of windows (CV:484-490) | None | **Yes**, job B records it. A2 so far: 202–205 ms with seed 42 and 231–253 ms with seed 43 (RS:137, RS:139) |
| Inference time, median and p95 | One 3 s window, repeated on the Nitro GPU | 30 timed runs after 3 warm-up runs (VT:332-339, VT:353-354) | None | **Not for A2, and not by job B:** `vlm_cv.py` does not run this timing. It needs the final mode (change 13), so a "go". Already measured for RUN-012: median 192–225 ms, p95 224–295 ms (VR:90) |

**What cannot be measured with the current data**

- **False alarms per hour on the 24 December setup.** That session has no free_move recording, kept or discarded (OV:13-18, OV:37). Scripted normal clips must not be used in its place (EN:206).
- **False alarms per hour in general is weak evidence.** The only free-move data is 6 older recordings, 12 minutes in total (VR:54), all on channel 6. RUN-012 already used them (365 per hour, VR:66). CV drops them (CV:161-165), so experiment 1 gives no value. Only a final model could be scored on them, and the result would describe the older setup.
- **New test-set accuracy, precision, recall and F1.** The 75 clips are closed until the gates pass.
- **Median and p95 inference time of A2.** After a "no-go", report the CV mean of A2 and label it as a mean. The median and p95 of RUN-012 belong to a different setup (language LoRA only).
- **Inference time on the serving computer.** No measurement is recorded here. The requirement is ≤ 2 s per image (`docs/PRD.md:148`), and the Nitro value does not prove it for another GPU.
- **Accuracy on a new person or room.** The same people are in training and scoring (EN:74), and every clip is from room A (OV:14-28).
