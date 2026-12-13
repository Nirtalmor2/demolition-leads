// רישום כל ה-connectors הפעילים. הוספת מקור = הוספת שורה כאן.
// iplan הופסק (RETIRED_SOURCES ב-domain.ts); הקוד שלו נשאר למקרה שנרצה להחזיר אותו.
import type { Connector } from "./types";
import { urbanRenewalConnector } from "./urbanRenewal";
import { dangerousBuildingsConnector } from "./dangerousBuildings";
import { demolitionPermitConnector } from "./demolitionPermit";
import type { Source } from "@/lib/domain";

export const CONNECTORS: Connector[] = [
  demolitionPermitConnector,
  dangerousBuildingsConnector,
  urbanRenewalConnector,
];

export function getConnector(source: Source): Connector | undefined {
  return CONNECTORS.find((c) => c.source === source);
}
