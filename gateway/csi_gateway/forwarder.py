"""Serial-to-UDP frame forwarder."""

from __future__ import annotations

from collections.abc import Callable

from csi_gateway.protocol import FrameReader, encode_udp_packet, parse_info_mac


class Forwarder:
    """Converts incoming serial bytes into Design.md §6.1 UDP v1 packets.

    send() and clock_us() are injected so forwarding logic can be unit-tested
    without real sockets or hardware.
    """

    def __init__(self, send: Callable[[bytes], object], clock_us: Callable[[], int]) -> None:
        self._send = send
        self._clock_us = clock_us
        self._reader = FrameReader()
        self.rx_mac: bytes = bytes(6)  # Zero until #INFO provides rx_mac (sent every 10 s).
        self.seq: int = 0
        self.frames_read: int = 0
        self.sent: int = 0
        self.send_errors: int = 0

    @property
    def checksum_errors(self) -> int:
        return self._reader.checksum_errors

    @property
    def skipped_bytes(self) -> int:
        return self._reader.skipped_bytes

    def feed(self, data: bytes) -> list[str]:
        """Process serial bytes, forward complete CSI frames, and return non-#STAT Rx lines."""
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
