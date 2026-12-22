# รายงานผลการทดลองปรับปรุง Firmware Wi-Fi CSI (FW v3: Gain Lock, `esp_timer`, Fixed `MCS0` & NLOS Validation)

เอกสารนี้สรุปผลการทดลองและวัดผลจริงทีละขั้นตอนในสภาพแวดล้อมห้องนอน (ระยะ Tx–Rx ประมาณ 2.5 เมตร, ช่อง Wi-Fi 6, 100 Hz) จากข้อมูลดิบ `.bin` ที่บันทึกจริง ทั้งรอบปรับปรุงหลัก **Step 0 → Step 4 + NLOS Headroom (15 ชุด, ~40,000 เฟรม)**, รอบ Lab พิสูจน์รีจิสเตอร์ฮาร์ดแวร์และล็อกอัตราเร็วส่ง **Fixed `MCS0` + ตัด Beacon**, และการทดสอบ **ล้มนอกแนว LoS (NLOS) 10 ครั้งผ่าน `record-dataset`** โดยยังคงฟีเจอร์ **SoftAP + การย้ายช่องสัญญาณ (`SCAN` / กดปุ่ม BOOT ค้าง 3 วินาที + Rx ตามอัตโนมัติ)** และรูปแบบ **Serial Frame v2 (128-byte L-LTF)** ไว้ครบ 100%

---

## 1. ภาพรวมตัวชี้วัดหลักข้ามทุก Step

![Quantitative Dashboard Step 0 to Step 4](./images/summary_metrics_dashboard.png)

| Step | สิ่งที่เปลี่ยนแปลง | จุดประสงค์หลัก | ผลที่วัดได้จริง | สรุปการตัดสินใจ |
|---|---|---|---|---|
| **Step 0** | Baseline (`csi_rx` FW v2 เดิม: `shift=3`, `ch_filt=1`, AGC ปลดล็อก) | ค่าตั้งต้น | Walk/Still raw เพียง **1.57x**, เกิด AGC Jump **32.9%** (2 ครั้ง), Air loss **0.30%**, Bursts **22**, `dt_max` **30.4 ms** | ใช้เป็นฐานเทียบ |
| **Step 1** | **Rx:** เปิดรับ UDP พอร์ต `4444` (หยุด ICMP) + **PHY Gain Lock** (`phy_force_rx_gain` + `phy_fft_scale_force` + auto-unlock/re-cal เมื่อย้ายช่อง) | ตัด Gain Jump และไม่ให้ AGC กลบเงาร่างกาย | Walk/Still raw พุ่งเป็น **4.40x**, AGC Jump >20% เหลือ **0**, Air loss ลดเหลือ **0.03%**, Bursts เหลือ **7**, Phase นิ่งขึ้น **-21%** | **เก็บไว้ 100%** |
| **Step 2** | **Rx:** ปิด `channel_filter_en = false` | ไม่เบลอ subcarrier ข้างเคียง เพื่อคงรายละเอียด multipath | Still **SNR สูงสุด (25.3)**, **CV ต่ำสุด (0.0192)**, Walk/Still พุ่งเป็น **6.62x (Raw)** และ **2.32x (`13*a/mean`)**, Clip **0%** | **เก็บไว้ 100%** |
| **Step 3** | **Tx:** เปลี่ยนจังหวะส่งจาก `vTaskDelay(1)` เป็น **`esp_timer` 100 Hz** + dedicated `ping_task` (คง `SCAN`/BOOT ครบ) | ลด timing jitter และ burst | `dt_p99` ลดเหลือ **13.3 ms**, `dt_max` ลดจาก **30.4 → 17.1 ms**, Bursts เหลือ **1**, Stalls **0** และทดสอบ **BOOT ค้าง 3 วิ (`SCAN`)** ผ่านสมบูรณ์ | **เก็บไว้ 100%** |
| **Step 4** | **Rx:** เพิ่ม **`GAIN_HEADROOM_DB`** กันคลิป + ส่ง metadata `fw_ver=3,shift=3,ch_filt=0,gain_lock=1,agc,fft` ใน `#INFO` + คำสั่ง `CAL_GAIN <dB>` | ป้องกัน int8 clipping และบันทึกสถานะ FW ลง `.json` อัตโนมัติ | Air loss **0.00%** (0 เฟรมหายจาก 6,002 เฟรม), Clip **0.00%**, `#INFO` เข้ากันได้กับ `record-dataset` และ `gateway` 100% | **เก็บไว้ 100% (ใช้ `2 dB` เป็นค่าเริ่มต้น)** |

---

## 2. เปรียบเทียบฮีทแมพสี: ห้องว่าง (Still, Step 0 → Step 4)

> แกนตั้ง = 52 Data Subcarriers (`-26` ถึง `+26`, ตัด DC/Guard null ออกแบบเดียวกับ `record-dataset`) · สเกลสีคงที่ **`±10`** เพื่อเทียบด้วยตาเปล่าได้ตรงกันทุก Step

![Empty Room Still CSI Heatmaps Step 0 to Step 4](./images/heatmap_still_steps.png)

### สิ่งที่เห็นได้ชัดเจนด้วยตาเปล่าจากภาพห้องว่าง
1. **Step 2 (`RSSI = -46 dBm`, `channel_filter=0`, Gain Lock) นิ่งที่สุด:** ผืนสีเขียวเรียบสม่ำเสมอที่สุด (`SNR = 25.3`, `CV = 0.0192`, `MaxJump = 9.2%`)
2. **ข้อค้นพบสำคัญจาก Step 3 และ Step 4 (`RSSI = -33..-34 dBm`):**
   - สังเกตแถบแนวตั้งสีส้มที่โผล่เป็นระยะ (สเกลกระโดดประมาณ **+1 dB / +10%** เท่ากันทุก 52 subcarriers) บนกราฟของ Step 3 และ Step 4
   - จากการตรวจสอบรีจิสเตอร์ฮาร์ดแวร์รายเฟรมใน **หัวข้อ 5 ด้านล่าง** พิสูจน์ได้ว่าต้นตอ **ไม่ใช่** ฝั่ง Rx Gain Lock แต่เกิดจากฝั่ง Tx วิ่ง Auto Rate Control สลับ `MCS6/7` (-1 dB EVM power backoff) กับ `MCS2–5` (+1 dB) ซึ่งแก้หายขาดแล้วในรอบ Lab Fixed `MCS0`

---

## 3. เปรียบเทียบฮีทแมพสี: เดินบังแนว LoS (Walk, Step 0 → Step 4)

> ลบพื้นหลังด้วยค่ามัธยฐานของห้องว่าง (`Still`) ใน Step เดียวกัน · สเกลสีคงที่ **`±20`**

![Walk LoS-Blocking CSI Heatmaps Step 0 to Step 4](./images/heatmap_walk_steps.png)

### สิ่งที่เห็นได้ชัดเจนด้วยตาเปล่าจากภาพ Walk
1. **Step 0 (Baseline — AGC ปลดล็อก):**
   - ฮีทแมพด้านซ้ายซีดและแบนเกือบตลอด 30 วินาที และเส้นสีเหลืองด้านขวาแบนราบอยู่แถว ~52 เพราะ **AGC ของ ESP32-S3 คอยเร่งเกนชดเชยกลบเงาร่างกายทิ้งหมด** แล้วกระตุกเป็นจุดแดง (`Jump >20%`, สูงสุด **32.9%**) ที่วินาที ~6.5
2. **Step 1 และ Step 2 (Gain Lock + `channel_filter=0`):**
   - ทันทีที่ล็อก Gain ฮีทแมพสว่างและมีมิติทันที — เห็นแถบสีน้ำเงินเข้ม (ตอนร่างกายบังคลื่น) และสีแดงเข้ม (ตอนคลื่นสะท้อนเสริมกัน) ไล่ตามจังหวะเดินจริงครบทั้ง 52 subcarriers โดย **ไม่มี Gain Jump กลางอากาศ (`J20 = 0`)** และ **Step 2 (`channel_filter=0`)** ให้ความคมชัดสูงสุด (**6.62x Raw / 2.32x Row-Norm**)
3. **Step 3 (บทเรียนสำคัญเรื่อง `CAL_GAIN`):**
   - ฮีทแมพแดงเต็มแผ่นและมีกากบาทสีชมพู (`Clipped = 26.4%`) เพราะก่อนอัดรอบนี้มีการส่ง `CAL_GAIN` ตอนมีคนนั่งบังอยู่ (`-44 dBm`) พอลุกเดินออก LoS โล่ง RSSI พุ่งเป็น `-33 dBm` (+11 dB) ทำให้สัญญาณชนเพดาน `127`
   - **กฎหน้างาน:** ต้องรัน `CAL_GAIN` (หรือบูต Rx) เฉพาะตอน **ห้องว่าง (ก่อนอัด `baseline`)** เสมอ
4. **Step 4 (`-3 dB` Headroom + Tx `esp_timer`):**
   - การคลิปหายเป็น **`0.00%`**, `Air Loss = 0.00%`, `dt_max = 17.8 ms`, `Bursts = 2` (ลดจาก 22 ใน Step 0)

---

## 4. เปรียบเทียบฮีทแมพสี: การจับสัญญาณนอกแนว LoS (NLOS) ที่ Headroom 1 / 2 / 3 dB

> เทียบห้องว่าง (ซ้าย) กับการขยับตัวนอกแนวเส้นตรง Tx–Rx ~1–1.5 ม. (กลาง) บนสเกลสี **`±6`** เท่ากันทั้ง 3 แถว · กราฟขวาเทียบพลังงานการเคลื่อนไหวทุก 1 วินาที

![NLOS Detection vs Still across 1 dB, 2 dB, 3 dB Headroom](./images/heatmap_nlos_headroom.png)

### สิ่งที่เห็นได้ชัดเจนด้วยตาเปล่าจากภาพ NLOS
- **จับสัญญาณนอกแนว LoS ได้ชัดเจนทั้ง 3 ค่า** แม้ RSSI เปลี่ยนเพียง ~1 dB (`-34` → `-35 dBm`): ฮีทแมพช่องกลางเกิดริ้วสีแดง/น้ำเงินเข้มตลอดช่วงที่มีการเคลื่อนไหว และเส้นสีส้ม (NLOS) ในกราฟขวาดีดพ้นเส้นประสีฟ้า (`Still max`) แทบทุกวินาที
- **เหตุผลที่เลือก `GAIN_HEADROOM_DB = 2` เป็นค่าเริ่มต้น:**
  - **2 dB** ให้ NLOS/Still contrast สูงสุด (**1.55x median / 2.19x p90 Raw**, **1.95x / 1.50x Subcarrier Swing**) และยังเหลือ headroom ปลอดภัยมาก (`Max |I/Q| = 52 / 127`, Clip `0.00%`)
  - **1 dB** ได้ amplitude สูงกว่าเล็กน้อย (`34.3`) แต่ `Max |I/Q|` ขึ้นไป `60` และ NLOS contrast ไม่ได้ดีกว่า `2 dB`
  - **3 dB** กันคลิปได้ดีที่สุด (`Max |I/Q| = 44`) แต่ความละเอียดแอมพลิจูดต่ำลงกว่า `2 dB`

---

## 5. การพิสูจน์ต้นตอเส้นตั้ง `+1 dB` และแก้ด้วย Fixed `MCS0` + Data-Frame Filter (Lab Phase 0–2)

### 5.1 หลักฐานรีจิสเตอร์ฮาร์ดแวร์จริง (Phase 0 Direct Telemetry)
หลัง Step 4 เมื่อตรวจห้องว่างที่สัญญาณแรง (`-34` ถึง `-36 dBm`) ด้วยเกณฑ์ `Jumps > 7%` พบการกระโดด `+1 dB` (`+9.6%` เท่ากันทุก 52 subcarriers, `corr(amp, rssi) = +0.944`) สูงถึง **400–543 ครั้งใน 30 วินาที** ทำให้ค่า AI `Norm motion_score` (`dsp.py`) ห้องว่างพุ่งเป็น **`0.45–0.51`** (หลุดเกณฑ์ `MOTION_THRESHOLD = 0.45` ถึง 50–83% ของวินโดว์)

การดึงรีจิสเตอร์ `wifi_pkt_rx_ctrl_t` ครบทุกเฟรมในห้องนิ่ง (`1,994` เฟรม) พิสูจน์ต้นตอได้ 100%:

| โหมดส่ง (`MCS`) | จำนวนเฟรม | Rx `agc / fft` | `RSSI` (median) | `amp_mean` | เทียบกับ `MCS7` |
|---|---:|---|---:|---:|---:|
| `MCS7` (64-QAM) | 1,315 | `43 / -43` *(นิ่ง 100%)* | `-50.0 dBm` | `37.44` | `1.000x` |
| `MCS6` (64-QAM) | 61 | `43 / -43` *(นิ่ง 100%)* | `-50.0 dBm` | `36.92` | `0.986x` |
| `MCS5` (16-QAM) | 13 | `43 / -43` *(นิ่ง 100%)* | **`-49.0 dBm (+1 dB)`** | **`41.05`** | **`1.096x (+9.6%)`** |
| `MCS3 / MCS2` (QPSK) | 5 | `43 / -43` *(นิ่ง 100%)* | **`-49.0 dBm (+1 dB)`** | **`40.56–41.79`** | **`1.08–1.12x`** |
| `MCS0` *(ที่เดิมพยายามตั้ง)* | **0 เฟรม** | — | — | — | **ไม่ถูกใช้เลย** |

- **ข้อสรุปต้นตอ:** ฝั่ง Rx Gain Lock นิ่ง 100% ทุกเฟรม แต่ `esp_wifi_config_80211_tx_rate()` มีผลเฉพาะ raw frame (`esp_wifi_80211_tx()`) เท่านั้น **ไม่มีผลกับ UDP socket (`lwip_sendto()`)** ทำให้ SoftAP ยังรัน Auto Rate Control สลับระหว่าง `MCS6/7` (EVM power backoff -1 dB) กับ `MCS2–5` (+1 dB) ทุกครั้งที่เกิด MAC retry หรือ rate probe

### 5.2 การทดสอบ A/B (Phase 1 vs Phase 2) และการตัด Beacon (`0x80`)
- **Phase 1 (`esp_wifi_set_max_tx_power(60)` = 15 dBm อย่างเดียว):** เส้นแดงหาย (`Rank-1 common-mode` ลดจาก `76% → 7.3%`) แต่กำลังส่งลดลง -5 dB ทำให้ `RSSI` เหลือ `-58 dBm`, `Retry` พุ่งเป็น `29.85%`, และ thermal noise ดัน `Norm motion_score` ไว้ที่ `0.323` → **ไม่ผ่านเกณฑ์**
- **Phase 2 (`ampdu_tx_enable = 0` + `esp_wifi_internal_set_fix_rate(WIFI_IF_AP, true, WIFI_PHY_RATE_MCS0_LGI)` หลังรับ `HELLO` กำลังส่งเต็ม):**
  - ล็อกแพ็กเก็ต UDP ให้อยู่ที่ **`100% MCS0, SGI=0, AGG=0`** (และปลดล็อกอัตโนมัติเมื่อ `sta == 0` หรือก่อน `SCAN` เพื่อให้การเชื่อมต่อ DHCP และการย้ายช่องทำงานปกติ)
  - ตรวจพบ side-effect ว่าเฟรม Beacon (`hdr0 = 0x80`, ~0.9%) ถูกส่งด้วย `MCS0` ปนเข้ามาและใช้ `rx_seq` คนละชุดกับ Data จึงเพิ่มฟิลเตอร์ 1 บรรทัดใน `csi_rx.ino` (`if (!info->hdr || (info->hdr[0] & 0x0C) != 0x08) return;`) → `Bursts < 3 ms` ลดจาก `18 → 0` และ `rate_hz` กลับมาที่ **`100.00 Hz` เป๊ะ**
  - **ข้อควรระวังหน้างานที่พบจากการวัด:** พัดลมส่ายในห้องสร้างคลื่น multipath คาบ ~13 วินาทีบน subcarrier บน (`+7..+26`, `std = 8.96%` vs `3.57%` เมื่อปิดพัดลม) จึงควรปิดพัดลมส่ายก่อนอัด `baseline` เสมอ

![Lab Verification: Before vs Phase 2 Fan ON vs Phase 2 Fan OFF (60s)](./images/heatmap_mcs0_fix_60s.png)

| เกณฑ์มาตรฐาน Lab | ก่อนแก้ (`h2_still` / `step4`) | Phase 1 (`15 dBm`) | **Phase 2 (`Fix MCS0` + Data Filter)** |
|---|---:|---:|---:|
| Rate / Air Loss / Stalls >30ms | 100 Hz / 0.05% / 0 | 99.8 Hz / 0.20% / 0 | **100.0 Hz / 0.00% / 0** |
| `Jumps > 7%` (ห้องว่าง) | **400–543 / 30 วิ** | 16 / 30 วิ | **2–5 / 60 วิ** *(ลด ~200x)* |
| `MCS` / `Retry %` | สลับ MCS2–7 / 18–30% | สลับ MCS0–4 / 29.85% | **100% `MCS0` / 0.07–0.83%** |
| ห้องว่าง `Norm motion_score` (`>0.45`) | **0.45–0.51** (`5/6`–`6/10`) | 0.323 (`0/10`) | **`0.185–0.196` (`0/19–0/20`)** |
| เดินผ่าน `Walk Norm motion_score` (Contrast) | 1.86 (`4.6x`) | — | **`3.17` (`16.2x` median / `23.6x` peak)** |
| `SCAN` ย้ายช่อง + Re-lock `MCS0` | ผ่าน | — | **ผ่าน 100% (ทดสอบสดบนบอร์ด)** |

---

## 6. การทดสอบล้มนอกแนว LoS (Off-LOS / NLOS) 10 ครั้งผ่าน `record-dataset`

ทดสอบ End-to-End ผ่าน `record-dataset --test` (1 `baseline` 60 วิ พร้อมส่ง `CAL_GAIN` อัตโนมัติ + ล้มนอกแนว LoS 10 ครั้ง):

![Off-LOS Fall Detection Lab Audit — 1 Baseline + 10 Falls](./images/heatmap_nlos_fall_10takes.png)

- **`baseline` (`a_p02_baseline_01`, 60 วิ):** `record-dataset` ส่ง `CAL_GAIN` อัตโนมัติก่อนเริ่ม (`agc=30 (med=32 -2dB), fft=2`), Rate **`100.02 Hz`**, Air Loss **`0.000%`**, Retry **`0.07%`**, Stalls **`0`**, Resyncs **`0`**, Clipping **`0.000%`**, `Jumps > 7%` = **`2`** ครั้งใน 60 วิ, AI `Norm motion_score` = **`0.185`** (**`0/19`** เกิน `0.45`)
- **ล้มนอกแนว LoS 10 ครั้ง (`a_p02_fall_01` – `fall_10`):**
  - **ผ่านเกณฑ์ `record-dataset` ครบ 10/10 ครั้ง (`0` warnings)**, Rate **`100.0–100.1 Hz`**, Air Loss **`0.000%`** ทุกเทค (0 เฟรมหายจาก 10,000 เฟรม), Stalls **`0`**, int8 Clipping **`0.000%`**, DAPD `[-25, 25]` Clipping **`0.00%`**
  - `record-dataset` `motion_ratio`: **`3.79x – 5.43x`** (ช่วงท่าจับได้ตรงหลังสัญญาณ `3.0–5.75 s`)
  - AI `Norm motion_score` (`dsp.py`): Fall Peak เฉลี่ย **`1.84`** (`1.21 – 2.51`) สูงกว่า Baseline (`0.185`) เฉลี่ย **`9.9x`** (`6.5x – 13.5x`) และเกินเกณฑ์ `0.45` ครบ **10/10 ครั้ง** ขณะที่ช่วงนอนนิ่งหลังล้ม (`7–10 s`) กลับลงมาที่ **`0.238`**

---

## 7. ไฟล์ Firmware ที่เกี่ยวข้อง

- Receiver: [`../csi_rx/csi_rx.ino`](../csi_rx/csi_rx.ino) (`fw_ver=3`, `shift=3`, `ch_filt=0`, `GAIN_HEADROOM_DB=2`, PHY gain lock, UDP ping drain, 802.11 Data-frame filter ตัด Beacon `0x80`)
- Transmitter: [`../csi_tx/csi_tx.ino`](../csi_tx/csi_tx.ino) (`esp_timer` 100 Hz + dedicated ping task, `ampdu_tx_enable=0` + `esp_wifi_internal_set_fix_rate(MCS0_LGI)` หลังรับ `HELLO`, คง SoftAP + `SCAN` / BOOT hold 3s)
