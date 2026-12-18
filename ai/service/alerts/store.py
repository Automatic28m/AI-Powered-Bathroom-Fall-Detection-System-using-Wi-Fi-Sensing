"""Where events and watchers come from: memory (mock data) or PostgreSQL."""

from datetime import UTC, datetime, timedelta

from service.alerts.models import FallAlert, Recipient


class MemoryStore:
    """Mock data for trying alerts without a database."""

    def __init__(self, alerts: list[FallAlert], watchers: dict[int, list[Recipient]]):
        self.alerts = {a.event_id: a for a in alerts}
        self.watchers = watchers
        self.deliveries: list[tuple[int, int, str, str | None, datetime]] = []

    def alert(self, event_id):
        return self.alerts.get(event_id)

    def recipients(self, bathroom_id):
        return self.watchers.get(bathroom_id, [])

    def was_sent(self, event_id, account_id, channel):
        return any(d[:4] == (event_id, account_id, channel, None) for d in self.deliveries)

    def alerted_recently(self, alert, since):
        return any(
            error is None
            and other != alert.event_id
            and self.alerts[other].bathroom_id == alert.bathroom_id
            and since < self.alerts[other].detected_at <= alert.detected_at
            for other, _, _, error, _ in self.deliveries
        )

    def sent_last_day(self, channel):
        since = datetime.now(UTC) - timedelta(days=1)
        return sum(d[2] == channel and d[3] is None and d[4] > since for d in self.deliveries)

    def undelivered(self, since):
        done = {d[0] for d in self.deliveries}
        missed = [
            a for a in self.alerts.values() if a.detected_at > since and a.event_id not in done
        ]
        return [a.event_id for a in sorted(missed, key=lambda a: a.detected_at)]

    def record(self, event_id, account_id, channel, error):
        self.deliveries.append((event_id, account_id, channel, error, datetime.now(UTC)))


class PostgresStore:
    """The tables created by web/prisma. Only alert_deliveries is written."""

    def __init__(self, url: str):
        # Prisma adds ?schema=public, which PostgreSQL itself does not know
        self.url = url.split("?schema=")[0]
        self.connection = None  # opened on first use, reopened after the server went away

    def close(self):
        if self.connection is not None:
            self.connection.close()
            self.connection = None

    def execute(self, query: str, params=()):
        import psycopg  # only needed with a database

        for last_try in (False, True):
            try:
                if self.connection is None or self.connection.closed:
                    self.connection = psycopg.connect(self.url, autocommit=True, connect_timeout=5)
                return self.connection.execute(query, params)
            except psycopg.OperationalError:
                self.close()
                if last_try:
                    raise

    def _rows(self, query: str, *params):
        return self.execute(query, params).fetchall()

    def alert(self, event_id):
        rows = self._rows(
            """SELECT e.id, b.id, b.name, h.name, e.detected_at, e.confidence
               FROM fall_events e
               JOIN bathrooms b ON b.id = e.bathroom_id
               JOIN houses h ON h.id = b.house_id
               WHERE e.id = %s""",
            event_id,
        )
        return FallAlert(*rows[0]) if rows else None

    def recipients(self, bathroom_id):
        rows = self._rows(
            """SELECT a.id, a.email, a.full_name
               FROM bathroom_watchers w JOIN accounts a ON a.id = w.account_id
               WHERE w.bathroom_id = %s AND w.alerts_enabled AND a.is_active
               ORDER BY a.id""",
            bathroom_id,
        )
        return [Recipient(*row) for row in rows]

    def was_sent(self, event_id, account_id, channel):
        return bool(
            self._rows(
                """SELECT 1 FROM alert_deliveries
                   WHERE fall_event_id = %s AND account_id = %s AND channel = %s
                     AND status = 'sent' LIMIT 1""",
                event_id,
                account_id,
                channel,
            )
        )

    def alerted_recently(self, alert, since):
        return bool(
            self._rows(
                """SELECT 1 FROM alert_deliveries d JOIN fall_events e ON e.id = d.fall_event_id
                   WHERE e.bathroom_id = %s AND e.id <> %s AND d.status = 'sent'
                     AND e.detected_at > %s AND e.detected_at <= %s LIMIT 1""",
                alert.bathroom_id,
                alert.event_id,
                since,
                alert.detected_at,
            )
        )

    def sent_last_day(self, channel):
        return self._rows(
            """SELECT count(*) FROM alert_deliveries
               WHERE channel = %s AND status = 'sent' AND sent_at > now() - interval '1 day'""",
            channel,
        )[0][0]

    def undelivered(self, since):
        rows = self._rows(
            """SELECT e.id FROM fall_events e
               WHERE e.detected_at > %s
                 AND NOT EXISTS (SELECT 1 FROM alert_deliveries d WHERE d.fall_event_id = e.id)
               ORDER BY e.detected_at""",
            since,
        )
        return [row[0] for row in rows]

    def record(self, event_id, account_id, channel, error):
        self.execute(
            """INSERT INTO alert_deliveries
                   (fall_event_id, account_id, channel, status, sent_at, error)
               VALUES (%s, %s, %s, %s::"AlertStatus", CASE WHEN %s THEN now() END, %s)""",
            (event_id, account_id, channel, "failed" if error else "sent", error is None, error),
        )
