# gateway

Raspberry Pi Zero 2 W service that reads binary CSI frames (serial frame v2) from the ESP32-S3 receiver (`firmware/csi_rx`) and forwards each frame to the edge server over UDP using the v1 binary packet format (`docs/Design.md` §6.1).

## Layout

| Path | Description |
|---|---|
| `csi_gateway/protocol.py` | Serial frame v2 parser and UDP v1 packet encoder/decoder |
| `csi_gateway/forwarder.py` | Stateful frame forwarder (`#INFO` MAC extraction, sequence counter, stats) |
| `csi_gateway/config.py` | Config loader (`/etc/csi-gateway.conf`, env vars, CLI overrides) |
| `csi_gateway/main.py` | Service entrypoint with serial auto-reconnect and journald logging |
| `systemd/` | `csi-gateway.service` unit and example `/etc/csi-gateway.conf` |
| `tests/` | Unit tests (`pytest`, no `pyserial` required) |

## UDP v1 Packet Format (`docs/Design.md` §6.1)

Little-endian 26-byte header followed by raw ESP32 CSI int8 I/Q payload (`csi_len` bytes):

| Offset | Size | Field |
|---|---|---|
| 0 | 2 | `magic` (`b"CS"`) |
| 2 | 1 | `version` (`1`) |
| 3 | 1 | `flags` (`0`, reserved) |
| 4 | 4 | `seq` (`uint32`, +1 per datagram) |
| 8 | 8 | `timestamp_us` (`uint64`, gateway NTP clock) |
| 16 | 6 | `rx_mac` (from receiver `#INFO` line; zero until seen) |
| 22 | 1 | `rssi` (`int8`) |
| 23 | 1 | `channel` (`uint8`) |
| 24 | 2 | `csi_len` (`uint16`) |
| 26 | n | `csi` (`int8` I/Q pairs) |

## Setup on Raspberry Pi Zero 2 W

Install `python3-serial` from apt (no virtualenv needed on the Pi):

```bash
sudo apt update && sudo apt install -y python3-serial
```

Add your user to `dialout` if not already a member:

```bash
sudo usermod -aG dialout "$USER"
```

Create `/etc/csi-gateway.conf` from the example and set the edge server IP:

```bash
sudo cp systemd/csi-gateway.conf.example /etc/csi-gateway.conf
sudo nano /etc/csi-gateway.conf
```

### Run manually

```bash
python3 -m csi_gateway.main
# or override config via CLI:
python3 -m csi_gateway.main --server 192.168.1.100 --port 5005 --serial /dev/ttyUSB0
```

### Run as a systemd service

```bash
sudo cp systemd/csi-gateway.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now csi-gateway.service
sudo journalctl -u csi-gateway.service -f
```

## Development & Tests

Run tests and linter from `gateway/`:

```bash
pytest
ruff check .
ruff format --check .
```
