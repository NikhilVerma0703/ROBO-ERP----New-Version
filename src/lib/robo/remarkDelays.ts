/**
 * CR-004 (30 Nov 2026): the delays a register's Remarks cell carries, read
 * back into delay records on import.
 *
 * Our Complete Production download has no delay columns. Each slab's delays are
 * written into its Remarks cell by formatSlabRemarks (utils.ts), ahead of the
 * slab's own note:
 *
 *   "C1 Robo1 5m [10:00-10:05] - bowl wiped · L3 12m · second body poured late"
 *    └─────── delay ──────────────────────┘   └ delay ┘   └─── the slab's note ──┘
 *
 * The import used to store that whole string as the slab's note, so a download
 * imported back had no delays at all: Reports, the Delay List and the hourly
 * chart lost them, while the text still showed in Remarks.
 *
 * This reads the cell the way formatSlabRemarks wrote it. Parts are split on
 * " · "; the leading parts that read as a delay become delays, and everything
 * from the first part that does not is the slab's own note, exactly as typed.
 * A part is a delay ONLY when its code is a delay code in the master list and
 * every machine it names is a known Robo — anything else stays in the note, so
 * nothing is lost and nothing is guessed. A hand-written register that writes
 * delays the same way gets them too.
 *
 * Pure (its imports are import-free) so `node --test` can reach it.
 */
import { canonicalMachineName } from "./utils.ts";
import { joinMachineNames } from "./delayMachines.ts";

export interface RemarkDelay {
  delayCodeId: string;
  /** The code as the master list spells it. */
  code: string;
  /** Stored machine names ("Roycut-1"), in the order written; [] for none. */
  machineNames: string[];
  /** The stored comma-joined form ("Roycut-1, Roymix"), or null for none. */
  machineName: string | null;
  durationMinutes: number;
  startTime: string | null;
  endTime: string | null;
  remarks: string | null;
}

export interface RemarkSplit {
  delays: RemarkDelay[];
  /** The slab's own note, or null when the cell held only delays (or nothing). */
  remarks: string | null;
}

/** The separator formatSlabRemarks joins its parts with. */
export const REMARK_PART_SEPARATOR = " · ";

const HM = "(?:[01]\\d|2[0-3]):[0-5]\\d";
/** code, optional machine label(s), "<n>m", optional "[HH:MM-HH:MM]", optional " - note". */
const DELAY_PART = new RegExp(`^(\\S+)(?: (.+?))? (\\d+)m(?: \\[(${HM})-(${HM})\\])?(?: - (.+))?$`);

/** The largest value the Int durationMinutes column holds. */
const INT_MAX = 2147483647;

/**
 * One " · " part read as a delay, or null when it is not one.
 *
 * `codeOf` answers the master's delay code for a code as written (the caller
 * folds case); `machineOf` answers the stored name of a known machine for a
 * stored-shaped name ("Roycut-1"), or null.
 */
export function parseRemarkDelay(
  part: string,
  codeOf: (code: string) => { id: string; code: string } | null,
  machineOf: (storedName: string) => string | null,
): RemarkDelay | null {
  const m = DELAY_PART.exec(part.trim());
  if (!m) return null;
  const [, codeText, machineText, minsText, start, end, note] = m;
  const found = codeOf(codeText);
  if (!found) return null;

  const machineNames: string[] = [];
  if (machineText) {
    for (const label of machineText.split(" + ")) {
      const stored = machineOf(canonicalMachineName(label.trim()));
      if (!stored) return null; // an unknown machine: not ours to guess, keep the text
      machineNames.push(stored);
    }
  }

  const durationMinutes = Number(minsText);
  if (!Number.isInteger(durationMinutes) || durationMinutes > INT_MAX) return null;

  return {
    delayCodeId: found.id,
    code: found.code,
    machineNames,
    machineName: joinMachineNames(machineNames) || null,
    durationMinutes,
    startTime: start ?? null,
    endTime: end ?? null,
    remarks: note?.trim() || null,
  };
}

/**
 * A Remarks cell split into its delays and the slab's own note. Never throws;
 * a cell with no delay in front is returned as the note, unchanged.
 */
export function splitRemarkDelays(
  text: string | null | undefined,
  codeOf: (code: string) => { id: string; code: string } | null,
  machineOf: (storedName: string) => string | null,
): RemarkSplit {
  const cell = (text ?? "").trim();
  if (!cell || cell === "-") return { delays: [], remarks: null };
  const parts = cell.split(REMARK_PART_SEPARATOR);
  const delays: RemarkDelay[] = [];
  let i = 0;
  for (; i < parts.length; i++) {
    const d = parseRemarkDelay(parts[i], codeOf, machineOf);
    if (!d) break;
    delays.push(d);
  }
  const note = parts.slice(i).join(REMARK_PART_SEPARATOR).trim();
  return { delays, remarks: note || null };
}

/** The `codeOf` lookup over a master list: case and surrounding spaces folded. */
export function delayCodeLookup(codes: readonly { id: string; code: string }[]) {
  const byKey = new Map(codes.map((c) => [c.code.trim().toUpperCase(), c]));
  return (code: string) => byKey.get(code.trim().toUpperCase()) ?? null;
}

/** The `machineOf` lookup over the machine list: case folded, stored spelling answered. */
export function machineLookup(machines: readonly { name: string }[]) {
  const byKey = new Map(machines.map((m) => [m.name.toLowerCase(), m.name]));
  return (name: string) => byKey.get(name.trim().toLowerCase()) ?? null;
}
