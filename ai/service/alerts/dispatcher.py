"""Sends one fall event to everyone watching that bathroom and records the outcome."""

import logging
import time
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import datetime, timedelta
from typing import Protocol

from service.alerts.channels import Channel, PermanentError
from service.alerts.models import FallAlert, Recipient

log = logging.getLogger(__name__)
RETRY_DELAYS_S = (1.0, 2.0)  # three attempts in all


class Store(Protocol):
    def alert(self, event_id: int) -> FallAlert | None: ...

    def recipients(self, bathroom_id: int) -> list[Recipient]:
        """Active accounts watching the bathroom with alerts on."""

    def was_sent(self, event_id: int, account_id: int, channel: str) -> bool: ...

    def alerted_recently(self, alert: FallAlert, since: datetime) -> bool:
        """True if another event of this bathroom, detected after `since`, was sent out."""

    def sent_last_day(self, channel: str) -> int: ...

    def undelivered(self, since: datetime) -> list[int]:
        """Events detected after `since` with no delivery recorded, oldest first."""

    def record(self, event_id: int, account_id: int, channel: str, error: str | None) -> None: ...


class Dispatcher:
    def __init__(
        self,
        store: Store,
        channel: Channel,
        cooldown_s: int,
        daily_limit: int,
        sleep: Callable[[float], None] = time.sleep,
    ):
        self.store = store
        self.channel = channel
        self.cooldown = timedelta(seconds=cooldown_s)
        self.daily_limit = daily_limit
        self.sleep = sleep
        # one worker: events are handled in order, so cooldown and limit cannot race
        self.pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="alerts")

    def submit(self, event_id: int) -> Future:
        """Queues the event so that detection never waits for a mail server."""
        future = self.pool.submit(self.handle, event_id)
        future.add_done_callback(self._log_failure)
        return future

    def close(self) -> None:
        self.pool.shutdown(wait=True)

    @staticmethod
    def _log_failure(future: Future) -> None:
        if error := future.exception():
            log.error("alert failed", exc_info=error)

    def handle(self, event_id: int) -> dict[int, str]:
        """Returns the outcome per account: sent, failed, duplicate or limit."""
        alert = self.store.alert(event_id)
        if alert is None:
            log.warning("fall event %s does not exist", event_id)
            return {}
        if self.store.alerted_recently(alert, alert.detected_at - self.cooldown):
            log.info("event %s: bathroom %s is in cooldown", event_id, alert.bathroom_id)
            return {}
        outcome = {}
        for to in self.store.recipients(alert.bathroom_id):
            name = self.channel.name
            if self.store.was_sent(event_id, to.account_id, name):
                outcome[to.account_id] = "duplicate"
            elif self.store.sent_last_day(name) >= self.daily_limit:
                log.error("daily alert limit %s reached", self.daily_limit)
                outcome[to.account_id] = "limit"
            else:
                error = self._deliver(alert, to)
                self.store.record(event_id, to.account_id, name, error)
                outcome[to.account_id] = "failed" if error else "sent"
        return outcome

    def _deliver(self, alert: FallAlert, to: Recipient) -> str | None:
        """None when handed over, otherwise the last error."""
        delays = iter(RETRY_DELAYS_S)
        while True:
            try:
                self.channel.send(alert, to)
                return None
            except PermanentError as e:
                return str(e)
            except Exception as e:  # noqa: BLE001 - one bad address must not stop the others
                delay = next(delays, None)
                if delay is None:
                    return f"{type(e).__name__}: {e}"
                log.warning("send to account %s failed, retrying: %s", to.account_id, e)
                self.sleep(delay)
