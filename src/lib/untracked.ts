// שמות שלא נרשמים במעקב הכניסות והביקורים (התאמה מדויקת לשם המנורמל).
export const UNTRACKED_NAMES = ["ניר", "נירו"];

export function isUntracked(name: string): boolean {
  return UNTRACKED_NAMES.includes(name);
}
