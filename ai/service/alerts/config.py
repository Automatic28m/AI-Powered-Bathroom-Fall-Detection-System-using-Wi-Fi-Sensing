"""Alert settings from the environment (see ai/.env.example)."""

import os
from dataclasses import dataclass
from pathlib import Path

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
SECURITY = ("starttls", "ssl", "none")


def load_env_file(path: Path = ENV_FILE) -> None:
    """Adds KEY=value lines of ai/.env to the environment. Real variables win."""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.strip().partition("=")
        if sep and not key.startswith("#"):
            os.environ.setdefault(key.strip(), value.strip().strip("\"'"))


@dataclass(frozen=True)
class Config:
    host: str
    port: int
    user: str
    password: str
    sender: str
    security: str
    dashboard_url: str
    cooldown_s: int
    daily_limit: int

    @classmethod
    def from_env(cls) -> "Config":
        env = os.environ.get
        security = env("SMTP_SECURITY", "starttls")
        if security not in SECURITY:
            raise ValueError(f"SMTP_SECURITY must be one of {SECURITY}")
        user = env("SMTP_USER", "")
        return cls(
            host=env("SMTP_HOST", "smtp.gmail.com"),
            port=int(env("SMTP_PORT", "587")),
            user=user,
            # Google shows app passwords in groups of four; the spaces are not part of it
            password=env("SMTP_PASS", "").replace(" ", ""),
            sender=env("SMTP_FROM", "") or user,
            security=security,
            dashboard_url=env("ALERT_DASHBOARD_URL", ""),
            cooldown_s=int(env("ALERT_COOLDOWN_S", "60")),
            daily_limit=int(env("ALERT_DAILY_LIMIT", "100")),
        )
