// שם המשתמש המחובר בתוך route handlers / server components (מתוך ה-cookie החתום).
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export async function getCurrentUserName(): Promise<string | null> {
  const store = await cookies();
  const session = await verifySessionToken(store.get(SESSION_COOKIE)?.value);
  return session?.name ?? null;
}
