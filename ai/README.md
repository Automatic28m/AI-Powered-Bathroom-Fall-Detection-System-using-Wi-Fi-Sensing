# AI service

Signal processing (`service/`), training scripts (`training_nitro/`) and fall alerts (`service/alerts/`). Python 3.11 or newer.

## Install and test

    pip install -e ".[dev]"
    pytest

## Email alerts

### Plugging it in

Either call it from the code that saves a fall event:

```python
from service.alerts import AlertService

alerts = AlertService.from_env()   # once, at start-up
alerts.recover()                   # optional: events saved while the service was down
alerts.notify(event_id)            # after the fall_events row is committed; returns at once
alerts.close()                     # at shutdown
```

or change no code and run `python -m service.alerts watch` next to it: any new row in `fall_events` is mailed.
Use one of the two, not both, or two processes may mail the same event.

It needs `DATABASE_URL` (tables from `web/prisma`), the mail account, and for each bathroom an active account
in `bathroom_watchers` with alerts on. Without the settings it logs `email alerts are OFF` and nothing else breaks.

### Trying it

Copy `.env.example` to `.env` and fill in the mail account (Gmail needs 2-step verification and an app password).

    python -m service.alerts demo --to you@example.com --dry-run   # print the mail
    python -m service.alerts demo --to you@example.com             # mock fall, real mail
    python -m service.alerts send --event-id 12                    # event from the database
    python -m service.alerts watch                                 # every new event

A bathroom is mailed once per `ALERT_COOLDOWN_S`, and no more than `ALERT_DAILY_LIMIT` mails go out in 24 hours.
Every attempt is recorded in `alert_deliveries`.
