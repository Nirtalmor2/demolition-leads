// רישום כל ה-connectors הפעילים. הוספת מקור = הוספת שורה כאן.
// iplan והתחדשות עירונית הופסקו (RETIRED_SOURCES ב-domain.ts); הקוד נשאר למקרה שנרצה להחזיר אותם.
import type { Connector } from "./types";
import { dangerousBuildingsConnector } from "./dangerousBuildings";
import { demolitionPermitConnector } from "./demolitionPermit";
import { jerusalemPermitConnector } from "./jerusalemPermit";
import type { Source } from "@/lib/domain";

export const CONNECTORS: Connector[] = [
  demolitionPermitConnector,
  jerusalemPermitConnector,
  dangerousBuildingsConnector,
];

export function getConnector(source: Source): Connector | undefined {
  return CONNECTORS.find((c) => c.source === source);
}
