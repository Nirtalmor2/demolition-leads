-- מצב משיכה הדרגתית (Complot — בקשות היתר בערי המרכז): בקשות שנבדקו/ממתינות ומספר אחרון לכל רשימה.
CREATE TABLE "SourceCheck" (
    "source" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "relevant" BOOLEAN,
    "value" TEXT,
    "checkedAt" TIMESTAMP(3),

    CONSTRAINT "SourceCheck_pkey" PRIMARY KEY ("source","key")
);

CREATE INDEX "SourceCheck_source_relevant_checkedAt_idx" ON "SourceCheck"("source", "relevant", "checkedAt");
