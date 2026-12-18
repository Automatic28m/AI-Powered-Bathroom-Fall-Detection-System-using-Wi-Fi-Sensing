"""The one door the rest of the service uses.

    from service.alerts import AlertService

    alerts = AlertService.from_env()     # once, at start-up
    alerts.notify(event_id)              # after the fall_events row is committed
    alerts.close()                       # at shutdown

`notify` returns at once and never raises: detection must go on when mail is broken or not set up.
"""

import logging
import os
from concurrent.futures import Future
from datetime import UTC, datetime, timedelta

from service.alerts.channels import Channel, EmailChannel
from service.alerts.config import Config, load_env_file
from service.alerts.dispatcher import Dispatcher, Store
from service.alerts.store import PostgresStore

log = logging.getLogger(__name__)


class AlertService:
    def __init__(self, dispatcher: Dispatcher | None):
        self.dispatcher = dispatcher

    @classmethod
    def build(cls, store: Store, channel: Channel, config: Config) -> "AlertService":
        return cls(Dispatcher(store, channel, config.cooldown_s, config.daily_limit))

    @classmethod
    def from_env(cls) -> "AlertService":
        """Reads ai/.env. Missing settings switch alerts off with a message, nothing more."""
        try:
            load_env_file()
            config = Config.from_env()
            url = os.environ.get("DATABASE_URL", "")
            missing = [
                name
                for name, value in (
                    ("DATABASE_URL", url),
                    ("SMTP_USER or SMTP_FROM", config.sender),
                    ("SMTP_PASS", config.password or config.security == "none"),
                )
                if not value
            ]
            if missing:
                log.error("email alerts are OFF, not set: %s", ", ".join(missing))
                return cls(None)
            return cls.build(PostgresStore(url), EmailChannel(config), config)
        except Exception:
            log.exception("email alerts are OFF")
            return cls(None)

    @property
    def enabled(self) -> bool:
        return self.dispatcher is not None

    def notify(self, event_id: int) -> Future | None:
        if self.dispatcher is None:
            log.warning("fall event %s: email alerts are off", event_id)
            return None
        try:
            return self.dispatcher.submit(event_id)
        except Exception:
            log.exception("fall event %s: alert not queued", event_id)
            return None

    def recover(self, max_age: timedelta = timedelta(minutes=10)) -> int:
        """Queues recent events nobody was told about, such as those saved while we were down."""
        if self.dispatcher is None:
            return 0
        try:
            missed = self.dispatcher.store.undelivered(datetime.now(UTC) - max_age)
        except Exception:
            log.exception("could not look for missed events")
            return 0
        for event_id in missed:
            self.notify(event_id)
        return len(missed)

    def close(self) -> None:
        """Waits for queued mail."""
        if self.dispatcher is not None:
            self.dispatcher.close()
