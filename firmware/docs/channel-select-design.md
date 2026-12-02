# Tx channel selection: design

Status: implemented 2026-12-02 (branch feat/tx-channel-select)

## Why

The 60-minute soak test on 2026-12-02 (Tx on laptop USB vs power bank, A-B-A-B, 15 min each) showed:

- Power source makes no measurable difference (air loss 0.30 % on USB vs 0.25 % on power bank).
- The Tx firmware is healthy: 100 sends/s with 0 failures over 1 800 logged seconds.
- Frame loss and frame-rate swing come in 1–3 minute episodes when channel 6 is busy. Seconds
  with ≥3 back-to-back frames (< 3 ms apart, the Tx flushing a backlog) lose 10–60× more frames.
  Neither RSSI nor retry count predicts these seconds.

The Tx is fixed to `WIFI_CHANNEL 6` (`csi_tx/csi_tx.ino`). When the system is installed in a new
room where channel 6 is busy (the library on 2026-11-26 was at 72 % utilisation), there is no way to
move to a quieter channel without changing the code and flashing again.

## Goals

- Pick the quietest of channels 1, 6, 11 at installation time, without reflashing.
- Keep the channel fixed afterwards, across reboots and power cuts, so a dataset is not mixed
  across channels (CSI differs per channel).
- Let the receiver follow the transmitter to the new channel on its own.
- Show the Tx state on the board's LED, so an installer without a laptop can see what it is doing.

## Non-goals

- Changing channel while running (adaptive hopping). Every change costs a link outage and shifts the
  CSI in the middle of a recording.
- Channels other than 1, 6 and 11 (they overlap their neighbours).
- 5 GHz.

## Anti-goals

- The receiver must never join another room's transmitter. It follows only the BSSID it is paired with.
- A short accidental touch of the BOOT button must not change the channel.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| A. Choose a channel at every boot | No action needed, but a power cut can move the channel and mix the dataset | Rejected |
| B. Choose once at installation, save to NVS | Channel stays fixed; rescan by hand if the room changes later | **Chosen** |
| C. Set the channel by hand (`CH 11`) | Least code, but the installer must measure the channels another way | Rejected |

Measurement: listen to each channel for about 1 s in promiscuous mode and measure how busy it is,
instead of counting APs. On 2026-11-26 the home room had several ch-6 APs at 29–39 % and was clean,
while the library had one AP at 72 % and was not: AP count is the wrong measure.

## Design

### Transmitter (`csi_tx.ino`)

- At boot, read the channel from NVS. If none is saved, use 6 (the current behaviour).
- Two triggers for a scan, both calling the same function:
  - the line `SCAN` on serial (115200 baud, newline);
  - the BOOT button (GPIO0) held for 3 s **after boot**. Holding it during power-up or reset still
    enters download mode, as today; the firmware does not change that.
- Scan: stop the AP, listen on 1, 6 and 11 for about 1 s each, print one line per channel
  (`# ch 6 : busy 64 %`), pick the least busy one, save it to NVS, restart the AP on it.
- `#INFO` keeps reporting `ch=`, now the channel actually in use.

### Receiver (`csi_rx.ino`)

- It joins with the channel saved at pairing (`WiFi.begin(ssid, pass, channel, bssid)`).
- Found while building: when the saved channel misses, the ESP-IDF driver already scans every
  channel for the given BSSID and joins it there. So the receiver only records the channel it was
  found on (`# tx moved to ch N (was M), saved`), which keeps `#INFO` right and makes the next join
  direct. Measured outage after a move: 11 s. Re-check this after any Arduino core upgrade.

### LED (Tx board)

The Tx board is an ESP32-S3 WROOM N16R8 with a "48" RGB LED (WS2812 on GPIO48), an "IO2" LED and
a green power LED marked ON. Since the power LED is green, the status LED avoids plain green.
The RGB LED is driven with the core's built-in `rgbLedWrite`, kept dim.

| LED 48 | Meaning |
|---|---|
| off | still booting, or in download mode (BOOT was held at power-up) |
| yellow, slow blink | AP up, waiting for the receiver: the BOOT button may be held now |
| blue, steady | receiver joined, sending at 100 Hz |
| purple, steady | scanning |
| white, N blinks | channel N chosen, then back to yellow |

## Left to the builder

- Exact listen time per channel and the busy measure (frames seen, or airtime if available).
- LED brightness.
- Debounce for the BOOT button.
- How long the receiver waits on the saved channel before it rescans.

## Constraints

- Arduino core 3.x (as the current firmware), ESP32-S3 boards.
- Serial frame v2 already carries the channel in every frame; no format change.
- `record-dataset` and `firmware/tools` need no change for this feature.
