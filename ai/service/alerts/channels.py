"""Ways of reaching a person. A new one (LINE, SMS) only needs `name` and `send` (NF-5)."""

import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, make_msgid
from typing import Protocol
from zoneinfo import ZoneInfo

from service.alerts.config import Config
from service.alerts.models import FallAlert, Recipient

LOCAL_TIME = ZoneInfo("Asia/Bangkok")


class Channel(Protocol):
    name: str

    def send(self, alert: FallAlert, to: Recipient) -> None:
        """Hands the alert over, or raises."""


class PermanentError(Exception):
    """Trying again cannot help (wrong password, refused address)."""


def one_line(text: str) -> str:
    return " ".join(text.split())


def build_email(alert: FallAlert, to: Recipient, sender: str, dashboard_url: str) -> EmailMessage:
    when = alert.detected_at.astimezone(LOCAL_TIME)
    date = f"{when.day:02d}/{when.month:02d}/{when.year + 543}"
    place = f"{one_line(alert.bathroom)} ({one_line(alert.house)})"
    lines = [
        f"เรียน คุณ{one_line(to.full_name)}",
        "",
        f"ระบบ FallWatch ตรวจพบเหตุการณ์ที่อาจเป็นการล้มที่ {place}",
        f"วันที่ {date} เวลา {when:%H:%M:%S} น.",
        f"ค่าความมั่นใจของระบบ: {alert.confidence:.0%}",
        "",
        "กรุณาติดต่อหรือเข้าไปตรวจสอบผู้ใช้ห้องน้ำโดยเร็ว",
    ]
    if dashboard_url:
        lines.append(f"ดูรายละเอียดได้ที่ {dashboard_url}")
    lines += ["", "ข้อความนี้ส่งโดยอัตโนมัติ ระบบอาจแจ้งเตือนคลาดเคลื่อนได้"]

    message = EmailMessage()
    message["Subject"] = f"[FallWatch] ตรวจพบการล้มที่ {place}"
    message["From"] = formataddr(("FallWatch", sender))
    message["To"] = to.email
    message["Message-ID"] = make_msgid(domain="fallwatch.local")
    message.set_content("\n".join(lines))
    return message


class EmailChannel:
    name = "email"

    def __init__(self, config: Config, timeout: float = 8.0):
        self.config = config
        self.timeout = timeout

    def send(self, alert: FallAlert, to: Recipient) -> None:
        c = self.config
        if not c.sender:
            raise PermanentError("no sender address: set SMTP_USER or SMTP_FROM")
        message = build_email(alert, to, c.sender, c.dashboard_url)
        context = ssl.create_default_context()
        try:
            if c.security == "ssl":
                server = smtplib.SMTP_SSL(c.host, c.port, timeout=self.timeout, context=context)
            else:
                server = smtplib.SMTP(c.host, c.port, timeout=self.timeout)
            with server:
                if c.security == "starttls":
                    server.starttls(context=context)
                if c.password:
                    if c.security == "none":
                        raise PermanentError("refusing to send a password without encryption")
                    # one mechanism only: login() tries the next one after a refusal, and Gmail
                    # then drops the connection, which hides "wrong password" behind a retry
                    server.ehlo_or_helo_if_needed()
                    server.user, server.password = c.user, c.password
                    server.auth("PLAIN", server.auth_plain)
                server.send_message(message)
        except (smtplib.SMTPAuthenticationError, smtplib.SMTPRecipientsRefused) as e:
            raise PermanentError(f"{type(e).__name__}: {e}") from e
