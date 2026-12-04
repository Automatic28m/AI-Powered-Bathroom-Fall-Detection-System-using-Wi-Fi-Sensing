"""Configuration loading from /etc/csi-gateway.conf, environment variables, and CLI args."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from csi_gateway.protocol import UDP_PORT

DEFAULT_CONFIG_PATH = Path("/etc/csi-gateway.conf")
DEFAULT_SERIAL_PORT = "/dev/ttyUSB0"
DEFAULT_SERIAL_BAUD = 921600
DEFAULT_REPORT_INTERVAL_S = 10.0
DEFAULT_RECONNECT_DELAY_S = 2.0
DEFAULT_LOG_LEVEL = "INFO"


@dataclass(frozen=True)
class GatewayConfig:
    """Runtime settings for the CSI gateway service."""

    server_host: str
    server_port: int = UDP_PORT
    serial_port: str = DEFAULT_SERIAL_PORT
    serial_baud: int = DEFAULT_SERIAL_BAUD
    report_interval_s: float = DEFAULT_REPORT_INTERVAL_S
    reconnect_delay_s: float = DEFAULT_RECONNECT_DELAY_S
    log_level: str = DEFAULT_LOG_LEVEL


def parse_conf_file(path: Path) -> dict[str, str]:
    """Parse a simple KEY=VALUE config file (ignoring blank lines and '#' comments)."""
    if not path.is_file():
        return {}
    values: dict[str, str] = {}
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key:
            values[key] = val
    return values


def load_config(
    config_path: Path | None = DEFAULT_CONFIG_PATH,
    env: dict[str, str] | None = None,
    overrides: dict[str, str | int | float | None] | None = None,
) -> GatewayConfig:
    """Load config with precedence: CLI overrides > env vars > config file > defaults."""
    file_vals = parse_conf_file(config_path) if config_path is not None else {}
    env_vals = os.environ if env is None else env
    cli_vals = overrides or {}

    def get_str(cli_key: str, env_key: str, default: str | None = None) -> str | None:
        if cli_vals.get(cli_key) is not None:
            return str(cli_vals[cli_key])
        if env_key in env_vals and env_vals[env_key] != "":
            return env_vals[env_key]
        if env_key in file_vals and file_vals[env_key] != "":
            return file_vals[env_key]
        return default

    server_host = get_str("server_host", "CSI_SERVER_HOST")
    if not server_host:
        raise ValueError(
            "Server host is required (set CSI_SERVER_HOST, /etc/csi-gateway.conf, or --server)"
        )

    server_port_raw = get_str("server_port", "CSI_SERVER_PORT", str(UDP_PORT))
    serial_port = get_str("serial_port", "CSI_SERIAL_PORT", DEFAULT_SERIAL_PORT)
    serial_baud_raw = get_str("serial_baud", "CSI_SERIAL_BAUD", str(DEFAULT_SERIAL_BAUD))
    report_s_raw = get_str(
        "report_interval_s", "CSI_REPORT_INTERVAL_S", str(DEFAULT_REPORT_INTERVAL_S)
    )
    reconnect_s_raw = get_str(
        "reconnect_delay_s", "CSI_RECONNECT_DELAY_S", str(DEFAULT_RECONNECT_DELAY_S)
    )
    log_level = get_str("log_level", "CSI_LOG_LEVEL", DEFAULT_LOG_LEVEL)

    assert server_port_raw is not None
    assert serial_port is not None
    assert serial_baud_raw is not None
    assert report_s_raw is not None
    assert reconnect_s_raw is not None
    assert log_level is not None

    return GatewayConfig(
        server_host=server_host,
        server_port=int(server_port_raw),
        serial_port=serial_port,
        serial_baud=int(serial_baud_raw),
        report_interval_s=float(report_s_raw),
        reconnect_delay_s=float(reconnect_s_raw),
        log_level=log_level.upper(),
    )
