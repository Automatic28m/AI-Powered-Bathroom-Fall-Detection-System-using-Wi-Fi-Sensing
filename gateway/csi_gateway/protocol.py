"""Serial frame v2 parser and UDP v1 packet codec (Design.md §6.1)."""

from __future__ import annotations

import re
import struct
from dataclasses import dataclass, field
from typing import Any

# Serial frame v2 (output of firmware/csi_rx)
SYNC = b"\xa5\x5a"
SERIAL_FRAME_VERSION = 2
SERIAL_HDR_LEN = 17
SERIAL_HDR_FMT = "<BBHHIbBH"  # version, flags, uart_seq, rx_seq, t_us, rssi, channel, len
CSI_MAX_LEN = 384
FLAG_FIRST_WORD_INVALID = 0x01
FLAG_RETRY = 0x02
WIFI_SEQ_MOD = 4096  # 802.11 sequence numbers are 12 bits

# UDP v1 packet (Design.md §6.1: Gateway -> AI service)
UDP_MAGIC = b"CS"
UDP_VERSION = 1
UDP_PORT = 8105
UDP_HDR_FMT = "<2sBBIQ6sbBH"  # magic, version, flags, seq, timestamp_us, rx_mac, rssi, ch, csi_len
UDP_HDR_LEN = 26
GW_SEQ_MOD = 2**32

_INFO_MAC_RE = re.compile(r"rx_mac=([0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5})")


@dataclass(frozen=True)
class SerialFrame:
    """One CSI frame decoded from the receiver's serial stream."""

    flags: int
    uart_seq: int
    rx_seq: int
    t_us: int
    rssi: int
    channel: int
    csi: bytes

    @property
    def is_retry(self) -> bool:
        return bool(self.flags & FLAG_RETRY)

    @property
    def first_word_invalid(self) -> bool:
        return bool(self.flags & FLAG_FIRST_WORD_INVALID)


@dataclass
class FrameReader:
    """Splits a serial byte stream into SerialFrames and '#' text lines."""

    checksum_errors: int = 0
    skipped_bytes: int = 0
    _buf: bytearray = field(default_factory=bytearray)

    def feed(self, data: bytes) -> tuple[list[SerialFrame], list[str]]:
        """Append incoming bytes and return all complete frames and text lines."""
        self._buf += data
        frames: list[SerialFrame] = []
        lines: list[str] = []
        buf = self._buf

        while len(buf) >= 2:
            if buf[0] == SYNC[0] and buf[1] == SYNC[1]:
                if len(buf) < SERIAL_HDR_LEN:
                    break
                ver, flags, uart_seq, rx_seq, t_us, rssi, ch, ln = struct.unpack_from(
                    SERIAL_HDR_FMT, buf, 2
                )
                if ver != SERIAL_FRAME_VERSION or ln > CSI_MAX_LEN:
                    del buf[0]
                    self.skipped_bytes += 1
                    continue
                if len(buf) < SERIAL_HDR_LEN + ln:
                    break

                checksum = 0
                for b in buf[2 : SERIAL_HDR_LEN - 1]:
                    checksum ^= b
                payload = bytes(buf[SERIAL_HDR_LEN : SERIAL_HDR_LEN + ln])
                for b in payload:
                    checksum ^= b

                if checksum != buf[SERIAL_HDR_LEN - 1]:
                    self.checksum_errors += 1
                    del buf[0]
                    continue

                frames.append(SerialFrame(flags, uart_seq, rx_seq, t_us, rssi, ch, payload))
                del buf[: SERIAL_HDR_LEN + ln]
            elif buf[0] == ord("#"):
                nl = buf.find(b"\n")
                sync = buf.find(SYNC, 1)
                # Guard against a '#' byte appearing inside binary noise before a real frame.
                if sync >= 0 and (nl < 0 or sync < nl):
                    self.skipped_bytes += sync
                    del buf[:sync]
                    continue
                if nl < 0:
                    if len(buf) > 512:
                        del buf[0]
                        self.skipped_bytes += 1
                        continue
                    break
                lines.append(buf[:nl].decode("utf-8", "replace").strip())
                del buf[: nl + 1]
            else:
                del buf[0]
                self.skipped_bytes += 1

        return frames, lines


def encode_serial_frame(frame: SerialFrame) -> bytes:
    """Serialize a SerialFrame back into receiver wire bytes (useful for tests)."""
    hdr = struct.pack(
        SERIAL_HDR_FMT,
        SERIAL_FRAME_VERSION,
        frame.flags,
        frame.uart_seq,
        frame.rx_seq,
        frame.t_us,
        frame.rssi,
        frame.channel,
        len(frame.csi),
    )
    checksum = 0
    for b in hdr:
        checksum ^= b
    for b in frame.csi:
        checksum ^= b
    return SYNC + hdr + bytes([checksum]) + frame.csi


def open_quiet(port: str, baud: int, timeout_s: float = 0.05) -> Any:
    """Open a serial port without toggling DTR/RTS so the ESP32 is not reset."""
    import serial  # Imported lazily so unit tests run without pyserial.

    s = serial.Serial()
    s.port = port
    s.baudrate = baud
    s.timeout = timeout_s
    s.dtr = False
    s.rts = False
    s.open()
    return s


@dataclass(frozen=True)
class UdpPacket:
    """One UDP v1 datagram sent from the gateway to the AI service."""

    seq: int
    timestamp_us: int
    rx_mac: bytes
    rssi: int
    channel: int
    csi: bytes
    flags: int = 0


def encode_udp_packet(
    seq: int,
    timestamp_us: int,
    rx_mac: bytes,
    frame: SerialFrame,
    flags: int = 0,
) -> bytes:
    """Encode a SerialFrame into a Design.md §6.1 UDP v1 binary packet."""
    if len(rx_mac) != 6:
        raise ValueError(f"rx_mac must be 6 bytes, got {len(rx_mac)}")
    hdr = struct.pack(
        UDP_HDR_FMT,
        UDP_MAGIC,
        UDP_VERSION,
        flags,
        seq % GW_SEQ_MOD,
        timestamp_us,
        rx_mac,
        frame.rssi,
        frame.channel,
        len(frame.csi),
    )
    return hdr + frame.csi


def decode_udp_packet(data: bytes) -> UdpPacket | None:
    """Decode a UDP v1 binary packet, returning None if malformed."""
    if len(data) < UDP_HDR_LEN:
        return None
    magic, version, flags, seq, timestamp_us, mac, rssi, channel, csi_len = struct.unpack_from(
        UDP_HDR_FMT, data
    )
    if magic != UDP_MAGIC or version != UDP_VERSION or len(data) != UDP_HDR_LEN + csi_len:
        return None
    return UdpPacket(
        seq=seq,
        timestamp_us=timestamp_us,
        rx_mac=bytes(mac),
        rssi=rssi,
        channel=channel,
        csi=data[UDP_HDR_LEN:],
        flags=flags,
    )


def parse_info_mac(line: str) -> bytes | None:
    """Extract the 6-byte Rx MAC from a '#INFO,...,rx_mac=aa:bb:...' line."""
    if not line.startswith("#INFO"):
        return None
    match = _INFO_MAC_RE.search(line)
    if not match:
        return None
    return bytes.fromhex(match.group(1).replace(":", ""))


_REMOTE_CMD_RE = re.compile(r"^(CAL_GAIN(?: (?:[0-9]|10))?|GAIN_AUTO)$")


def parse_remote_command(data: bytes) -> bytes | None:
    """Extract a whitelisted Rx serial command from a 'CMD:<cmd>' UDP datagram."""
    try:
        text = data.decode("ascii").strip()
    except UnicodeDecodeError:
        return None
    if not text.startswith("CMD:"):
        return None
    cmd = text[4:].strip()
    if not _REMOTE_CMD_RE.match(cmd):
        return None
    return (cmd + "\n").encode("ascii")
