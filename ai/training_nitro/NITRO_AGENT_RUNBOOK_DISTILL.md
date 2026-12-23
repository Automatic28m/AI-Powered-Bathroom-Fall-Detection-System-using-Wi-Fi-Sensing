# คู่มือปฏิบัติงานสำหรับ AI agent: ฝึก VLM โดยให้ R(2+1)D ช่วยสอน

คู่มือนี้เขียนให้ AI agent บนเครื่อง Acer Nitro (Windows 11, PowerShell) อ่านแล้วทำงานได้โดยไม่ต้องมีบริบทจากการสนทนาก่อนหน้า งานนี้ทำต่อจากระยะที่ 1 ใน `NITRO_AGENT_RUNBOOK.md`

## 1. ภารกิจ

**คำถามของการทดลอง:** เมื่อ VLM เรียนจากทั้งคำตอบจริงและคะแนนของ R(2+1)D ผลดีกว่าการเรียนจากคำตอบจริงอย่างเดียวหรือไม่

| รายการ | รายละเอียด |
|---|---|
| โมเดลครู | R(2+1)D-18 จำนวน 36 ตัว (3 fold × 3 seed × 4 กลุ่มย่อย) |
| โมเดลนักเรียน | Qwen3.5-0.8B กลุ่มที่ผู้รับผิดชอบเลือกหลังระยะที่ 1 (A0, A1 หรือ A2) จำนวน 3 fold |
| งานเสร็จเมื่อ | `--status` แสดงครู `36 of 36` นักเรียน `finished folds [0, 1, 2]` และมี `vlm_cv_results.zip` ฉบับใหม่ |
| สิ่งที่ต้องส่งมอบ | `D:\training_runs\vlm_cv\vlm_cv_results.zip` และรายงานตามหัวข้อ 9 |
| นอกขอบเขต | การเลือกกลุ่ม การปรับค่า การฝึกโมเดลจริง และการแก้สคริปต์ |

ระบบที่ส่งมอบยังเป็น VLM ล้วน R(2+1)D ใช้เฉพาะตอนฝึก

### 1.1 เหตุที่ข้อมูลไม่รั่ว

- ครูของ fold ใดไม่เคยเห็นคลิปของ fold นั้น
- คลิปฝึกแต่ละคลิปได้คะแนนจากครูที่ไม่เคยเห็นคลิปนั้น
- ชุด test และคลิปเคลื่อนไหวอิสระถูกตัดทิ้งทันทีหลังโหลดข้อมูล

### 1.2 ค่าที่กำหนดไว้ก่อนเห็นผล

| รายการ | ค่า |
|---|---|
| ครู | 6 epoch, Adam, learning rate 1e-4 ลดแบบ cosine, ฝึกเฉพาะ layer4 และ fc |
| คะแนนที่ใช้สอน | ค่าเฉลี่ย p_fall ของ 3 seed |
| loss ของนักเรียน | 0.5 × cross-entropy + 0.5 × T² × KL โดย T = 2 |
| ค่าอื่นของนักเรียน | เหมือนระยะที่ 1 ทุกค่า รวมถึงลำดับตัวอย่างและ seed 42 |

### 1.3 ด่านตรวจครู (แก้ไขหลังเห็นผลของครู)

ด่านนี้หยุดงานก่อนฝึกนักเรียน เมื่อ AUC ของครูต่ำกว่า VLM กลุ่มเดิม

| รายการ | ด่านเดิม | ด่านปัจจุบัน |
|---|---|---|
| คลิปที่ใช้วัดครู | คลิปฝึกของแต่ละ fold | คลิปวัดผลของแต่ละ fold |
| คลิปที่ใช้วัด VLM | คลิปวัดผลของแต่ละ fold | คลิปวัดผลของแต่ละ fold |
| คะแนนของครู | ค่าเฉลี่ย 3 seed | ค่าเฉลี่ย 3 seed แยกตามกลุ่มย่อย แล้วเฉลี่ย AUC ของ 4 กลุ่มย่อย |
| ผลของ RUN-014.0 เทียบกับ A2 | 0.880 กับ 0.880 (ไม่ผ่าน เพราะครูต่ำกว่าเล็กน้อยก่อนปัดเศษ) | 0.908 กับ 0.880 (ผ่าน) |

- **เหตุผลที่แก้:** ด่านเดิมวัดครูและ VLM บนคลิปคนละบทบาทกัน จึงเทียบกันโดยตรงไม่ได้
- **ข้อจำกัด:** การแก้นี้เกิดขึ้นหลังเห็นผลของ RUN-014.0 และครูนำ A2 อยู่ 0.027 โดยช่วงความเชื่อมั่น 95% คือ −0.005 ถึง +0.060 จึงยังไม่มีหลักฐานชัดเจนว่าครูดีกว่า
- **สิ่งที่ไม่เปลี่ยน:** ค่าในหัวข้อ 1.2 คะแนนที่ใช้สอน และเกณฑ์ตัดสินนักเรียนในหัวข้อ 8.1 ครูที่ฝึกแล้วใช้ต่อได้โดยไม่ต้องฝึกใหม่
- **ข้อห้าม:** ห้ามใช้ค่าในแถว `TEACHER` ของรายงานแทนค่าของด่าน เพราะแถวนั้นเฉลี่ยครู 12 ตัว แต่คะแนนที่ใช้สอนเฉลี่ยเพียง 3 ตัว

## 2. ข้อห้ามและขอบเขตอำนาจ

### 2.1 ห้ามทำ

- ห้ามเริ่มก่อนระยะที่ 1 เสร็จ และห้ามรันสคริปต์ฝึกพร้อมกันมากกว่าหนึ่งงาน
- ห้ามเลือกกลุ่ม A0, A1 หรือ A2 เอง ให้ใช้กลุ่มที่ผู้รับผิดชอบแจ้ง
- ห้ามแก้โค้ดหรือค่าในสคริปต์ และห้ามปรับค่าเพื่อให้ผลดีขึ้น
- ห้ามรัน `vlm_train.py --mode final` หรือวัดผลด้วยชุด test
- ห้ามลบหรือย้ายไฟล์ใน `D:\training_runs`
- ห้าม commit, push หรือสร้าง PR
- ห้ามใช้ `git reset --hard` หรือ `git clean`
- ห้ามอัปโหลดชุดข้อมูล ผลลัพธ์ หรือ log ไปยังบริการภายนอก

### 2.2 ทำได้เอง

- รันคำสั่งในคู่มือนี้
- หยุดงานที่ตนเองเริ่ม แล้วรันต่อ
- ดาวน์โหลดน้ำหนัก Kinetics-400 ของ R(2+1)D หากยังไม่มีในเครื่อง

### 2.3 ต้องถามเจ้าของเครื่องก่อน

- ติดตั้งหรือเปลี่ยนรุ่นแพ็กเกจและไดรเวอร์
- ปิดโปรแกรมอื่น เปลี่ยนการตั้งค่าพลังงาน หรือเลื่อน Windows Update
- ลบไฟล์เพื่อเพิ่มพื้นที่ว่าง

## 3. ค่าที่ใช้ในทุกคำสั่ง

วางบล็อกนี้ไว้ต้นทุกคำสั่ง เพราะตัวแปรจะหายเมื่อเปิด shell ใหม่ แก้ `$repo`, `$py` และ `$arm` ก่อนใช้ครั้งแรก

```powershell
$repo = "D:\PATH_TO\repo"                          # root of the git repository
$py   = "D:\FallWatch\venv\Scripts\python.exe"     # environment of stage 1
$arm  = "ASK_THE_OWNER"                            # A0, A1 or A2, chosen by the project owner
$env:FW_WORK_DIR      = "D:\training_runs"
$env:FW_DATASET_ROOT  = "D:\Classroom\Final-Project\dataset"
$env:HF_HOME          = "D:\hf_cache"
$env:USE_HUB_KERNELS  = "NO"
$env:PYTHONIOENCODING = "utf-8"
$cv   = "$env:FW_WORK_DIR\vlm_cv"
$logs = "$env:FW_WORK_DIR\vlm_cv_logs"
New-Item -ItemType Directory -Force $cv, $logs | Out-Null
Set-Location "$repo\ai\training_nitro"

function Get-Training {
  Get-CimInstance Win32_Process -Filter "Name='python.exe'" |
    Where-Object CommandLine -match 'vlm_(cv|distill|train)\.py|train_nitro\.py'
}
function Start-Training($name, $arguments) {
  $busy = Get-Training
  if ($busy) { "already running: $($busy.ProcessId)"; return }
  $run = Get-Date -Format "yyyyMMdd-HHmmss"
  $p = Start-Process $py -ArgumentList "-u $arguments" -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput "$logs\$name-$run.log" -RedirectStandardError "$logs\$name-$run.err"
  "PID $($p.Id), log $logs\$name-$run.log"
}
function Show-Log($name) {
  $l = Get-ChildItem "$logs\$name-*.log" | Sort-Object LastWriteTime | Select-Object -Last 1
  Get-Content $l.FullName -Tail 15; "--- errors"; Get-Content ($l.FullName -replace 'log$','err') -Tail 15
}
```

process หนึ่งงานอาจแสดงสองรายการ คือตัวเรียกของ venv และตัว Python จริง ถือเป็นงานเดียว

## 4. เริ่มที่นี่ทุกครั้ง: ตรวจว่างานอยู่ขั้นใด

```powershell
Get-Training | Select-Object ProcessId, CommandLine | Format-List
if (Test-Path vlm_distill.py) { & $py vlm_distill.py --status } else { "vlm_distill.py is missing: section 5" }
Get-Content "$cv\AGENT_LOG.md" -Tail 30 -ErrorAction SilentlyContinue
```

ตรวจจากบนลงล่าง แล้วทำตามแถวแรกที่ตรง

| สิ่งที่พบ | ให้ทำต่อที่ |
|---|---|
| มี process ฝึกอยู่ | รอหรือติดตามงาน ห้ามเริ่มงานใหม่และห้ามสลับ branch |
| ระยะที่ 1 ยังไม่ครบ (A0, A1 และ A2 ต้องเป็น `finished folds [0, 1, 2]`) | กลับไปทำตาม `NITRO_AGENT_RUNBOOK.md` |
| ไม่มี `vlm_distill.py` หรือยังไม่ผ่าน smoke test | หัวข้อ 5 |
| ครูไม่ครบ 36 | หัวข้อ 6 |
| ครูครบ แต่ `_kd` ของกลุ่มที่เลือกยังไม่ครบ 3 fold | หัวข้อ 7 |
| ครบทุกอย่าง | หัวข้อ 8 |

หลังจบแต่ละขั้น ให้เพิ่มบันทึกหนึ่งบรรทัด ไฟล์นี้อยู่ใน zip ที่ส่งกลับ จึงห้ามใส่รหัสผ่านหรือข้อมูลส่วนตัว

```powershell
Add-Content "$cv\AGENT_LOG.md" "- $(Get-Date -Format s) | <done> | <result> | next: <step>" -Encoding utf8
```

## 5. เตรียมและตรวจเครื่อง

1. เก็บสำเนาผลระยะที่ 1 เพราะรายงานฉบับใหม่จะเขียนทับไฟล์เดิม

   ```powershell
   $copy = "$env:FW_WORK_DIR\vlm_cv_results_stage1.zip"
   if (-not (Test-Path $copy)) { Copy-Item "$cv\vlm_cv_results.zip" $copy }
   ```

2. ตรวจการแก้ไขที่ค้างอยู่ หากมีไฟล์ที่ติดตามอยู่ถูกแก้ไข ให้หยุดและถามเจ้าของเครื่อง

   ```powershell
   git -C $repo status --short
   ```

3. ดึงโค้ด ใช้ branch `exp/ai-vlm-distill` หาก merge และลบ branch นี้แล้ว ให้ใช้ `develop`

   ```powershell
   git -C $repo fetch origin
   $branch = if (git -C $repo ls-remote --heads origin exp/ai-vlm-distill) { "exp/ai-vlm-distill" } else { "develop" }
   git -C $repo switch $branch
   git -C $repo pull --ff-only
   Test-Path "$repo\ai\training_nitro\vlm_distill.py"
   ```

   บรรทัดสุดท้ายต้องได้ `True`

4. ตรวจเครื่อง ต้องได้ `All checks passed`

   ```powershell
   & $py check_setup.py
   ```

5. ตรวจว่าได้ชื่อกลุ่มจากผู้รับผิดชอบแล้ว หากยังไม่ได้ ให้ถาม ระหว่างรอทำหัวข้อ 6 ได้ เพราะครูไม่ขึ้นกับกลุ่ม แต่ smoke test ต้องระบุกลุ่ม ให้ใช้ `A1` ชั่วคราวเฉพาะ smoke test แล้วรันซ้ำเมื่อทราบกลุ่มจริง
6. รัน smoke test

   ```powershell
   Start-Training "kd-smoke" "vlm_distill.py --smoke --arm $arm"
   ```

7. อ่าน log จนพบข้อความครบทุกข้อ

   ```powershell
   Show-Log "kd-smoke"
   ```

   - `334 takes, fold hash 0892ab66e0ae13ba`
   - `TEACHER SMOKE OK` พร้อมเวลาโดยประมาณของครูทั้งหมด
   - `checkpoint saved and read back`
   - `DISTILL SMOKE OK`

8. แจ้งเวลาโดยประมาณและ VRAM ให้เจ้าของเครื่องทราบ และขอให้ยืนยันว่าเสียบสายชาร์จ ปิดโหมดพัก และหยุด Windows Update ชั่วคราวแล้ว

หากข้อความใดขาดหรือ fold hash ไม่ตรง ห้ามฝึก ให้หยุดและรายงาน

## 6. ฝึกครู

1. เริ่มฝึกหรือรันต่อด้วยคำสั่งเดียวกัน

   ```powershell
   Start-Training "teachers" "vlm_distill.py --teachers"
   ```

2. ติดตามงาน log จะแสดงเวลาที่เหลือทุกครั้งที่ครูเสร็จหนึ่งตัว

   ```powershell
   Show-Log "teachers"
   ```

3. รอจนพบ `TEACHERS DONE, soft label AUC per fold [...]` แล้วบันทึกค่า AUC ทั้งสามลงใน `AGENT_LOG.md`

ครูแต่ละตัวบันทึกผลเมื่อเสร็จ หากหยุดกลางคัน จะเสียเฉพาะครูตัวที่กำลังฝึก

## 7. ฝึกนักเรียน

1. ตรวจว่า `$arm` เป็นกลุ่มที่ผู้รับผิดชอบเลือก
2. เริ่มฝึกหรือรันต่อด้วยคำสั่งเดียวกัน

   ```powershell
   Start-Training "students" "vlm_distill.py --students --arm $arm"
   ```

3. ภายในประมาณ 10 นาทีแรก ให้ตรวจบรรทัด `held-out AUC: teacher ..., ... without a teacher ...` แล้วบันทึกลงใน `AGENT_LOG.md`
   - สำหรับครูของ RUN-014.0 และกลุ่ม A2 ต้องได้ `teacher 0.908` และ `without a teacher 0.880` หากไม่ตรง ให้หยุดและรายงาน
   - หากขึ้น `TEACHER TOO WEAK` แปลว่าครูแย่กว่า VLM เดิมบนคลิปวัดผลชุดเดียวกัน ให้หยุดและรายงาน ห้ามหาทางข้าม
   - หากไม่มีบรรทัด `held-out AUC` แต่มี `soft label AUC ...` แปลว่ายังใช้โค้ดเดิม ให้หยุดงานแล้วดึงโค้ดตามหัวข้อ 5
   - หากครูผ่านด่าน งานจะฝึกต่อเอง
4. ติดตามงานทุก 30 ถึง 60 นาที

   ```powershell
   Show-Log "students"
   Get-ChildItem "$cv\*_kd\fold?.pt" -ErrorAction SilentlyContinue | Select-Object FullName, LastWriteTime
   ```

5. รอจนพบ `STUDENTS DONE`

สคริปต์บันทึก checkpoint ทุกประมาณ 2 นาที หาก process ยังอยู่ แต่ทั้ง log และ checkpoint ไม่เปลี่ยนเกิน 30 นาที ให้หยุดแล้วรันต่อหนึ่งครั้ง ค่า `held_out_auc` ใน log มีไว้ดูแนวโน้มเท่านั้น ห้ามใช้ตัดสินใจ

### 7.1 หยุดชั่วคราว

```powershell
Get-Training | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
```

ใช้คำสั่งนี้เฉพาะเมื่อ process ทั้งหมดเป็นงานที่ agent เริ่มเอง แล้วรันต่อด้วยคำสั่งเดิมของขั้นนั้น

## 8. สร้างรายงาน

```powershell
& $py -u vlm_cv.py --report 2>&1 | Tee-Object "$logs\report-kd.log"
```

รายงานต้องมีแถว `LINEAR`, `TEACHER`, `A0_112px_s42`, `A1_112px_s42`, `A2_112px_s42` และแถวของกลุ่มที่เลือกซึ่งลงท้ายด้วย `_kd` และต้องไม่มีข้อความ `left out`

`TEACHER` คือค่าเฉลี่ยของครู 12 ตัวต่อ fold บนคลิปชุดเดียวกับ VLM ใช้เป็นค่าอ้างอิงเท่านั้น

### 8.1 เกณฑ์ตัดสินที่กำหนดไว้ก่อน

agent รายงานว่าแต่ละข้อผ่านหรือไม่ แต่ไม่ใช่ผู้ตัดสินใจ ให้ใช้วิธีนี้แทนกลุ่มเดิมเมื่อ `_kd` ผ่านครบทุกข้อ

1. AUC เฉลี่ยสูงกว่ากลุ่มเดิม
2. AUC ของ fold ที่แย่ที่สุดไม่ต่ำกว่ากลุ่มเดิม
3. accuracy ตามกฎ recall ≥ 95% ไม่ต่ำกว่ากลุ่มเดิม

หากช่วงความเชื่อมั่นของความต่าง AUC คร่อมศูนย์ ให้ระบุว่า "ดีกว่าในการทดลองนี้ แต่ยังไม่มีหลักฐานชัดเจน" การฝึกโมเดลจริงยังต้องผ่านเงื่อนไขในหัวข้อ 6.2 ของ `VLM_ENCODER_EXPERIMENT.md`

## 9. ข้อผิดพลาดและการส่งมอบ

| ข้อความ | สิ่งที่ agent ต้องทำ |
|---|---|
| `continuing at epoch ...` | ไม่ใช่ข้อผิดพลาด ให้รันต่อ |
| `is not finished: it is the run to compare with` | ระยะที่ 1 ของกลุ่มนั้นยังไม่ครบ ให้กลับไปทำให้ครบ |
| `the teachers are not finished` | กลับไปหัวข้อ 6 |
| `TEACHER TOO WEAK` | หยุดและรายงาน |
| `the soft labels do not match` | หยุดและรายงาน |
| `was made with other settings` | หยุดและรายงาน ห้ามลบไฟล์ |
| `the loss is not finite` | หยุดและรายงาน |
| `out of memory` | ตรวจ `nvidia-smi` ขอให้ปิดโปรแกรมอื่น แล้วรันต่อหนึ่งครั้ง หากเกิดซ้ำให้หยุดและรายงาน |
| `the checkpoint could not be saved` | ตรวจพื้นที่ว่างของ D: และแจ้งเจ้าของเครื่อง |
| ดาวน์โหลดน้ำหนัก R(2+1)D ไม่ได้ | ตรวจอินเทอร์เน็ต หรือตรวจว่ามีไฟล์ใน `D:\training_runs\torch` |
| ข้อผิดพลาดอื่น | รันต่อได้หนึ่งครั้ง หากเกิดซ้ำให้หยุดและรายงาน |

เมื่อรายงานข้อผิดพลาด ให้แนบคำสั่งที่ใช้ และ 40 บรรทัดสุดท้ายของไฟล์ `.log` กับ `.err`

ส่ง `vlm_cv_results.zip` พร้อมข้อความตามแบบนี้ ช่องที่ไม่ทราบให้เขียนว่า "ไม่ทราบ" ห้ามคาดเดา

```text
สถานะ: (ครบ / ไม่ครบ / ติดปัญหา)
commit ที่ใช้ (git rev-parse --short HEAD):
วันเวลาที่เริ่ม / เสร็จ:
กลุ่มที่ใช้ และผู้ที่เลือก:
fold hash:
soft label AUC ของแต่ละ fold:
held-out AUC ของครู / ของกลุ่มเดิม จากด่านตรวจครู:
AUC ของกลุ่มเดิม / ของ _kd / ของ TEACHER:
เกณฑ์ข้อ 8.1 ที่ผ่านและไม่ผ่าน:
เวลาฝึกครู / เวลาฝึกนักเรียน (ชั่วโมง):
VRAM สูงสุดของครู / นักเรียน (GB):
จำนวนครั้งที่หยุดแล้วรันต่อ และสาเหตุ:
สิ่งที่ทำต่างจากคู่มือ:
ข้อผิดพลาดหรือสิ่งผิดปกติ:
ตารางจาก report.md (คัดลอกทั้งไฟล์):
```

เมื่อส่งแล้วให้หยุดรอผู้รับผิดชอบโครงงาน

## 10. สถานะการตรวจสอบ

- ผ่าน unit test ด้วยโมเดลจำลองบน CPU รวมถึงการหยุดแล้วรันต่อ และการตรวจว่าครูไม่เห็นคลิปที่ตนให้คะแนน
- การแบ่งกลุ่มย่อยของครูตรวจกับรายการคลิปจริงของ DS-004 แล้ว
- R(2+1)D จริงที่ใช้น้ำหนักสุ่มฝึกได้ 2 ก้าวบน CPU ด้วยภาพจำลอง
- ครูทั้ง 36 ตัวฝึกบนเครื่อง Nitro ครบแล้วใน RUN-014.0
- ด่านตรวจครูในหัวข้อ 1.3 ตรวจกับไฟล์ผลจริงของ RUN-014.0 และ A2 แล้ว
- **นักเรียนยังไม่เคยฝึกจนครบ fold ด้วย Qwen ตัวจริง**
- **คำสั่ง PowerShell ยังไม่เคยรันบน Windows จริง** หากผิดพลาด ให้แก้เฉพาะไวยากรณ์ โดยไม่เปลี่ยนตัวเลือกของสคริปต์ แล้วบันทึกใน `AGENT_LOG.md`
