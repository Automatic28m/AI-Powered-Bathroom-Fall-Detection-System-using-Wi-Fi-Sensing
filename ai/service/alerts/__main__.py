"""Try the alerts by hand (run from the ai folder).

python -m service.alerts demo --to you@example.com --dry-run   print the mail, send nothing
python -m service.alerts demo --to you@example.com             mock fall, real mail
python -m service.alerts send --event-id 12                    one event from the database
python -m service.alerts watch                                 every new event in the database
"""

import argparse
import logging
import os
import sys
import time
from datetime import UTC, datetime

from service.alerts.api import AlertService
from service.alerts.channels import EmailChannel, build_email
from service.alerts.config import Config, load_env_file
from service.alerts.dispatcher import Dispatcher
from service.alerts.models import FallAlert, Recipient
from service.alerts.store import MemoryStore

log = logging.getLogger(__name__)


def mock_alert() -> FallAlert:
    return FallAlert(1, 1, "ห้องน้ำทดสอบ", "บ้านจำลอง", datetime.now(UTC), 0.92)


def watch(retry_s: float = 5.0) -> int:
    """Sends every new fall event, and comes back by itself when the database restarts."""
    import psycopg

    alerts = AlertService.from_env()
    if not alerts.enabled:
        return 1
    url = os.environ["DATABASE_URL"].split("?schema=")[0]
    try:
        while True:
            try:
                with psycopg.connect(url, autocommit=True, connect_timeout=5) as listener:
                    listener.execute("LISTEN fall_events")
                    alerts.recover()  # after LISTEN, so no event can fall in between
                    print("waiting for new fall events (Ctrl+C to stop)", flush=True)
                    for notice in listener.notifies():
                        alerts.notify(int(notice.payload))
            except psycopg.OperationalError as e:
                log.error("database lost, retrying in %.0f s: %s", retry_s, e)
                time.sleep(retry_s)
    except KeyboardInterrupt:
        alerts.close()
    return 0


def demo(config: Config, to: str, dry_run: bool) -> int:
    recipient = Recipient(1, to, "ผู้ทดสอบ")
    alert = mock_alert()
    if dry_run:
        print(
            build_email(alert, recipient, config.sender or to, config.dashboard_url).get_content()
        )
        return 0
    store = MemoryStore([alert], {alert.bathroom_id: [recipient]})
    dispatcher = Dispatcher(store, EmailChannel(config), config.cooldown_s, config.daily_limit)
    started = time.monotonic()
    outcome = dispatcher.handle(alert.event_id)
    print(f"{outcome.get(1)} in {time.monotonic() - started:.1f} s")
    if error := store.deliveries[0][3]:
        print(error)
        return 1
    return 0


def main() -> int:
    load_env_file()
    parser = argparse.ArgumentParser(prog="python -m service.alerts")
    commands = parser.add_subparsers(dest="command", required=True)
    one = commands.add_parser("demo", help="mock fall event")
    one.add_argument("--to", default=os.environ.get("ALERT_TEST_TO"))
    one.add_argument("--dry-run", action="store_true")
    commands.add_parser("send", help="an event in the database").add_argument(
        "--event-id", type=int, required=True
    )
    commands.add_parser("watch", help="send every new event")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    config = Config.from_env()

    if args.command == "demo":
        if not args.to:
            parser.error("give --to or set ALERT_TEST_TO")
        return demo(config, args.to, args.dry_run)

    if args.command == "watch":
        return watch()
    alerts = AlertService.from_env()
    if not alerts.enabled:
        return 1
    outcome = alerts.dispatcher.handle(args.event_id)
    print(outcome or "nothing to send")
    return int("failed" in outcome.values())


if __name__ == "__main__":
    sys.exit(main())
