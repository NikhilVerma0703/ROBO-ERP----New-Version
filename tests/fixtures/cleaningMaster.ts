import { readFileSync } from "node:fs";
import type { MasterPoint } from "../../src/lib/robo/cleaning.ts";

const sql = readFileSync(new URL("../../prisma/migrations/0007_cleaning_points_master/migration.sql", import.meta.url), "utf8");

/** The Master List as migration 0007 first fills it: the owner's 31 points. */
export const MASTER: MasterPoint[] = [...sql.matchAll(/^ {4}\('([^']+)', '([^']+)', '([^']+)', '([^']+)', (\d+),/gm)]
  .map((m) => ({ id: m[1], sectionKey: m[2], name: m[3], position: Number(m[5]) }));
/** The folded names stored beside them. */
export const MASTER_KEYS: string[] = [...sql.matchAll(/^ {4}\('[^']+', '[^']+', '[^']+', '([^']+)', \d+,/gm)].map((m) => m[1]);
