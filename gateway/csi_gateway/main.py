"""CLI entrypoint for the Raspberry Pi CSI gateway service."""

from __future__ import annotations

import argparse
import logging
import signal
import socket
import sys
import time
from pathlib import Path

from csi_gateway.config import DEFAULT_CONFIG_PATH, GatewayConfig, load_config
from csi_gateway.forwarder import Forwarder
from csi_gateway.protocol import open_quiet, parse_remote_command

log = logging.getLogger(__name__)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="csi-gateway",
        description="Forward ESP32-S3 CSI serial frames to the edge server over UDP (v1).",
    )
    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_CONFIG_PATH,
        help="Path to KEY=VALUE config file (default: /etc/csi-gateway.conf)",
    )
    parser.add_argument("--server", dest="server_host", help="Edge server IP or hostname")
    parser.add_argument("--port", dest="server_port", type=int, help="Edge server UDP port")
    parser.add_argument(
        "--serial", dest="serial_port", help="Serial device path (e.g. /dev/ttyUSB0)"
    )
    parser.add_argument("--baud", dest="serial_baud", type=int, help="Serial baud rate")
    parser.add_argument(
        "--report-interval-s",
        type=float,
        help="Seconds between periodic stats log lines",
    )
    parser.add_argument("--log-level", help="Logging level (DEBUG, INFO, WARNING, ERROR)")
    return parser


def _configure_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level, logging.INFO),
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        stream=sys.stdout,
    )


def _format_mac(mac: bytes) -> str:
    return ":".join(f"{b:02x}" for b in mac)


def _log_stats(fw: Forwarder, label: str = "stats") -> None:
    log.info(
        "%s: frames=%d duplicates=%d sent=%d send_errors=%d checksum_errors=%d rx_mac=%s",
        label,
        fw.frames_read,
        fw.duplicates,
        fw.sent,
        fw.send_errors,
        fw.checksum_errors,
        _format_mac(fw.rx_mac),
    )


def run_gateway(cfg: GatewayConfig) -> int:
    """Run the forwarding loop with automatic serial reconnection until interrupted."""
    stop = False

    def _handle_stop(signum: int, _frame: object) -> None:
        nonlocal stop
        log.info("Received signal %d, shutting down", signum)
        stop = True

    signal.signal(signal.SIGTERM, _handle_stop)
    signal.signal(signal.SIGINT, _handle_stop)

    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.connect((cfg.server_host, cfg.server_port))
    # Never let a stalled Wi-Fi queue block serial reads; BlockingIOError counts as a send error.
    sock.setblocking(False)

    fw = Forwarder(sock.send, clock_us=lambda: time.time_ns() // 1000)
    log.info(
        "Starting gateway: %s (%d baud) -> udp://%s:%d",
        cfg.serial_port,
        cfg.serial_baud,
        cfg.server_host,
        cfg.server_port,
    )

    next_report = time.monotonic() + cfg.report_interval_s
    port = None

    try:
        while not stop:
            if port is None:
                try:
                    port = open_quiet(cfg.serial_port, cfg.serial_baud)
                    log.info("Opened serial port %s at %d baud", cfg.serial_port, cfg.serial_baud)
                except OSError as exc:
                    log.warning(
                        "Cannot open serial port %s (%s); retrying in %.1f s",
                        cfg.serial_port,
                        exc,
                        cfg.reconnect_delay_s,
                    )
                    time.sleep(cfg.reconnect_delay_s)
                    continue

            try:
                data = port.read(4096)
            except OSError as exc:
                log.warning(
                    "Serial read failed on %s (%s); reconnecting in %.1f s",
                    cfg.serial_port,
                    exc,
                    cfg.reconnect_delay_s,
                )
                try:
                    port.close()
                except OSError:
                    pass
                port = None
                time.sleep(cfg.reconnect_delay_s)
                continue

            if data:
                for line in fw.feed(data):
                    log.info("rx: %s", line)

            while True:
                try:
                    cmd_pkt = sock.recv(256)
                except OSError:
                    break
                cmd = parse_remote_command(cmd_pkt)
                if cmd is None:
                    continue
                try:
                    port.write(cmd)
                    port.flush()
                    log.info("Forwarded remote command to Rx: %s", cmd.decode("ascii").strip())
                except OSError as exc:
                    log.warning("Failed to write command to Rx (%s)", exc)
                    break

            now = time.monotonic()
            if now >= next_report:
                next_report = now + cfg.report_interval_s
                _log_stats(fw)
    finally:
        if port is not None:
            try:
                port.close()
            except OSError:
                pass
        sock.close()
        _log_stats(fw, label="final")

    return 0


def main(argv: list[str] | None = None) -> int:
    """Parse CLI arguments, load configuration, and start the gateway service."""
    args = _build_parser().parse_args(argv)
    overrides = {
        "server_host": args.server_host,
        "server_port": args.server_port,
        "serial_port": args.serial_port,
        "serial_baud": args.serial_baud,
        "report_interval_s": args.report_interval_s,
        "log_level": args.log_level,
    }
    try:
        cfg = load_config(config_path=args.config, overrides=overrides)
    except ValueError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 2

    _configure_logging(cfg.log_level)
    return run_gateway(cfg)


if __name__ == "__main__":
    sys.exit(main())
