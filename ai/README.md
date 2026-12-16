# AI service

Signal processing (`service/`), training scripts (`training_nitro/`) and fall alerts (`service/alerts/`). Python 3.11 or newer.

## Install and test

    pip install -e ".[dev]"
    pytest

## Email alerts

Copy `.env.example` to `.env` and fill in the mail account (Gmail needs 2-step verification and an app password).

    python -m service.alerts demo --to you@example.com --dry-run   # print the mail
    python -m service.alerts demo --to you@example.com             # mock fall, real mail
    python -m service.alerts send --event-id 12                    # event from the database
    python -m service.alerts watch                                 # every new event

A bathroom is mailed once per `ALERT_COOLDOWN_S`, and no more than `ALERT_DAILY_LIMIT` mails go out in 24 hours.
Every attempt is recorded in `alert_deliveries`.
