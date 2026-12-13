// סקריפט CLI להרצת ingest מהטרמינל (ללא שרת web). שימוש:
//   npx tsx scripts/ingest.ts            — כל המקורות
//   npx tsx scripts/ingest.ts URBAN_RENEWAL — מקור בודד
import { CONNECTORS, getConnector } from "../src/lib/connectors";
import { pruneOldRecords, retireSources, runConnectors } from "../src/lib/ingest";
import { runCrossSourceDedup } from "../src/lib/dedup";
import type { Source } from "../src/lib/domain";

async function main() {
  const arg = process.argv[2] as Source | undefined;
  const connectors = arg ? [getConnector(arg)].filter(Boolean as never) : CONNECTORS;

  console.log(`▶ מריץ ${connectors.length} connector(s)...`);
  const t0 = Date.now();
  const results = await runConnectors(connectors as never);
  for (const r of results) {
    console.log(
      `  ${r.source}: errors=${r.errors} events=${r.events} — ${r.message ?? ""}`
    );
  }

  if (!arg) {
    const retired = await retireSources();
    console.log(`▶ מקורות שהופסקו — נמחקו לידים שלא טופלו: ${JSON.stringify(retired)}`);
  }

  console.log("▶ קיבוץ נכסים חוצה-מקורות...");
  const dedup = await runCrossSourceDedup();
  console.log(
    `  קבוצות: ${dedup.groups}, לידים מקובצים: ${dedup.grouped}, שיוכים שהשתנו: ${dedup.changed}`
  );

  const pruned = await pruneOldRecords();
  console.log(`  ניקוי היסטוריה: ${pruned.ingestRuns} ריצות, ${pruned.logins} כניסות`);

  console.log(`✓ הסתיים ב-${((Date.now() - t0) / 1000).toFixed(1)}s`);
  process.exit(0);
}

main().catch((e) => {
  console.error("✗ כשל:", e);
  process.exit(1);
});
