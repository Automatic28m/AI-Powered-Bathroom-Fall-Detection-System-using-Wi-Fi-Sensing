from __future__ import annotations

from pathlib import Path

import pytest

from csi_gateway.config import load_config


def test_loads_from_conf_file(tmp_path: Path) -> None:
    conf = tmp_path / "csi-gateway.conf"
    conf.write_text(
        "# comment\n"
        "CSI_SERVER_HOST=192.168.1.50\n"
        "CSI_SERVER_PORT=5006\n"
        "CSI_SERIAL_PORT=/dev/serial0\n"
        "CSI_SERIAL_BAUD=921600\n",
        encoding="utf-8",
    )
    cfg = load_config(config_path=conf, env={})
    assert cfg.server_host == "192.168.1.50"
    assert cfg.server_port == 5006
    assert cfg.serial_port == "/dev/serial0"
    assert cfg.serial_baud == 921600


def test_env_and_cli_override_precedence(tmp_path: Path) -> None:
    conf = tmp_path / "csi-gateway.conf"
    conf.write_text("CSI_SERVER_HOST=10.0.0.1\nCSI_SERVER_PORT=8105\n", encoding="utf-8")

    cfg = load_config(
        config_path=conf,
        env={"CSI_SERVER_HOST": "10.0.0.2", "CSI_SERVER_PORT": "5010"},
        overrides={"server_port": 5020},
    )
    assert cfg.server_host == "10.0.0.2"
    assert cfg.server_port == 5020


def test_default_server_port_is_8105(tmp_path: Path) -> None:
    cfg = load_config(config_path=tmp_path / "missing.conf", env={"CSI_SERVER_HOST": "10.0.0.1"})
    assert cfg.server_port == 8105


def test_missing_server_host_raises(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match="Server host is required"):
        load_config(config_path=tmp_path / "missing.conf", env={})
