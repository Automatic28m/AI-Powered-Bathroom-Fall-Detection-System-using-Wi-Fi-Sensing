# คู่มือฝึก DS-005 บนเครื่อง Nitro: Job B, Job A และ seed 43

DS-005 คือชุดข้อมูลเดิม DS-004 รวมกับคลิปฝึกใหม่ 90 คลิปที่บันทึกวันที่ 24 ธันวาคม 2026 คู่มือนี้ใช้ PowerShell และผู้รันคือเจ้าของโครงงาน

| งาน | ฝึกด้วย | วัดผลกับ | ชื่อโฟลเดอร์ผลลัพธ์ |
|---|---|---|---|
| Job B, seed 42 | คลิปเดิมและคลิปใหม่ รวม 424 คลิป | 424 คลิป | `A2_112px_s42_DS-005` |
| Job A, seed 42 | คลิปเดิมเท่านั้น จาก 334 คลิป | คลิปใหม่ 90 คลิป | `A2_112px_s42_DS-005_jobA` |
| Job B, seed 43 | เหมือน Job B | 424 คลิป | `A2_112px_s43_DS-005` |

ทุกงานเป็น cross-validation 3 fold ชุดเดียวกัน แต่ละ fold ฝึกด้วยคลิปที่อยู่นอก fold นั้น Job A จึงต่างจาก Job B เพียงอย่างเดียว คือไม่มีคลิปใหม่ในการฝึก

**ข้อห้าม**

- ห้ามเปิดหรือวัดผลด้วยคลิปทดสอบใหม่ 75 คลิป (`note` เป็น `test`) สคริปต์ข้ามคลิปเหล่านี้ให้เอง
- ห้ามแก้ `note` ในไฟล์ JSON เพื่อให้สคริปต์ผ่าน
- ห้ามรัน `vlm_cv.py` พร้อมกันมากกว่าหนึ่งงาน

## 1. ค่าที่ใช้ในทุกคำสั่ง

วางบล็อกนี้ทุกครั้งที่เปิด PowerShell ใหม่ แก้ `$repo` และ `$py` ให้ตรงกับเครื่อง

```powershell
$repo = "D:\PATH_TO\repo"
$py   = "D:\FallWatch\venv\Scripts\python.exe"
$env:FW_WORK_DIR      = "D:\training_runs"
$env:FW_DATASET_ROOT  = "D:\Classroom\Final-Project\dataset"
$env:HF_HOME          = "D:\training_runs\hf"      # as in RUN-013.5
$env:USE_HUB_KERNELS  = "NO"
$env:PYTHONIOENCODING = "utf-8"
$cv    = "$env:FW_WORK_DIR\vlm_cv"
$cache = "$env:FW_WORK_DIR\cache"
$logs  = "$env:FW_WORK_DIR\vlm_cv_logs"
New-Item -ItemType Directory -Force $logs | Out-Null
Set-Location "$repo\ai\training_nitro"
```

## 2. เพิ่มคลิปใหม่และสร้าง `dataset_manifest.json`

1. ตรวจชุดข้อมูลเดิมกับ manifest เดิม **ก่อน** คัดลอกคลิปใหม่ เพราะ `--make-zip` บันทึกไฟล์ตามที่พบ โดยไม่ตรวจว่าไฟล์เสียหายหรือไม่

   ```powershell
   & $py prepare_dataset.py --check --dest "$env:FW_DATASET_ROOT"
   ```

   ต้องได้ `0 missing, 0 damaged`

2. คัดลอกโฟลเดอร์ `p01` ถึง `p05` ของวันที่ 24 ธันวาคมไปไว้ที่ `$env:FW_DATASET_ROOT\dataset-v2-extra\2026-12-24\` ไม่ต้องคัดลอก `_discarded`

3. ตรวจว่าไฟล์ครบ

   ```powershell
   Get-ChildItem "$env:FW_DATASET_ROOT\dataset-v2-extra\2026-12-24\p0?\*.json" | Group-Object { $_.Directory.Name } | Select-Object Name, Count
   ```

   ต้องได้ p01 16, p02 16, p03 36, p04 36 และ p05 66 ไฟล์ แต่ละคนมีไฟล์ baseline 1 ไฟล์รวมอยู่ด้วย

4. สร้าง manifest และไฟล์ zip

   ```powershell
   & $py prepare_dataset.py --make-zip "D:\dataset_DS-005.zip" --dest "$env:FW_DATASET_ROOT"
   ```

   คำสั่งนี้เขียนทับ `dataset_manifest.json` ใน repo ส่วน zip มีคลิปทดสอบ 75 คลิปอยู่ด้วย จึงห้ามแชร์ให้ผู้ที่ไม่ควรเห็นชุดทดสอบ

5. ตรวจกับ manifest ใหม่

   ```powershell
   & $py prepare_dataset.py --check --dest "$env:FW_DATASET_ROOT"
   git -C $repo diff --stat
   ```

   ต้องได้ `0 missing, 0 damaged, 0 not in the manifest` และมีเพียง `dataset_manifest.json` ที่เปลี่ยน จากนั้น commit ไฟล์นี้ผ่าน PR ตามปกติ

## 3. ย้าย cache เก่า

cache เดิมสร้างจาก DS-004 และไม่มีรายชื่อคลิป สคริปต์จะหยุดหากพบ cache นี้ ให้ย้ายไว้ข้าง ๆ ไม่ต้องลบ

```powershell
if (Test-Path "$cache\full_long_D") { Move-Item "$cache\full_long_D" "$cache\full_long_D_DS-004" }
```

อย่าย้ายโฟลเดอร์ใน `$cv` รายงานต้องใช้ผลเดิมสองชุดนี้

```powershell
Test-Path "$cv\A2_112px_s42\fold2.json", "$cv\A2_112px_s43\fold2.json"   # RUN-013.2, RUN-013.5
```

ต้องได้ `True` ทั้งสองค่า

## 4. ตรวจก่อนฝึก

ทำตามลำดับ หากข้อใดไม่ผ่าน ห้ามเริ่มฝึก

1. ตรวจเครื่อง

   ```powershell
   & $py check_setup.py
   ```

   ต้องได้ `All checks passed`

2. ตรวจคลิป การแบ่งชุด และ fold จาก metadata ใช้เวลาไม่กี่วินาที

   ```powershell
   & $py check_ds005.py
   ```

   ทุกบรรทัดต้องเป็น `[PASS]` โดยเฉพาะค่าเหล่านี้

   | รายการ | ค่าที่ต้องได้ |
   |---|---|
   | `clips per split` | train 364, val 60, test 60 |
   | `sealed test clips loaded` | 0 |
   | `fold hash, all clips` (424 คลิป) | `cf85361b892ddbd2` |
   | `fold hash, older clips` (334 คลิปเดิม) | `0892ab66e0ae13ba` |

3. สร้าง cache ใหม่และนับหน้าต่างข้อมูล

   ```powershell
   & $py check_ds005.py --windows
   ```

   ต้องได้ `[PASS]` ทุกบรรทัด รวมถึง 1434 หน้าต่างต่อ epoch, รายการล้ม 684 และการล้ม 18 รายการในหน้าต่างทดสอบเดิม 60 รายการ

4. ทดสอบระบบทั้งสายกับโมเดลจริง ต้องทำก่อนเริ่มฝึก เพราะเมื่อมีผลบางส่วนแล้วสคริปต์จะข้ามขั้นนี้

   ```powershell
   & $py -u vlm_cv.py --smoke --arms A2 --size 112 --seed 42 --job B
   & $py -u vlm_cv.py --smoke --arms A2 --size 112 --seed 42 --job A
   ```

   ต้องได้ `checkpoint saved and read back` และ `SMOKE OK` ทั้งสองครั้ง บรรทัด `SMOKE OK` บอกเวลาฝึกโดยประมาณ ก่อนหน้านั้นต้องมี `424 takes, fold hash cf85361b892ddbd2` และ `334 older takes alone, fold hash 0892ab66e0ae13ba`

## 5. ฝึก

รันทีละงานตามลำดับนี้ หากหยุดกลางทาง ให้รันคำสั่งเดิมซ้ำ สคริปต์จะทำต่อจาก checkpoint ล่าสุด

1. Job B

   ```powershell
   & $py -u vlm_cv.py --arms A2 --size 112 --seed 42 --job B 2>&1 | Tee-Object -Append -FilePath "$logs\ds005_jobB_s42.log"
   ```

2. Job A

   ```powershell
   & $py -u vlm_cv.py --arms A2 --size 112 --seed 42 --job A 2>&1 | Tee-Object -Append -FilePath "$logs\ds005_jobA_s42.log"
   ```

3. Job B ด้วย seed 43

   ```powershell
   & $py -u vlm_cv.py --arms A2 --size 112 --seed 43 --job B 2>&1 | Tee-Object -Append -FilePath "$logs\ds005_jobB_s43.log"
   ```

รายงานเทียบ Job B กับ Job A ที่ใช้ seed เดียวกันเท่านั้น แถว Job B − Job A ของ seed 43 จึงเป็น `not available` ถ้าต้องการค่านี้ ให้รันคำสั่งข้อ 2 โดยเปลี่ยนเป็น `--seed 43` ไม่บังคับ

## 6. สร้างรายงานและอ่านผล

```powershell
& $py -u vlm_cv.py --report 2>&1 | Tee-Object -FilePath "$logs\ds005_report.log"
```

ดูตาราง `New clips of 24 December` ใน `$cv\report.md` และส่งกลับ `$cv\vlm_cv_results.zip`

| แถว | ความหมาย | เกณฑ์ |
|---|---|---|
| `AUC on new clips, Job B - Job A` | คลิปใหม่ช่วยให้โมเดลดีขึ้นกับคลิปใหม่หรือไม่ | ผ่านเมื่อมากกว่า 0.051 |
| `AUC on older clips, Job B - RUN-013.2` และ `RUN-013.5` | ผลกับคลิปเดิมเปลี่ยนไปเท่าใด | ไม่มีเกณฑ์ ให้ดูช่วง 95% |
| `Control on new clips, Job B` | โมเดลเดาคำตอบได้ก่อนเริ่มทำท่าหรือไม่ (0.50 คือเดาสุ่ม) | ผ่านเมื่อไม่เกิน 0.60 |

`not available` แปลว่ายังไม่มีผลของงานที่ต้องใช้ ไม่ได้แปลว่าไม่ผ่าน

## 7. เมื่อสคริปต์หยุด

| ข้อความ | สิ่งที่ต้องทำ |
|---|---|
| `the note is ..., expected 'test' or 'train_val'` | ตรวจไฟล์ที่ระบุกับบันทึกการเก็บข้อมูล ห้ามเดาค่า |
| `The cache has no clip_ids.json` หรือ `The cache holds other clips` | ย้าย cache ตามหัวข้อ 3 แล้วรันใหม่ ถ้าชื่อปลายทางมีอยู่แล้ว ให้ใช้ชื่ออื่น |
| `takes instead of 424` | รัน `check_ds005.py` หาก metadata ผ่าน ให้ดูบรรทัด `skipped` ตอนสร้าง cache |
| `test clips of 24 December were loaded` | หยุดและรายงาน ห้ามฝึกต่อ |
| `was made with other settings` | หยุดและรายงาน ห้ามลบ checkpoint |
| `out of memory` | ปิดโปรแกรมที่ใช้ GPU แล้วรันคำสั่งเดิม |

## 8. สถานะการตรวจสอบคู่มือ

- ตัวเลือกของ `vlm_cv.py` ในคู่มือนี้มีการทดสอบเทียบกับ parser ใน `ai/tests/test_vlm_cv_jobs.py`
- คำสั่ง PowerShell ยังไม่เคยรันบน Windows จริง
