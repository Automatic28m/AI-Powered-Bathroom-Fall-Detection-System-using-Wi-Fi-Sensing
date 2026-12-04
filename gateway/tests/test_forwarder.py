from __future__ import annotations

from csi_gateway.forwarder import Forwarder
from csi_gateway.protocol import FLAG_RETRY, SerialFrame, decode_udp_packet, encode_serial_frame

INFO_LINE = (
    b"#INFO,fw=csi_rx,frame_ver=2,rx_mac=90:e5:b1:d0:ba:98,"
    b"tx_ssid=CSI_TX_D99FA8,tx_bssid=e2:72:a1:d9:9f:a8,ch=6\n"
)


def make_stream(count: int) -> bytes:
    return b"".join(
        encode_serial_frame(SerialFrame(0, i, i, i * 10_000, -40, 6, bytes(128)))
        for i in range(count)
    )


def test_forwards_csi_frames_with_increasing_seq_and_extracted_mac() -> None:
    out: list[bytes] = []
    fw = Forwarder(out.append, clock_us=lambda: 42)
    stream = make_stream(3)
    lines = fw.feed(INFO_LINE + stream[:50]) + fw.feed(stream[50:])

    pkts = [decode_udp_packet(d) for d in out]
    assert all(p is not None for p in pkts)
    assert [p.seq for p in pkts if p is not None] == [0, 1, 2]
    assert pkts[0] is not None
    assert pkts[0].rx_mac == bytes.fromhex("90e5b1d0ba98")
    assert pkts[0].timestamp_us == 42
    assert len(pkts[0].csi) == 128
    assert fw.frames_read == 3
    assert fw.sent == 3
    assert len(lines) == 1 and lines[0].startswith("#INFO")


def test_send_error_counted_and_seq_still_advances() -> None:
    calls: list[bytes] = []

    def flaky_send(data: bytes) -> None:
        calls.append(data)
        if len(calls) == 2:
            raise OSError("Network is unreachable")

    fw = Forwarder(flaky_send, clock_us=lambda: 0)
    fw.feed(make_stream(3))
    assert (fw.sent, fw.send_errors, fw.seq) == (2, 1, 3)


def test_stat_lines_are_suppressed_and_not_sent_as_udp() -> None:
    out: list[bytes] = []
    fw = Forwarder(out.append, clock_us=lambda: 0)
    shown = fw.feed(b"#STAT,1,100,100,100,0,-40\n# streaming\n")
    assert shown == ["# streaming"]
    assert out == []
    assert fw.seq == 0


def test_rx_mac_is_zero_until_info_line_received() -> None:
    out: list[bytes] = []
    fw = Forwarder(out.append, clock_us=lambda: 0)
    fw.feed(make_stream(1))
    pkt = decode_udp_packet(out[0])
    assert pkt is not None
    assert pkt.rx_mac == bytes(6)


def test_checksum_errors_are_counted() -> None:
    fw = Forwarder(lambda _b: None, clock_us=lambda: 0)
    corrupted = bytearray(make_stream(1))
    corrupted[-1] ^= 0xFF
    fw.feed(bytes(corrupted))
    assert fw.checksum_errors == 1
    assert fw.frames_read == 0


def _encode_frames(specs: list[tuple[int, int, int]]) -> bytes:
    """Build serial stream from list of (rx_seq, flags, t_us)."""
    return b"".join(
        encode_serial_frame(SerialFrame(flags, idx, rx_seq, t_us, -40, 6, bytes(128)))
        for idx, (rx_seq, flags, t_us) in enumerate(specs)
    )


def test_drops_adjacent_and_non_adjacent_duplicate_rx_seq() -> None:
    out: list[bytes] = []
    fw = Forwarder(out.append, clock_us=lambda: 0)
    stream = _encode_frames(
        [
            (100, 0, 0),
            (100, FLAG_RETRY, 10_000),  # adjacent duplicate -> drop
            (101, 0, 20_000),
            (102, 0, 30_000),
            (100, FLAG_RETRY, 40_000),  # non-adjacent duplicate -> drop
        ]
    )
    fw.feed(stream)
    assert fw.frames_read == 5
    assert fw.duplicates == 2
    assert fw.sent == 3
    assert fw.seq == 3
    assert len(out) == 3


def test_forwards_unseen_retry_flagged_frame() -> None:
    out: list[bytes] = []
    fw = Forwarder(out.append, clock_us=lambda: 0)
    stream = _encode_frames(
        [
            (100, 0, 0),
            (101, FLAG_RETRY, 10_000),  # first attempt lost over air; retry is the only copy
        ]
    )
    fw.feed(stream)
    assert fw.duplicates == 0
    assert fw.sent == 2
    assert len(out) == 2


def test_forwards_late_out_of_order_frame_across_wrap_and_drops_its_repeat() -> None:
    out: list[bytes] = []
    fw = Forwarder(out.append, clock_us=lambda: 0)
    stream = _encode_frames(
        [
            (4094, 0, 0),
            (0, 0, 10_000),
            (4095, FLAG_RETRY, 20_000),  # late unseen frame across 4096 wrap -> keep
            (4095, FLAG_RETRY, 25_000),  # repeat of late frame -> drop
            (1, 0, 30_000),
        ]
    )
    fw.feed(stream)
    assert fw.duplicates == 1
    assert fw.sent == 4
    assert fw.seq == 4


def test_tx_reboot_resets_dedupe_window() -> None:
    out: list[bytes] = []
    fw = Forwarder(out.append, clock_us=lambda: 0)
    stream = _encode_frames(
        [
            (3000, 0, 0),
            (7, 0, 10_000),  # Tx rebooted
            (7, FLAG_RETRY, 20_000),  # duplicate after reboot -> drop
            (8, 0, 30_000),
        ]
    )
    fw.feed(stream)
    assert fw.duplicates == 1
    assert fw.sent == 3
