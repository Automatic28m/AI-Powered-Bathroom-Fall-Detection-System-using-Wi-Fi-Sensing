from __future__ import annotations

import sys

import pytest

from csi_gateway.protocol import (
    UDP_HDR_LEN,
    FrameReader,
    SerialFrame,
    UdpPacket,
    decode_udp_packet,
    encode_serial_frame,
    encode_udp_packet,
    parse_info_mac,
    parse_remote_command,
)


def make_frame(uart_seq: int = 1, rx_seq: int = 1, t_us: int = 1000) -> SerialFrame:
    return SerialFrame(
        flags=0,
        uart_seq=uart_seq,
        rx_seq=rx_seq,
        t_us=t_us,
        rssi=-45,
        channel=6,
        csi=bytes(range(128)),
    )


def test_serial_frame_roundtrip() -> None:
    frame = make_frame()
    reader = FrameReader()
    frames, lines = reader.feed(encode_serial_frame(frame))
    assert frames == [frame]
    assert lines == []
    assert reader.checksum_errors == 0
    assert reader.skipped_bytes == 0


def test_udp_v1_packet_roundtrip() -> None:
    frame = make_frame()
    mac = bytes.fromhex("90e5b1d0ba98")
    data = encode_udp_packet(7, 123_456_789, mac, frame)
    assert len(data) == UDP_HDR_LEN + len(frame.csi)
    pkt = decode_udp_packet(data)
    assert pkt == UdpPacket(
        seq=7,
        timestamp_us=123_456_789,
        rx_mac=mac,
        rssi=-45,
        channel=6,
        csi=frame.csi,
        flags=0,
    )


def test_udp_seq_wraps_uint32() -> None:
    frame = make_frame()
    pkt = decode_udp_packet(encode_udp_packet(2**32 + 5, 100, bytes(6), frame))
    assert pkt is not None
    assert pkt.seq == 5


def test_encode_rejects_bad_mac_length() -> None:
    with pytest.raises(ValueError, match="rx_mac must be 6 bytes"):
        encode_udp_packet(0, 0, b"\x01\x02", make_frame())


def test_decode_rejects_malformed_packets() -> None:
    good = encode_udp_packet(1, 1, bytes(6), make_frame())
    assert decode_udp_packet(b"") is None
    assert decode_udp_packet(b"XX" + good[2:]) is None  # bad magic
    assert decode_udp_packet(good[:2] + b"\xf0" + good[3:]) is None  # non-v1 version
    assert decode_udp_packet(good[:-1]) is None  # truncated payload
    assert decode_udp_packet(good + b"\x00") is None  # trailing bytes


def test_parse_info_mac() -> None:
    line = (
        "#INFO,fw=csi_rx,frame_ver=2,rx_mac=90:e5:b1:d0:ba:98,"
        "tx_ssid=CSI_TX_D99FA8,tx_bssid=e2:72:a1:d9:9f:a8,ch=6"
    )
    assert parse_info_mac(line) == bytes.fromhex("90e5b1d0ba98")
    assert parse_info_mac("# streaming") is None


def test_parse_remote_command_whitelist() -> None:
    assert parse_remote_command(b"CMD:CAL_GAIN\n") == b"CAL_GAIN\n"
    assert parse_remote_command(b"CMD:CAL_GAIN 2\n") == b"CAL_GAIN 2\n"
    assert parse_remote_command(b"CMD:GAIN_AUTO\n") == b"GAIN_AUTO\n"
    assert parse_remote_command(b"CMD:PAIR\n") is None
    assert parse_remote_command(b"CMD:CAL_GAIN 15\n") is None
    assert parse_remote_command(b"CAL_GAIN\n") is None
    assert parse_remote_command(b"\xff\xfe") is None


def test_protocol_has_no_top_level_serial_import() -> None:
    import csi_gateway.protocol as protocol_mod

    assert "serial" not in protocol_mod.__dict__
    assert "serial" not in sys.modules or sys.modules["serial"] is not protocol_mod.__dict__.get(
        "serial"
    )
