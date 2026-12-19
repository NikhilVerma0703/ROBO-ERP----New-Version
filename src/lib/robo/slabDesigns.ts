/**
 * The two design filters of Slab Records (CR-013): Design Name for the slabs of
 * the regular Slab Entry page, Trial Design Name for those of Trial Slab Entry.
 *
 * Both lists are read from the setups those pages saved, never from Master
 * Lists: that list holds regular and trial names together, names that were only
 * ever added by hand, and no longer the ones deleted from it. What an operator
 * entered is on the setup for good.
 *
 * Pure, so `node --test` reaches it; slabDesignsDb.ts reads the setups.
 */
import { designKeyOf } from "./cleaning.ts";

/** What a design filter stands for: the names as stored, and whether the text
 *  named a design in full or only a part of one. */
export interface DesignMatch { names: string[]; exact: boolean }

/** Each design once, A to Z. "Costa", "COSTA" and "costa " are one, shown as it
 *  was entered last: `entered` comes newest first. */
export function uniqueDesignNames(entered: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const name of entered) {
    const key = designKeyOf(name);
    if (key && !seen.has(key)) seen.set(key, name.trim().replace(/\s+/g, " "));
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }));
}

/**
 * The stored names a filter's text stands for, or null for an empty one.
 *
 * A name on the list means that design only, in every spelling it was stored
 * in: picking COSTA does not bring COSTA GOLD along. Any other text finds every
 * name it is part of, as the field always did. Nothing found is an empty list,
 * which is a filter that matches no slab, not an absent one.
 */
export function matchDesign(text: string | null | undefined, entered: readonly string[]): DesignMatch | null {
  const key = designKeyOf(text ?? "");
  if (!key) return null;
  const same = entered.filter((n) => designKeyOf(n) === key);
  const names = same.length ? same : entered.filter((n) => designKeyOf(n).includes(key));
  return { names: [...new Set(names)], exact: same.length > 0 };
}
