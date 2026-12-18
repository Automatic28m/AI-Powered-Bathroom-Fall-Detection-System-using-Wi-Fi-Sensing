import smtplib
import socketserver
import threading
from datetime import UTC, datetime, timedelta
from email import message_from_bytes, policy

import pytest

from service.alerts import AlertService, api
from service.alerts.channels import EmailChannel, PermanentError, build_email
from service.alerts.config import Config
from service.alerts.dispatcher import Dispatcher
from service.alerts.models import FallAlert, Recipient
from service.alerts.store import MemoryStore

NOW = datetime(2026, 12, 11, 3, 4, 5, tzinfo=UTC)
ANN = Recipient(1, "ann@example.com", "Ann")
BOB = Recipient(2, "bob@example.com", "Bob")


def event(event_id, seconds=0, bathroom_id=7):
    when = NOW + timedelta(seconds=seconds)
    return FallAlert(event_id, bathroom_id, "Bath", "House", when, 0.91)


class Channel:
    name = "email"

    def __init__(self, *errors):
        self.errors = list(errors)
        self.sent = []

    def send(self, alert, to):
        if self.errors:
            raise self.errors.pop(0)
        self.sent.append((alert.event_id, to.account_id))


def dispatcher(store, channel, limit=100):
    return Dispatcher(store, channel, cooldown_s=60, daily_limit=limit, sleep=lambda s: None)


def test_every_watcher_gets_one_mail_per_event():
    store, channel = MemoryStore([event(1)], {7: [ANN, BOB]}), Channel()
    send = dispatcher(store, channel)
    assert send.handle(1) == {1: "sent", 2: "sent"}
    assert send.handle(1) == {1: "duplicate", 2: "duplicate"}
    assert channel.sent == [(1, 1), (1, 2)]


def test_cooldown_is_per_bathroom():
    events = [event(1), event(2, 30), event(3, 61), event(4, 30, bathroom_id=8)]
    store, channel = MemoryStore(events, {7: [ANN], 8: [ANN]}), Channel()
    send = dispatcher(store, channel)
    for event_id in (1, 2, 3, 4):
        send.handle(event_id)
    assert [e for e, _ in channel.sent] == [1, 3, 4]


def test_temporary_errors_are_retried():
    store, channel = MemoryStore([event(1)], {7: [ANN]}), Channel(OSError(), OSError())
    assert dispatcher(store, channel).handle(1) == {1: "sent"}


def test_failure_is_recorded_and_does_not_stop_the_others():
    store = MemoryStore([event(1)], {7: [ANN, BOB]})
    assert dispatcher(store, Channel(PermanentError("refused"))).handle(1) == {
        1: "failed",
        2: "sent",
    }
    assert store.deliveries[0][3] == "refused"


def test_daily_limit_stops_sending():
    store, channel = MemoryStore([event(1)], {7: [ANN, BOB]}), Channel()
    assert dispatcher(store, channel, limit=1).handle(1) == {1: "sent", 2: "limit"}


def test_message_text_and_headers():
    alert = FallAlert(1, 7, "Bath\r\nBcc: x@evil.example", "House", NOW, 0.91)
    message = build_email(alert, ANN, "system@example.com", "https://example.com")
    assert message["Bcc"] is None
    assert "\n" not in message["Subject"]
    text = message.get_content()
    assert "11/12/2569" in text and "10:04:05" in text and "91%" in text


class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        self.wfile.write(b"220 test\r\n")
        while line := self.rfile.readline():
            command = line[:4].upper()
            if command == b"DATA":
                self.wfile.write(b"354 go\r\n")
                data = b""
                while (part := self.rfile.readline()) != b".\r\n":
                    data += part
                self.server.mail.append(data)
            self.wfile.write(b"221 bye\r\n" if command == b"QUIT" else b"250 ok\r\n")
            if command == b"QUIT":
                return


@pytest.fixture
def mail_server():
    with socketserver.ThreadingTCPServer(("127.0.0.1", 0), Handler) as server:
        server.mail = []
        threading.Thread(target=server.serve_forever, daemon=True).start()
        yield server
        server.shutdown()


def config(port, password="", security="none"):
    return Config(
        "127.0.0.1",
        port,
        "u",
        password,
        "system@example.com",
        security,
        "",
        cooldown_s=60,
        daily_limit=100,
    )


def test_mail_reaches_an_smtp_server(mail_server):
    EmailChannel(config(mail_server.server_address[1])).send(event(1), ANN)
    received = message_from_bytes(mail_server.mail[0], policy=policy.default)
    assert received["To"] == "ann@example.com"
    assert "Bath (House)" in received["Subject"]


def test_password_is_never_sent_unencrypted(mail_server):
    with pytest.raises(PermanentError):
        EmailChannel(config(mail_server.server_address[1], password="secret")).send(event(1), ANN)
    assert mail_server.mail == []


def test_wrong_password_is_reported_once_and_not_retried(monkeypatch):
    attempts = []

    class Refusing:
        def __init__(self, *args, **kwargs):
            self.user = self.password = None

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self, context):
            pass

        def ehlo_or_helo_if_needed(self):
            pass

        def auth_plain(self, challenge=None):
            return ""

        def auth(self, mechanism, authobject):
            attempts.append(mechanism)
            raise smtplib.SMTPAuthenticationError(535, b"BadCredentials")

    monkeypatch.setattr(smtplib, "SMTP", Refusing)
    channel = EmailChannel(config(587, password="wrong", security="starttls"))
    store = MemoryStore([event(1)], {7: [ANN]})
    assert dispatcher(store, channel).handle(1) == {1: "failed"}
    assert attempts == ["PLAIN"]
    assert "535" in store.deliveries[0][3]


def test_notify_sends_in_the_background():
    store, channel = MemoryStore([event(1)], {7: [ANN]}), Channel()
    alerts = AlertService(dispatcher(store, channel))
    future = alerts.notify(1)
    alerts.close()
    assert future.result() == {1: "sent"}
    assert alerts.notify(1) is None  # closed: logged, not raised


def test_missing_settings_switch_alerts_off_without_raising(monkeypatch):
    monkeypatch.setattr(api, "load_env_file", lambda: None)
    for name in ("DATABASE_URL", "SMTP_USER", "SMTP_FROM", "SMTP_PASS", "SMTP_SECURITY"):
        monkeypatch.delenv(name, raising=False)
    alerts = AlertService.from_env()
    assert not alerts.enabled
    assert alerts.notify(1) is None and alerts.recover() == 0
    alerts.close()


def test_recover_sends_only_recent_events_nobody_heard_of():
    now = datetime.now(UTC)
    old = FallAlert(1, 7, "Bath", "House", now - timedelta(hours=1), 0.9)
    new = FallAlert(2, 7, "Bath", "House", now - timedelta(minutes=1), 0.9)
    channel = Channel()
    alerts = AlertService(dispatcher(MemoryStore([old, new], {7: [ANN]}), channel))
    assert alerts.recover() == 1
    alerts.close()
    assert channel.sent == [(2, 1)]
