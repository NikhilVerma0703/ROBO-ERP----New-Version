/**
 * CR-007 (2 Dec 2026): typed Robo2 body weight, XX.XX kg — the pure half of
 * components/robo/BodyWeightInput.tsx (a .ts file so `node --test` can reach
 * it, like lib/robo/time.ts for TimeInput).
 *
 * The operator types digits only; the decimal point is put in for them:
 *
 *   129  -> 12.9    three digits: the point before the last one
 *   1299 -> 12.99   four digits: the point before the last two
 *   1209 -> 12.09
 *   1200 -> 12.00
 *   12   -> 12      while typing; 12.00 once the field is left
 *
 * The value is still the same decimal string the form always held, so the
 * save (Number(...)), reports and exports are unchanged.
 */

/** XX.XX: four digits is a whole weight, which is what moves the cursor on. */
export const BODY_WEIGHT_DIGITS = 4;

/** The digits of a typed or pasted weight, at most four. "12.5" -> "125". */
export function bodyWeightDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, BODY_WEIGHT_DIGITS);
}

/**
 * Places the decimal point while typing. Anything that is not a digit is
 * dropped, so typing the point by hand gives the same result as not typing it.
 */
export function maskBodyWeight(raw: string): string {
  const d = bodyWeightDigits(raw);
  // Three digits put the point before the last one, four before the last two:
  // either way the whole kilograms are the first two.
  return d.length <= 2 ? d : `${d.slice(0, 2)}.${d.slice(2)}`;
}

/**
 * On leaving the field: one or two digits are whole kilograms, so "12" reads
 * "12.00". A three- or four-digit entry is already placed and stays as typed.
 * Anything else (empty) is returned untouched.
 */
export function normaliseBodyWeight(value: string): string {
  const v = value.trim();
  if (/^\d{1,2}$/.test(v)) return `${v}.00`;
  return v;
}

/** True once the field holds a whole XX.XX weight. */
export function isCompleteBodyWeight(value: string): boolean {
  return /^\d{2}\.\d{2}$/.test(value.trim());
}
