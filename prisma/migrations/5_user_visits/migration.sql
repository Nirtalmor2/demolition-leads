-- מדידת זמן שהייה: כל ביקור רציף (דופק כל דקה, הפסקה של 10+ דקות פותחת ביקור חדש)
CREATE TABLE IF NOT EXISTS "UserVisit" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sessionIat" BIGINT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserVisit_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "UserVisit_name_sessionIat_lastSeenAt_idx" ON "UserVisit"("name", "sessionIat", "lastSeenAt");
CREATE INDEX IF NOT EXISTS "UserVisit_startedAt_idx" ON "UserVisit"("startedAt");
