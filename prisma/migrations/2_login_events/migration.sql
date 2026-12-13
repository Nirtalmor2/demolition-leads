-- לוגין פשוט: תיעוד כניסות + שם המשתמש בפעולות על לידים
CREATE TABLE IF NOT EXISTS "LoginEvent" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LoginEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "LoginEvent_createdAt_idx" ON "LoginEvent"("createdAt");
CREATE INDEX IF NOT EXISTS "LoginEvent_ip_createdAt_idx" ON "LoginEvent"("ip", "createdAt");

ALTER TABLE "LeadEvent" ADD COLUMN IF NOT EXISTS "actor" TEXT;
