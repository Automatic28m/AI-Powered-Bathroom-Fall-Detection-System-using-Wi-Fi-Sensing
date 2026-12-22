# คู่มือปฏิบัติงานสำหรับ AI agent: ฝึก VLM ระยะที่ 1 บนเครื่อง Nitro

คู่มือนี้เขียนให้ AI agent ที่ทำงานบนเครื่อง Acer Nitro (Windows 11, PowerShell) อ่านแล้วรับงานต่อได้ทันที โดยไม่ต้องมีบริบทจากการสนทนาก่อนหน้า เหตุผลของการทดลอง ตัวชี้วัด และเกณฑ์ตัดสินใจอยู่ใน `VLM_ENCODER_EXPERIMENT.md`

## 1. ภารกิจ

| รายการ | รายละเอียด |
|---|---|
| เป้าหมาย | รันการทดลองระยะที่ 1 ให้ครบ คือ LINEAR, A0, A1 และ A2 กลุ่มละ 3 fold |
| งานเสร็จเมื่อ | มีไฟล์ `fold0.json` ถึง `fold2.json` ครบทั้ง A0, A1 และ A2 (รวม 9 ไฟล์) และมี `vlm_cv_results.zip` |
| สิ่งที่ต้องส่งมอบ | `D:\training_runs\vlm_cv\vlm_cv_results.zip` และรายงานตามหัวข้อ 8 |
| นอกขอบเขต | การเลือกกลุ่ม ระยะที่ 2 การฝึกโมเดลจริง และการแก้สคริปต์ |

ผลที่ไม่ดีก็ถือว่าเป็นผลที่ใช้ได้ หน้าที่ของ agent คือรันให้ถูกต้องและรายงานตามจริง ไม่ใช่ทำให้ตัวเลขสูงขึ้น

## 2. ข้อห้ามและขอบเขตอำนาจ

### 2.1 ห้ามทำ

- ห้ามรัน `vlm_train.py --mode final` หรือวัดผลด้วยชุด test
- ห้ามแก้ค่าหรือโค้ดใน `vlm_cv.py`, `vlm_data.py`, `vlm_train.py` และ `train_nitro.py`
- ห้ามรัน `vlm_cv.py` พร้อมกันมากกว่าหนึ่งงาน
- ห้ามลบหรือย้ายไฟล์ใน `D:\training_runs` รวมถึงไฟล์ `.pt` และ `.pt.previous`
- ห้าม commit, push หรือสร้าง PR
- ห้ามทิ้งการแก้ไขที่ค้างอยู่ใน repo เช่น ใช้ `git reset --hard` หรือ `git clean`
- ห้ามอัปโหลดชุดข้อมูล ผลลัพธ์ หรือ log ไปยังบริการภายนอก
- ห้ามใช้ `run_vlm_cv.bat` เพราะมีคำสั่ง `pause` ที่รอการกดปุ่ม ให้ใช้คำสั่งในคู่มือนี้แทน

### 2.2 ทำได้เอง

- รันคำสั่งในคู่มือนี้
- หยุดงาน `vlm_cv.py` ที่ตนเองเริ่ม แล้วรันต่อ
- ดาวน์โหลดโมเดล `Qwen/Qwen3.5-0.8B` จาก Hugging Face หากยังไม่มีในเครื่อง

### 2.3 ต้องถามเจ้าของเครื่องก่อน

- ติดตั้งหรือเปลี่ยนรุ่นแพ็กเกจและไดรเวอร์
- ปิดโปรแกรมอื่น เปลี่ยนการตั้งค่าพลังงาน หรือเลื่อน Windows Update
- ลบไฟล์เพื่อเพิ่มพื้นที่ว่าง

## 3. ค่าที่ใช้ในทุกคำสั่ง

ตัวแปรจะหายเมื่อเปิด shell ใหม่ จึงต้องวางบล็อกนี้ไว้ต้นทุกคำสั่ง แก้ `$repo` และ `$py` ให้ตรงกับเครื่องก่อนใช้ครั้งแรก

```powershell
$repo = "D:\PATH_TO\repo"                          # root of the git repository
$py   = "D:\FallWatch\venv\Scripts\python.exe"     # environment of RUN-012
$env:FW_WORK_DIR      = "D:\training_runs"
$env:FW_DATASET_ROOT  = "D:\Classroom\Final-Project\dataset"
$env:HF_HOME          = "D:\hf_cache"
$env:USE_HUB_KERNELS  = "NO"
$env:PYTHONIOENCODING = "utf-8"
$cv   = "$env:FW_WORK_DIR\vlm_cv"
$logs = "$env:FW_WORK_DIR\vlm_cv_logs"
New-Item -ItemType Directory -Force $cv, $logs | Out-Null
Set-Location "$repo\ai\training_nitro"
```

`$py` มาจากบันทึกสภาพแวดล้อม ENV-04 และ ENV-05 หากไม่พบไฟล์นี้หรือไม่ทราบตำแหน่ง repo ให้ค้นหาในไดรฟ์ D: ก่อน ถ้ายังไม่พบจึงถามเจ้าของเครื่อง

## 4. เริ่มที่นี่ทุกครั้ง: ตรวจว่างานอยู่ขั้นใด

รันบล็อกในหัวข้อ 3 แล้วตามด้วยคำสั่งนี้

```powershell
"--- running"
Get-CimInstance Win32_Process -Filter "Name='python.exe'" |
  Where-Object CommandLine -match 'vlm_cv\.py' | Select-Object ProcessId, CommandLine | Format-List
"--- finished folds"
Get-ChildItem "$cv\A?_112px_s42\fold?.json" -ErrorAction SilentlyContinue | ForEach-Object FullName
"--- checkpoints"
Get-ChildItem "$cv\A?_112px_s42\fold?.pt" -ErrorAction SilentlyContinue | Select-Object FullName, LastWriteTime
"--- result"
Test-Path "$cv\vlm_cv_results.zip"
"--- handover notes"
Get-Content "$cv\AGENT_LOG.md" -Tail 30 -ErrorAction SilentlyContinue
```

| สิ่งที่พบ | ให้ทำต่อที่ |
|---|---|
| มี process ของ `vlm_cv.py` | หัวข้อ 6.2 (ติดตามงาน) ห้ามเริ่มงานใหม่ |
| ไม่มี process และ `fold?.json` ครบ 9 ไฟล์ | หัวข้อ 6.4 (สร้างรายงาน) |
| ไม่มี process แต่มี checkpoint หรือมี `fold?.json` บางส่วน | หัวข้อ 6.1 (เริ่มฝึก) สคริปต์จะทำต่อจากเดิม |
| ไม่มีไฟล์ใดเลย | หัวข้อ 5 |

process หนึ่งงานอาจแสดงสองรายการ คือตัวเรียกของ venv และตัว Python จริง ถือเป็นงานเดียว

หลังจบแต่ละขั้น ให้เพิ่มบันทึกหนึ่งบรรทัดใน `$cv\AGENT_LOG.md` ประกอบด้วยวันเวลา สิ่งที่ทำ ผล และขั้นต่อไป เพื่อให้ agent รอบถัดไปรับงานต่อได้ ไฟล์นี้จะอยู่ใน zip ที่ส่งกลับ จึงห้ามใส่รหัสผ่านหรือข้อมูลส่วนตัว

```powershell
Add-Content "$cv\AGENT_LOG.md" "- $(Get-Date -Format s) | <done> | <result> | next: <step>" -Encoding utf8
```

## 5. เตรียมและตรวจเครื่อง

### 5.1 ดึงโค้ด

1. ตรวจการแก้ไขที่ค้างอยู่

   ```powershell
   git -C $repo status --short
   ```

   หากมีไฟล์ที่ติดตามอยู่ถูกแก้ไข ให้หยุดและถามเจ้าของเครื่อง

2. ดึง branch

   ```powershell
   git -C $repo fetch origin
   git -C $repo switch exp/ai-vlm-vision-lora
   git -C $repo pull --ff-only
   ```

3. ตรวจว่าโค้ดมีระบบ checkpoint

   ```powershell
   git -C $repo merge-base --is-ancestor 7b3fbea HEAD; $LASTEXITCODE
   ```

   ต้องได้ `0` หากได้ค่าอื่น ห้ามเริ่มฝึก

### 5.2 ตรวจสภาพแวดล้อม

1. ตรวจเครื่อง

   ```powershell
   & $py check_setup.py; $LASTEXITCODE
   ```

   ต้องได้ `All checks passed` และ `0` ข้อความที่แนะนำให้รัน `train_nitro.py --smoke` ไม่เกี่ยวกับงานนี้

2. ตรวจรุ่นแพ็กเกจ

   ```powershell
   & $py -c "import torch, transformers, peft, accelerate as a; print(torch.__version__, transformers.__version__, peft.__version__, a.__version__)"
   ```

   RUN-012 ใช้ `2.9.0+cu128 5.27.1 0.22.0 1.16.0` หากไม่ตรง ให้รายงานและถามก่อนเปลี่ยนรุ่น

3. ตรวจ GPU

   ```powershell
   nvidia-smi --query-gpu=memory.used,memory.total,temperature.gpu --format=csv
   ```

   หาก VRAM ถูกใช้เกิน 600 MiB ให้ขอเจ้าของเครื่องปิดโปรแกรมที่ใช้ GPU

4. ขอให้เจ้าของเครื่องยืนยันว่าเสียบสายชาร์จ ปิดโหมดพัก และหยุด Windows Update ชั่วคราวแล้ว

### 5.3 LINEAR และ smoke test

1. คำนวณ LINEAR

   ```powershell
   & $py -u vlm_cv.py --linear 2>&1 | Tee-Object "$logs\linear.log"
   ```

   ผลต้องมีบรรทัด `334 takes, fold hash 0892ab66e0ae13ba` หากจำนวนหรือ hash ไม่ตรง แปลว่าข้อมูลไม่ใช่ชุดเดียวกัน ให้หยุดและรายงาน ครั้งแรกอาจใช้เวลาสร้าง cache ของภาพ DAPD เพิ่ม

2. รัน smoke test แบบเบื้องหลัง

   ```powershell
   $run = Get-Date -Format "yyyyMMdd-HHmmss"
   $p = Start-Process $py -ArgumentList "-u vlm_cv.py --smoke --arms A0 A1 A2" -WindowStyle Hidden -PassThru `
     -RedirectStandardOutput "$logs\smoke-$run.log" -RedirectStandardError "$logs\smoke-$run.err"
   "PID $($p.Id), log $logs\smoke-$run.log"
   ```

3. อ่าน log จนพบ `SMOKE OK for all arms, about ... h in total`

   ```powershell
   $l = Get-ChildItem "$logs\smoke-*.log" | Sort-Object LastWriteTime | Select-Object -Last 1
   Get-Content $l.FullName -Tail 15; Get-Content ($l.FullName -replace 'log$','err') -Tail 15
   ```

4. ตรวจว่า A0, A1 และ A2 มีบรรทัด `checkpoint saved and read back` ครบทั้งสามกลุ่ม
5. แจ้งเวลาโดยประมาณและ VRAM ของแต่ละกลุ่มให้เจ้าของเครื่องทราบ

หาก smoke test ไม่ผ่านแม้เพียงกลุ่มเดียว ห้ามเริ่มฝึก ให้ไปหัวข้อ 7

## 6. ฝึก

### 6.1 เริ่มฝึกหรือรันต่อ

ใช้คำสั่งเดียวกันทั้งการเริ่มใหม่และการรันต่อ สคริปต์จะข้าม fold ที่เสร็จแล้วและทำ fold ที่ค้างจาก checkpoint ล่าสุด ลำดับ A1, A0, A2 ทำให้ได้คำตอบของคำถามหลักก่อน และไม่มีผลต่อคะแนน

```powershell
$busy = Get-CimInstance Win32_Process -Filter "Name='python.exe'" | Where-Object CommandLine -match 'vlm_cv\.py'
if ($busy) { "already running: $($busy.ProcessId)" } else {
  $run = Get-Date -Format "yyyyMMdd-HHmmss"
  $p = Start-Process $py -ArgumentList "-u vlm_cv.py --arms A1 A0 A2" -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput "$logs\train-$run.log" -RedirectStandardError "$logs\train-$run.err"
  "PID $($p.Id), log $logs\train-$run.log"
}
```

ปิด session ของ agent แล้ว งานควรเดินต่อเพราะเป็น process แยก ให้ตรวจข้อนี้ด้วยหัวข้อ 4 ในครั้งแรก หาก process หายไป ให้รันคำสั่งเดิมและเปิด session ค้างไว้

### 6.2 ติดตามงาน

ตรวจครั้งแรกหลังเริ่มประมาณ 10 นาที จากนั้นตรวจทุก 30 ถึง 60 นาทีก็เพียงพอ

```powershell
$l = Get-ChildItem "$logs\train-*.log" | Sort-Object LastWriteTime | Select-Object -Last 1
Get-Content $l.FullName -Tail 12; Get-Content ($l.FullName -replace 'log$','err') -Tail 8
(Get-ChildItem "$cv\A?_112px_s42\fold?.json" -ErrorAction SilentlyContinue).Count
Get-ChildItem "$cv\A?_112px_s42\fold?.pt" -ErrorAction SilentlyContinue | Select-Object Name, LastWriteTime
```

| สัญญาณ | การตีความ |
|---|---|
| checkpoint ใหม่ไม่เกินประมาณ 5 นาที | กำลังฝึกตามปกติ |
| ไม่มี checkpoint ใหม่ แต่เพิ่งเริ่ม หรือ log แสดง epoch 5 แล้ว | กำลังโหลดโมเดลหรือให้คะแนนท้าย fold ให้รอ |
| process ยังอยู่ แต่ checkpoint และ log ไม่เปลี่ยนเกิน 30 นาที | งานค้าง ให้หยุดตามหัวข้อ 6.3 แล้วรันต่อหนึ่งครั้ง |
| process หายไปและ `fold?.json` ยังไม่ครบ 9 ไฟล์ | อ่านไฟล์ `.err` แล้วไปหัวข้อ 7 |

ค่า `held_out_auc` ใน log มีไว้ดูแนวโน้มเท่านั้น ห้ามใช้ตัดสินใจหยุดหรือเปลี่ยนการทดลอง

### 6.3 หยุดชั่วคราว

```powershell
Get-CimInstance Win32_Process -Filter "Name='python.exe'" |
  Where-Object CommandLine -match 'vlm_cv\.py' | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
```

การหยุดแบบนี้ปลอดภัย งานที่เสียคือช่วงหลัง checkpoint ล่าสุด ซึ่งไม่เกินประมาณ 2 นาที รันต่อด้วยหัวข้อ 6.1

**ทดสอบการรันต่อหนึ่งครั้งก่อนปล่อยข้ามคืน**

1. เริ่มฝึก แล้วรอจนมีไฟล์ `A1_112px_s42\fold0.pt`
2. หยุดด้วยคำสั่งข้างต้น
3. เริ่มใหม่ด้วยหัวข้อ 6.1
4. ตรวจว่า log ใหม่มี `continuing at epoch 1, after window ...`

หากไม่พบบรรทัดนี้ ให้หยุดและรายงาน

### 6.4 สร้างรายงาน

เมื่อ `fold?.json` ครบ 9 ไฟล์และไม่มี process ทำงานอยู่

```powershell
& $py -u vlm_cv.py --report 2>&1 | Tee-Object "$logs\report.log"
```

ผลต้องมีครบสี่รายการ คือ `LINEAR`, `A0_112px_s42`, `A1_112px_s42` และ `A2_112px_s42` และลงท้ายด้วย `send back:` หากมีข้อความ `left out` แปลว่ากลุ่มนั้นยังไม่ครบ ให้กลับไปหัวข้อ 6.1

## 7. เมื่อเกิดข้อผิดพลาด

| ข้อความ | สิ่งที่ agent ต้องทำ |
|---|---|
| `continuing at epoch ...` | ไม่ใช่ข้อผิดพลาด ให้รันต่อ |
| `out of memory` | ตรวจ `nvidia-smi` ขอให้ปิดโปรแกรมอื่น แล้วรันต่อหนึ่งครั้ง หากเกิดซ้ำให้หยุดและรายงาน |
| `the checkpoint could not be saved` | ตรวจพื้นที่ว่างของ D: และแจ้งเจ้าของเครื่อง การฝึกยังเดินต่อ |
| `no CUDA GPU` | ตรวจว่า `$py` ถูกตัว แล้วรัน `check_setup.py` |
| `These paths do not exist` | แก้ตัวแปรในหัวข้อ 3 |
| `takes instead of 334` | รัน `& $py prepare_dataset.py --check` แล้วรายงานผล |
| `LoRA is on the wrong layers` | หยุดและรายงาน |
| `no gradient reaches` | หยุดและรายงาน |
| `the loss is not finite` | หยุดและรายงาน |
| `was made with other settings` | หยุดและรายงาน ห้ามลบ checkpoint |
| `the checkpoint does not give back the training state` | หยุดและรายงาน |
| ข้อผิดพลาดอื่น | รันต่อได้หนึ่งครั้ง หากเกิดซ้ำที่จุดเดิมให้หยุดและรายงาน |

การรายงานข้อผิดพลาดต้องมีข้อมูลต่อไปนี้

- คำสั่งที่ใช้
- ข้อความ 40 บรรทัดสุดท้ายของไฟล์ `.log` และ `.err`
- ผลของ `git rev-parse --short HEAD`
- ผลของ `nvidia-smi`
- สิ่งที่ลองแล้วและผลที่ได้

## 8. รายงานส่งมอบ

ส่งไฟล์ `vlm_cv_results.zip` พร้อมข้อความตามแบบนี้ ช่องที่ไม่ทราบให้เขียนว่า "ไม่ทราบ" ห้ามคาดเดา

```text
สถานะ: (ครบ / ไม่ครบ / ติดปัญหา)
commit ที่ใช้:
วันเวลาที่เริ่ม / เสร็จ:
fold ที่เสร็จ (A0, A1, A2):
fold hash:
รุ่น torch / transformers / peft / accelerate:
VRAM สูงสุดของแต่ละกลุ่ม (GB):
เวลาที่ smoke test ประมาณ / เวลาจริง (ชั่วโมง):
จำนวนครั้งที่หยุดแล้วรันต่อ และสาเหตุ:
สิ่งที่ทำต่างจากคู่มือ:
ข้อผิดพลาดหรือสิ่งผิดปกติ:
ตารางจาก report.md (คัดลอกทั้งไฟล์):
```

เมื่อส่งแล้วให้หยุดรอ ผู้รับผิดชอบโครงงานเป็นผู้เลือกกลุ่มตามหัวข้อ 6 ของ `VLM_ENCODER_EXPERIMENT.md` และเป็นผู้สั่งเริ่มระยะที่ 2

## 9. สถานะการตรวจสอบคู่มือ

- ชื่อไฟล์ ตัวเลือกคำสั่ง และข้อความในคู่มือตรวจเทียบกับสคริปต์แล้ว
- fold hash คำนวณจากชุดข้อมูล DS-004 ที่ใช้ใน repo นี้
- **คำสั่ง PowerShell ยังไม่เคยรันบน Windows จริง** หากคำสั่งใดผิดพลาด ให้แก้เฉพาะไวยากรณ์ของคำสั่ง โดยไม่เปลี่ยนตัวเลือกของ `vlm_cv.py` แล้วบันทึกไว้ใน `AGENT_LOG.md`
