-- 0004: the family's answer to a detected fall, real or false alarm.
-- Written by the web only. ai-service needs no change: fall_events is untouched.
CREATE TYPE "FallVerdict" AS ENUM ('real', 'false_alarm');

CREATE TABLE "fall_reviews" (
    "fall_event_id" INTEGER NOT NULL,
    "verdict" "FallVerdict" NOT NULL,
    "note" TEXT,
    "reviewed_by" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "fall_reviews_pkey" PRIMARY KEY ("fall_event_id")
);

ALTER TABLE "fall_reviews" ADD CONSTRAINT "fall_reviews_fall_event_id_fkey"
    FOREIGN KEY ("fall_event_id") REFERENCES "fall_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fall_reviews" ADD CONSTRAINT "fall_reviews_reviewed_by_fkey"
    FOREIGN KEY ("reviewed_by") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
