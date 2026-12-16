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

from service.alerts.channels import EmailChannel, build_email
from service.alerts.config import Config, load_env_file
from service.alerts.dispatcher import Dispatcher
from service.alerts.models import FallAlert, Recipient
from service.alerts.store import MemoryStore, PostgresStore


def mock_alert() -> FallAlert:
    return FallAlert(1, 1, "ห้องน้ำทดสอบ", "บ้านจำลอง", datetime.now(UTC), 0.92)


def database() -> PostgresStore:
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("DATABASE_URL is not set (see ai/.env.example)")
    # Prisma adds ?schema=public, which PostgreSQL itself does not know
    return PostgresStore(url.split("?schema=")[0])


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

    store = database()
    dispatcher = Dispatcher(store, EmailChannel(config), config.cooldown_s, config.daily_limit)
    if args.command == "send":
        outcome = dispatcher.handle(args.event_id)
        print(outcome or "nothing to send")
        return int("failed" in outcome.values())

    listener = database()
    listener.connection.execute("LISTEN fall_events")
    print("waiting for new fall events (Ctrl+C to stop)")
    try:
        for notice in listener.connection.notifies():
            dispatcher.submit(int(notice.payload))
    except KeyboardInterrupt:
        dispatcher.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
