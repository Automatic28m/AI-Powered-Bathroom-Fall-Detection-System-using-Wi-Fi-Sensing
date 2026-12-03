"""Serial-to-UDP frame forwarder."""

from __future__ import annotations

from collections.abc import Callable

from csi_gateway.protocol import (
    WIFI_SEQ_MOD,
    FrameReader,
    SerialFrame,
    encode_udp_packet,
    parse_info_mac,
)


class _RxSeqDeduper:
    """Drops duplicate 802.11 frames within a sliding rx_seq window."""

    def __init__(self, rate_hz: float = 100.0, window: int = 64) -> None:
        self._rate_hz = rate_hz
        self._window = window
        self._last_rx_seq: int | None = None
        self._last_t_us: int | None = None
        self._seen: set[int] = set()

    def accept(self, frame: SerialFrame) -> bool:
        """Return True if this frame is unseen and should be forwarded."""
        if self._last_rx_seq is not None and self._last_t_us is not None:
            behind = (self._last_rx_seq - frame.rx_seq) % WIFI_SEQ_MOD
            if behind < self._window:
                if frame.rx_seq in self._seen:
                    return False
                self._seen.add(frame.rx_seq)
                return True

            step = (frame.rx_seq - self._last_rx_seq) % WIFI_SEQ_MOD
            dt_s = ((frame.t_us - self._last_t_us) % 2**32) / 1e6
            max_plausible = dt_s * self._rate_hz * 1.5 + 10
            if step - 1 <= max_plausible:
                self._seen = {
                    s for s in self._seen if (frame.rx_seq - s) % WIFI_SEQ_MOD < self._window
                }
                self._seen.add(frame.rx_seq)
            else:
                self._seen = {frame.rx_seq}
        else:
            self._seen = {frame.rx_seq}

        self._last_rx_seq = frame.rx_seq
        self._last_t_us = frame.t_us
        return True


class Forwarder:
    """Converts incoming serial bytes into Design.md §6.1 UDP v1 packets.

    Duplicate retransmissions (same 802.11 rx_seq within the recent window) are
    dropped before forwarding so the AI service receives the same deduplicated
    stream used for training.

    send() and clock_us() are injected so forwarding logic can be unit-tested
    without real sockets or hardware.
    """

    def __init__(self, send: Callable[[bytes], object], clock_us: Callable[[], int]) -> None:
        self._send = send
        self._clock_us = clock_us
        self._reader = FrameReader()
        self._deduper = _RxSeqDeduper()
        self.rx_mac: bytes = bytes(6)  # Zero until #INFO provides rx_mac (sent every 10 s).
        self.seq: int = 0
        self.frames_read: int = 0
        self.duplicates: int = 0
        self.sent: int = 0
        self.send_errors: int = 0

    @property
    def checksum_errors(self) -> int:
        return self._reader.checksum_errors

    @property
    def skipped_bytes(self) -> int:
        return self._reader.skipped_bytes

    def feed(self, data: bytes) -> list[str]:
        """Process serial bytes, forward unseen CSI frames, and return non-#STAT Rx lines."""
        frames, lines = self._reader.feed(data)
        info_lines: list[str] = []

        for line in lines:
            mac = parse_info_mac(line)
            if mac is not None:
                self.rx_mac = mac
            if not line.startswith("#STAT"):
                info_lines.append(line)

        for frame in frames:
            self.frames_read += 1
            if not self._deduper.accept(frame):
                self.duplicates += 1
                continue
            pkt = encode_udp_packet(self.seq, self._clock_us(), self.rx_mac, frame)
            self._emit(pkt)

        return info_lines

    def _emit(self, pkt: bytes) -> None:
        # Advance sequence number even on send failure so the server detects packet loss.
        self.seq += 1
        try:
            self._send(pkt)
            self.sent += 1
        except OSError:
            self.send_errors += 1
