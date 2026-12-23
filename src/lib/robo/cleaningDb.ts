/**
 * Cleaning Check Records (CR-011): the database half. The rules are in cleaning.ts.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActionTx } from "@/lib/actionLog";
import { currentUser, mayManageCleaning } from "@/lib/rbac";
import { isUniqueViolation } from "@/lib/robo/masterNames";
import {
  COMPLETED, FINISH_FIRST, MAINTENANCE, ONGOING, PENDING, PRODUCTION, ROW_CHANGED, NOTHING_TO_CLEAR, NOTHING_TO_SAVE,
  RECORD_CLEARED_THERE, RECORD_GONE, moveProblem, recordTaken, CLEANING_SECTIONS, scopeOf, scopeProblem, scopedPoints, storedScope,
  cleanDesignName, cleanRemark, correctionProblem, designKeyOf, emptySession, followMaster, freshPoint, hasRecord,
  placeLines, pointSaveProblem, showDate, stampOf, statusLabel,
  type CleaningPointSeed, type CorrectionLine, type MasterPoint, type OperatorRef, type PointSave, type PointStatus,
  type PointView, type RecordRef, type RemarkKind, type SessionView, type Stamp, type UnfinishedView, type UpdateStatus,
} from "@/lib/robo/cleaning";

type Tx = Prisma.TransactionClient;

/** A save that is refused, with the sentence the screen shows. */
export class CleaningRefused extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** Who a write is recorded as, the way the action log names an actor. */
async function recordedBy(): Promise<string | null> {
  const u = await currentUser();
  return u.email || u.name || null;
}

/* ── Operators: the Attendance roster, live ────────────────────────── */

/**
 * The operators the page offers: the ones on the Attendance roster now, in the
 * roster's own order. Read on every request and never copied, so an operator
 * added, renamed or taken off in Attendance is so here as well.
 */
export async function cleaningOperators(tx: Tx | typeof prisma = prisma): Promise<OperatorRef[]> {
  return tx.attendanceOperator.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
}

/* ── The Master List ───────────────────────────────────────────────── */

/** The cleaning points as the Master List has them now (CR-012). */
export async function masterPoints(tx: Tx | typeof prisma = prisma): Promise<MasterPoint[]> {
  return tx.roboCleaningMasterPoint.findMany({
    select: { id: true, sectionKey: true, name: true, position: true },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
}

/* ── Reading a session ─────────────────────────────────────────────── */

/** An update or a remark the incharge has not cleared. */
const LIVE = { clearedAt: null };
const NEWEST = [{ at: "desc" }, { id: "desc" }] satisfies Prisma.RoboCleaningUpdateOrderByWithRelationInput[];

/** A record with something on it. One that was opened and cleared again is none. */
const STARTED = {
  points: { some: { OR: [{ updates: { some: LIVE } }, { remarks: { some: LIVE } }, { photos: { some: { removedAt: null } } }] } },
} satisfies Prisma.RoboCleaningSessionWhereInput;

const SESSION_INCLUDE = {
  points: {
    where: { removedAt: null },
    orderBy: { position: "asc" },
    include: {
      updates: { where: LIVE, orderBy: [{ at: "asc" }, { id: "asc" }], include: { operators: { orderBy: { position: "asc" } } } },
      remarks: { where: LIVE, orderBy: [{ at: "asc" }, { id: "asc" }] },
      // Never the image bytes: the page asks for those one photo at a time.
      photos: {
        where: { removedAt: null },
        orderBy: [{ at: "asc" }, { id: "asc" }],
        select: { id: true, editedType: true, notes: true, edits: true, at: true, shift: true },
      },
    },
  },
} satisfies Prisma.RoboCleaningSessionInclude;

type LoadedSession = Prisma.RoboCleaningSessionGetPayload<{ include: typeof SESSION_INCLUDE }>;

/** The shift is the one stored with the row; the date and time are its instant on the plant clock. */
const stored = (r: { at: Date; shift: string }): Stamp => ({ ...stampOf(r.at), shift: r.shift as Stamp["shift"] });

function sessionView(s: LoadedSession, master: readonly MasterPoint[]): SessionView {
  const kept: PointView[] = s.points.map((p) => ({
    pointKey: p.pointKey,
    sectionKey: p.sectionKey,
    sectionName: p.sectionName,
    pointName: p.pointName,
    serialNo: p.serialNo,
    position: p.position,
    version: p.version,
    updates: p.updates.map((u) => ({
      id: u.id,
      status: u.status as UpdateStatus,
      ...stored(u),
      operators: u.operators.map((o) => ({ id: o.operatorId, name: o.name })),
    })),
    remarks: p.remarks.map((r) => ({ id: r.id, kind: r.kind as RemarkKind, text: r.text, ...stored(r) })),
    photos: p.photos.map((f) => ({ id: f.id, hasEdited: Boolean(f.editedType), notes: f.notes, edits: f.edits ?? null, ...stored(f) })),
  }));
  const started = kept.some(hasRecord);
  return {
    id: s.id,
    date: s.date,
    designName: s.designName,
    startedAt: started ? stampOf(s.createdAt) : null,
    lastSavedAt: started ? stampOf(s.updatedAt) : null,
    sections: scopeOf(s.sections),
    points: s.listFixedAt ? kept : followMaster(kept, master, hasRecord, freshPoint),
  };
}

/** The record of a Date + Design Name: the saved one, or a fresh empty one. */
export async function readSession(date: string, designName: string): Promise<SessionView> {
  const [s, master] = await Promise.all([
    prisma.roboCleaningSession.findUnique({ where: { date_designKey: { date, designKey: designKeyOf(designName) } }, include: SESSION_INCLUDE }),
    masterPoints(),
  ]);
  return s ? sessionView(s, master) : emptySession(date, cleanDesignName(designName), master);
}

/** The record saved to last, for a tablet that has not opened one yet. */
export async function latestSession(): Promise<SessionView | null> {
  const [s, master] = await Promise.all([
    prisma.roboCleaningSession.findFirst({ where: STARTED, orderBy: { updatedAt: "desc" }, include: SESSION_INCLUDE }),
    masterPoints(),
  ]);
  return s ? sessionView(s, master) : null;
}

/**
 * What every read and save of the Cleaning page answers with: the record, the
 * operators on the Attendance roster now, this server's clock, and for an
 * operator on a record not started yet, the unfinished ones that keep it shut.
 */
export async function cleaningAnswer(session: SessionView | null) {
  const [operators, incharge] = await Promise.all([cleaningOperators(), mayManageCleaning()]);
  const shut = session !== null && !session.startedAt && !incharge;
  return {
    session,
    operators,
    now: new Date().toISOString(),
    blocked: shut ? await unfinishedSessions(prisma, { date: session.date, designKey: designKeyOf(session.designName) }) : [],
  };
}

/* ── The records kept ──────────────────────────────────────────────── */

const LIGHT = {
  id: true, date: true, designName: true, updatedAt: true, listFixedAt: true, sections: true,
  points: {
    where: { removedAt: null },
    orderBy: { position: "asc" },
    select: {
      id: true, pointKey: true, sectionKey: true, sectionName: true, pointName: true, serialNo: true, position: true,
      updates: { where: LIVE, orderBy: NEWEST, take: 1, select: { status: true } },
      _count: { select: { remarks: { where: LIVE }, photos: { where: { removedAt: null } } } },
    },
  },
} satisfies Prisma.RoboCleaningSessionSelect;

type LightPoint = CleaningPointSeed & { id: string | null; status: PointStatus; recorded: boolean };

/** A record's points with their status only, brought to the Master List when it is not finished. */
function lightPoints(s: Prisma.RoboCleaningSessionGetPayload<{ select: typeof LIGHT }>, master: readonly MasterPoint[]): LightPoint[] {
  const kept = s.points.map(({ updates, _count, ...seed }): LightPoint => ({
    ...seed,
    status: (updates[0]?.status as UpdateStatus | undefined) ?? PENDING,
    recorded: updates.length + _count.remarks + _count.photos > 0,
  }));
  return s.listFixedAt ? kept : followMaster(kept, master, (p) => p.recorded, (seed) => ({ ...seed, id: null, status: PENDING, recorded: false }));
}

const countOf = (points: readonly LightPoint[], status: PointStatus) => points.filter((p) => p.status === status).length;

/** The started records with a point not Completed, newest date first, without the one given. */
export async function unfinishedSessions(tx: Tx | typeof prisma, except: { date: string; designKey: string }): Promise<UnfinishedView[]> {
  const rows = await tx.roboCleaningSession.findMany({
    where: { finished: false, NOT: except, ...STARTED },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: LIGHT,
  });
  if (!rows.length) return [];
  const master = await masterPoints(tx);
  return rows.map((s) => {
    const points = scopedPoints(lightPoints(s, master), scopeOf(s.sections));
    return { date: s.date, designName: s.designName, total: points.length, pending: countOf(points, PENDING), ongoing: countOf(points, ONGOING) };
  });
}

/** Every Production / Design Name a cleaning record was kept under, last used first. */
export async function usedDesignNames(): Promise<string[]> {
  const rows = await prisma.roboCleaningSession.findMany({ where: STARTED, orderBy: { updatedAt: "desc" }, select: { designName: true, designKey: true } });
  const names = new Map<string, string>();
  for (const r of rows) if (!names.has(r.designKey)) names.set(r.designKey, r.designName);
  return [...names.values()];
}

/** The Date + Design Name of every record kept, newest date first, for the report's two search boxes. */
export async function savedSessions(): Promise<{ date: string; designName: string }[]> {
  return prisma.roboCleaningSession.findMany({ where: STARTED, orderBy: [{ date: "desc" }, { createdAt: "desc" }], select: { date: true, designName: true } });
}

export interface SessionSummary {
  id: string;
  date: string;
  designName: string;
  total: number;
  ongoing: number;
  completed: number;
  lastSavedAt: Stamp;
}

const LIST_SIZE = 50;

/** The records kept, last saved first, optionally only those whose name or date holds `q`. */
export async function listSessions(q: string): Promise<{ sessions: SessionSummary[]; more: boolean }> {
  const key = designKeyOf(q);
  const [rows, master] = await Promise.all([
    prisma.roboCleaningSession.findMany({
      where: { ...STARTED, ...(key ? { OR: [{ designKey: { contains: key } }, { date: { contains: key } }] } : {}) },
      orderBy: { updatedAt: "desc" },
      take: LIST_SIZE + 1,
      select: LIGHT,
    }),
    masterPoints(),
  ]);
  return {
    more: rows.length > LIST_SIZE,
    sessions: rows.slice(0, LIST_SIZE).map((s) => {
      const points = scopedPoints(lightPoints(s, master), scopeOf(s.sections));
      return {
        id: s.id,
        date: s.date,
        designName: s.designName,
        total: points.length,
        ongoing: countOf(points, ONGOING),
        completed: countOf(points, COMPLETED),
        lastSavedAt: stampOf(s.updatedAt),
      };
    }),
  };
}

/* ── Writing ───────────────────────────────────────────────────────── */

/** Which row a save is for. */
export interface PointRef { date: string; designName: string; pointKey: string }

/**
 * Runs a write in one transaction. The first save of a session creates it, and
 * two tablets can send that first save together: the one that loses the race to
 * the (date, designKey) unique index is run once more and finds the session.
 */
async function inTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await prisma.$transaction(work);
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    return prisma.$transaction(work);
  }
}

/**
 * Writes a record's own rows up to the Master List, the way every read already
 * shows them. Nothing is deleted: a row that is off the list is marked.
 */
async function followList(tx: Tx, sessionId: string, master: readonly MasterPoint[]): Promise<void> {
  const s = await tx.roboCleaningSession.findUniqueOrThrow({ where: { id: sessionId }, select: LIGHT });
  if (s.listFixedAt) return;
  const was = new Map(s.points.map((p) => [p.pointKey, p]));
  const fresh: CleaningPointSeed[] = [];
  for (const { pointKey, sectionKey, sectionName, pointName, serialNo, position } of lightPoints(s, master)) {
    const seed = { pointKey, sectionKey, sectionName, pointName, serialNo, position };
    const p = was.get(pointKey);
    was.delete(pointKey);
    if (!p) fresh.push(seed);
    else if ((Object.keys(seed) as (keyof CleaningPointSeed)[]).some((k) => p[k] !== seed[k])) await tx.roboCleaningPoint.update({ where: { id: p.id }, data: seed });
  }
  if (fresh.length) await tx.roboCleaningPoint.createMany({ data: fresh.map((seed) => ({ ...seed, sessionId })) });
  if (was.size) await tx.roboCleaningPoint.updateMany({ where: { id: { in: [...was.values()].map((p) => p.id) } }, data: { removedAt: new Date() } });
}

/**
 * Notes whether every point is Completed now, and fixes the list of points the
 * first time they all are. Only the points of the record's scope count (CR-024).
 */
async function settle(tx: Tx, sessionId: string): Promise<void> {
  const s = await tx.roboCleaningSession.findUniqueOrThrow({
    where: { id: sessionId },
    select: {
      finished: true, listFixedAt: true, updatedAt: true, sections: true,
      points: { where: { removedAt: null }, select: { sectionKey: true, updates: { where: LIVE, orderBy: NEWEST, take: 1, select: { status: true } } } },
    },
  });
  const points = scopedPoints(s.points, scopeOf(s.sections));
  const finished = points.length > 0 && points.every((p) => p.updates[0]?.status === COMPLETED);
  if (finished === s.finished) return;
  await tx.roboCleaningSession.update({
    where: { id: sessionId },
    // updatedAt is the last save, which this is not.
    data: { finished, listFixedAt: s.listFixedAt ?? new Date(), updatedAt: s.updatedAt },
  });
}

/** After a point left the Master List: a record may have been waiting for that one only. */
export async function settleUnfinished(tx: Tx): Promise<void> {
  const master = await masterPoints(tx);
  for (const { id } of await tx.roboCleaningSession.findMany({ where: { finished: false, listFixedAt: null, ...STARTED }, select: { id: true } })) {
    await followList(tx, id, master);
    await settle(tx, id);
  }
}

/** Any number: the one lock that starting a record takes, so two operators cannot start two at once. */
const START_LOCK = 12_2026;

/** The row a save is for, its session written first if this is the pair's first save. */
async function claimPoint(tx: Tx, ref: PointRef, at: Date, by: string | null, incharge: boolean) {
  const key = { date: ref.date, designKey: designKeyOf(ref.designName) };
  const master = await masterPoints(tx);
  const kept = await tx.roboCleaningSession.findUnique({ where: { date_designKey: key }, select: { id: true, points: { where: STARTED.points.some, take: 1, select: { id: true } } } });

  // An operator starts a record only when none is left unfinished (CR-012).
  // One that is started already, by them or by the incharge, stays theirs to fill.
  if (!kept?.points.length && !incharge) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${START_LOCK})`;
    if ((await unfinishedSessions(tx, key)).length) throw new CleaningRefused(FINISH_FIRST, 409);
  }
  const session = kept ?? (await tx.roboCleaningSession.create({ data: { ...key, designName: cleanDesignName(ref.designName), createdBy: by, createdAt: at }, select: { id: true } }));
  await followList(tx, session.id, master);
  const point = await tx.roboCleaningPoint.findUnique({ where: { sessionId_pointKey: { sessionId: session.id, pointKey: ref.pointKey }, removedAt: null } });
  if (!point) throw new CleaningRefused("That cleaning point is not on this record. Reload the page.", 404);
  await tx.roboCleaningSession.update({ where: { id: session.id }, data: { updatedAt: at } });
  return point;
}

/** One save per version: a second tablet on the row, or the same save sent
 *  twice, finds the number moved on and writes nothing. */
async function claimVersion(tx: Tx, pointId: string, version: number): Promise<void> {
  const claimed = await tx.roboCleaningPoint.updateMany({ where: { id: pointId, version }, data: { version: { increment: 1 } } });
  if (claimed.count === 0) throw new CleaningRefused(ROW_CHANGED, 409);
}

/** Saves the changed remarks, each as a new row. Answers whether there was one. */
async function saveRemarks(tx: Tx, pointId: string, input: Pick<PointSave, "maintenance" | "production">, stamp: { at: Date; shift: string; recordedBy: string | null }): Promise<boolean> {
  let wrote = false;
  for (const [kind, value] of [[MAINTENANCE, input.maintenance], [PRODUCTION, input.production]] as const) {
    if (value === undefined) continue;
    const text = cleanRemark(value);
    const last = await tx.roboCleaningRemark.findFirst({ where: { pointId, kind, ...LIVE }, orderBy: NEWEST, select: { text: true } });
    if ((last?.text ?? "") === text) continue;
    await tx.roboCleaningRemark.create({ data: { pointId, kind, text, ...stamp } });
    wrote = true;
  }
  return wrote;
}

/**
 * Saves one row: a status update with its operators, a changed remark, or both.
 * The Shift and the Date & Time are this server's clock read in IST at the
 * moment of the save; nothing the browser sends can set them. Every part is a
 * new row, so an Ongoing update is still there after the Completed one.
 */
export async function savePoint(ref: PointRef, version: number, input: PointSave): Promise<void> {
  const problem = pointSaveProblem(input);
  if (problem) throw new CleaningRefused(problem);
  const [by, incharge] = await Promise.all([recordedBy(), mayManageCleaning()]);

  await inTransaction(async (tx) => {
    const at = new Date();
    const { shift } = stampOf(at);
    const point = await claimPoint(tx, ref, at, by, incharge);
    await claimVersion(tx, point.id, version);

    let wrote = false;
    if (input.status) {
      const wanted = new Set(input.operatorIds);
      const operators = (await cleaningOperators(tx)).filter((o) => wanted.has(o.id));
      if (operators.length !== wanted.size) {
        throw new CleaningRefused("An operator you selected is no longer on the Attendance list. Select the operators again.");
      }
      await tx.roboCleaningUpdate.create({
        data: {
          pointId: point.id,
          status: input.status,
          shift,
          at,
          recordedBy: by,
          operators: { create: operators.map((o, i) => ({ operatorId: o.id, name: o.name, position: i + 1 })) },
        },
      });
      wrote = true;
    }

    if (await saveRemarks(tx, point.id, input, { at, shift, recordedBy: by })) wrote = true;
    if (!wrote) throw new CleaningRefused(NOTHING_TO_SAVE);
    await settle(tx, point.sessionId);
  });
}

/* ── The incharge's Edit and Clear (CR-012) ────────────────────────── */

const lineText = (u: { status: string; shift: string; at: Date; names: readonly string[] }) => {
  const s = stampOf(u.at);
  return `${statusLabel(u.status as UpdateStatus)} ${showDate(s.date)} ${s.time}, Shift ${u.shift}, ${u.names.join(", ")}`;
};

/**
 * Corrects one row: its status updates as the incharge leaves them, one added,
 * a changed remark, or all of it. Every update on the row has to be in `lines`,
 * so none can be dropped by mistake. What an update was before is kept in the
 * ActionLog, in the same transaction; a remark is a new row, as always.
 */
export async function correctRow(ref: PointRef, version: number, lines: readonly CorrectionLine[], remarks: Pick<PointSave, "maintenance" | "production">): Promise<void> {
  const problem = correctionProblem(lines, stampOf(new Date()))
    ?? (remarks.maintenance !== undefined || remarks.production !== undefined ? pointSaveProblem(remarks) : null);
  if (problem) throw new CleaningRefused(problem);
  const by = await recordedBy();

  await inTransaction(async (tx) => {
    const at = new Date();
    const point = await claimPoint(tx, ref, at, by, true);
    await claimVersion(tx, point.id, version);
    const before = await tx.roboCleaningUpdate.findMany({ where: { pointId: point.id, ...LIVE }, orderBy: [{ at: "asc" }, { id: "asc" }], include: { operators: { orderBy: { position: "asc" } } } });
    const sent = lines.flatMap((l) => (l.id ? [l.id] : []));
    if (new Set(sent).size !== sent.length || sent.length !== before.length || before.some((u) => !sent.includes(u.id))) throw new CleaningRefused(ROW_CHANGED, 409);

    const roster = await cleaningOperators(tx);
    const log: { before: string | null; after: string }[] = [];
    for (const { line, at: when } of placeLines(lines.map((l) => ({ ...l, at: before.find((u) => u.id === l.id)?.at ?? null })))) {
      const old = before.find((u) => u.id === line.id);
      // Someone already named on the update may have left the roster since: they stay, as they were written.
      const wanted = new Set(line.operatorIds);
      const named = [
        ...(old?.operators ?? []).filter((o) => wanted.has(o.operatorId)).map((o) => ({ operatorId: o.operatorId, name: o.name })),
        ...roster.filter((o) => wanted.has(o.id) && !old?.operators.some((x) => x.operatorId === o.id)).map((o) => ({ operatorId: o.id, name: o.name })),
      ];
      if (named.length !== wanted.size) throw new CleaningRefused("An operator you selected is no longer on the Attendance list. Select the operators again.");
      const operators = named.map((o, i) => ({ ...o, position: i + 1 }));
      const data = { status: line.status!, shift: line.shift, at: when };
      const after = lineText({ ...data, names: named.map((o) => o.name) });
      if (!old) {
        await tx.roboCleaningUpdate.create({ data: { ...data, pointId: point.id, recordedBy: by, operators: { create: operators } } });
        log.push({ before: null, after });
        continue;
      }
      const sameNames = named.length === old.operators.length && old.operators.every((o) => wanted.has(o.operatorId));
      if (sameNames && old.status === data.status && old.shift === data.shift && old.at.getTime() === when.getTime()) continue;
      await tx.roboCleaningUpdate.update({ where: { id: old.id }, data: { ...data, ...(sameNames ? {} : { operators: { deleteMany: {}, create: operators } }) } });
      log.push({ before: lineText({ ...old, names: old.operators.map((o) => o.name) }), after });
    }
    const wrote = await saveRemarks(tx, point.id, remarks, { at, shift: stampOf(at).shift, recordedBy: by });
    if (!wrote && !log.length) throw new CleaningRefused(NOTHING_TO_SAVE);
    if (log.length) {
      await logActionTx(tx, {
        kind: "edit", model: "RoboCleaningUpdate",
        summary: `Cleaning ${showDate(ref.date)}, ${cleanDesignName(ref.designName)}: ${point.sectionName}, ${point.pointName} corrected`,
        payload: { pointId: point.id, changes: log },
      });
    }
    await settle(tx, point.sessionId);
  });
}

/**
 * Clears one row back to Pending: its status updates, remarks and photos leave
 * the record. They are marked, not deleted, so a row cleared by mistake is
 * still in the database; no screen, figure or report counts them again.
 */
export async function clearRow(ref: PointRef, version: number): Promise<void> {
  const by = await recordedBy();
  await prisma.$transaction(async (tx) => {
    const at = new Date();
    const point = await tx.roboCleaningPoint.findFirst({ where: { pointKey: ref.pointKey, removedAt: null, session: { date: ref.date, designKey: designKeyOf(ref.designName) } } });
    if (!point) throw new CleaningRefused(NOTHING_TO_CLEAR);
    await claimVersion(tx, point.id, version);
    const where = { pointId: point.id, ...LIVE }, cleared = { clearedAt: at, clearedBy: by };
    const updates = await tx.roboCleaningUpdate.updateMany({ where, data: cleared });
    const remarks = await tx.roboCleaningRemark.updateMany({ where, data: cleared });
    const photos = await tx.roboCleaningPhoto.updateMany({ where: { pointId: point.id, removedAt: null }, data: { removedAt: at, removedBy: by } });
    if (!(updates.count + remarks.count + photos.count)) throw new CleaningRefused(NOTHING_TO_CLEAR);
    await logActionTx(tx, {
      kind: "edit", model: "RoboCleaningPoint",
      summary: `Cleaning ${showDate(ref.date)}, ${cleanDesignName(ref.designName)}: ${point.sectionName}, ${point.pointName} cleared`,
      payload: { pointId: point.id, clearedAt: at.toISOString(), updates: updates.count, remarks: remarks.count, photos: photos.count },
    });
    await tx.roboCleaningSession.update({ where: { id: point.sessionId }, data: { updatedAt: at } });
    await followList(tx, point.sessionId, await masterPoints(tx));
    await settle(tx, point.sessionId);
  });
}

/**
 * The incharge puts right the Date and the Production / Design Name of a saved
 * record (CR-022). Everything on it goes with it: its rows, status updates,
 * remarks and photos are the record's, not the pair's. Refused when another
 * record holds the new pair, as two records are never merged.
 */
export async function moveRecord(from: RecordRef, to: RecordRef): Promise<void> {
  const problem = moveProblem(from, to);
  if (problem) throw new CleaningRefused(problem);
  const name = cleanDesignName(to.designName), there = { date: to.date, designKey: designKeyOf(name) };
  const kept = { id: true, date: true, designName: true, points: { where: STARTED.points.some, take: 1, select: { id: true } } } as const;
  try {
    await prisma.$transaction(async (tx) => {
      const s = await tx.roboCleaningSession.findUnique({ where: { date_designKey: { date: from.date, designKey: designKeyOf(from.designName) } }, select: kept });
      if (!s?.points.length) throw new CleaningRefused(RECORD_GONE, 404);
      const other = await tx.roboCleaningSession.findUnique({ where: { date_designKey: there }, select: kept });
      if (other && other.id !== s.id) throw new CleaningRefused(other.points.length ? recordTaken({ date: to.date, designName: other.designName }) : RECORD_CLEARED_THERE, 409);
      const at = new Date();
      await tx.roboCleaningSession.update({ where: { id: s.id }, data: { ...there, designName: name, updatedAt: at } });
      await logActionTx(tx, {
        kind: "edit", model: "RoboCleaningSession",
        summary: `Cleaning ${showDate(s.date)}, ${s.designName}: Date and Name corrected to ${showDate(to.date)}, ${name}`,
        payload: { sessionId: s.id, from: { date: s.date, designName: s.designName }, to: { date: to.date, designName: name }, at: at.toISOString() },
      });
    });
  } catch (e) {
    // Another record took the pair at the same moment.
    if (isUniqueViolation(e)) throw new CleaningRefused(recordTaken({ date: to.date, designName: name }), 409);
    throw e;
  }
}

/* ── Cleaning Scope Selection (CR-024) ─────────────────────────────── */

const SCOPE_UNSAVED = "Nothing is saved on this record yet: its sections are saved with its first row.";
const scopeText = (sections: readonly string[]) => CLEANING_SECTIONS.filter((s) => sections.includes(s.key)).map((s) => s.name).join(", ");

/**
 * Saves the sections a record covers, for every role. Only a record in the
 * database: like every record, one is written by its first save, so the page
 * holds the ticks of a record with nothing saved yet and sends them right
 * after that save. Only the scope is written: nothing on the record is
 * changed or deleted, and whether it is finished is worked out again for it.
 */
export async function saveScope(ref: RecordRef, picked: unknown): Promise<void> {
  const problem = scopeProblem(picked);
  if (problem) throw new CleaningRefused(problem);
  const sections = storedScope(picked as string[]);
  const by = await recordedBy();
  await inTransaction(async (tx) => {
    const was = await tx.roboCleaningSession.findUnique({
      where: { date_designKey: { date: ref.date, designKey: designKeyOf(ref.designName) } },
      select: { id: true, designName: true, sections: true },
    });
    if (!was) throw new CleaningRefused(SCOPE_UNSAVED, 404);
    if (scopeText(scopeOf(was.sections)) === scopeText(scopeOf(sections))) return;
    await tx.roboCleaningSession.update({ where: { id: was.id }, data: { sections } });
    await logActionTx(tx, {
      kind: "edit", model: "RoboCleaningSession",
      summary: `Cleaning ${showDate(ref.date)}, ${was.designName}: sections ${scopeText(scopeOf(sections))}`,
      payload: { sessionId: was.id, from: scopeOf(was.sections), to: scopeOf(sections), by },
    });
    await settle(tx, was.id);
  });
}

export interface PhotoInput {
  original: { data: Uint8Array<ArrayBuffer>; type: string; name: string | null } | null;
  /** A photo of this row being edited again: its original is kept, its row replaced. */
  fromId: string | null;
  edited: { data: Uint8Array<ArrayBuffer>; type: string } | null;
  edits: Prisma.InputJsonValue | undefined;
  notes: string | null;
}

/** Adds a reference photo to a row, or replaces one that was edited again. */
export async function addPhoto(ref: PointRef, photo: PhotoInput): Promise<void> {
  const [by, incharge] = await Promise.all([recordedBy(), mayManageCleaning()]);
  await inTransaction(async (tx) => {
    const at = new Date();
    const point = await claimPoint(tx, ref, at, by, incharge);
    let original = photo.original;
    let takenAt = { at, shift: stampOf(at).shift as string };
    if (!original && photo.fromId) {
      const from = await tx.roboCleaningPhoto.findFirst({
        where: { id: photo.fromId, pointId: point.id, removedAt: null },
        select: { originalData: true, originalType: true, originalName: true, at: true, shift: true },
      });
      if (!from) throw new CleaningRefused("That photo was changed or removed on another screen. Reload the page.", 409);
      original = { data: new Uint8Array(from.originalData), type: from.originalType, name: from.originalName };
      takenAt = { at: from.at, shift: from.shift }; // still the photo taken then
      await tx.roboCleaningPhoto.update({ where: { id: photo.fromId }, data: { removedAt: at, removedBy: by } });
    }
    if (!original) throw new CleaningRefused("Add a photo.");
    await tx.roboCleaningPhoto.create({
      data: {
        pointId: point.id,
        originalData: original.data,
        originalType: original.type,
        originalName: original.name,
        editedData: photo.edited?.data ?? null,
        editedType: photo.edited?.type ?? null,
        edits: photo.edits,
        notes: photo.notes,
        ...takenAt,
        recordedBy: by,
      },
      select: { id: true },
    });
  });
}

/** Takes a photo off its row. The stored images stay; the row is marked. Answers with its session. */
export async function removePhoto(id: string): Promise<{ date: string; designName: string }> {
  const by = await recordedBy();
  return prisma.$transaction(async (tx) => {
    const photo = await tx.roboCleaningPhoto.findUnique({ where: { id }, select: { removedAt: true, point: { select: { session: { select: { id: true, date: true, designName: true } } } } } });
    if (!photo) throw new CleaningRefused("Photo not found.", 404);
    const { session } = photo.point;
    if (!photo.removedAt) {
      const at = new Date();
      await tx.roboCleaningPhoto.update({ where: { id }, data: { removedAt: at, removedBy: by } });
      await tx.roboCleaningSession.update({ where: { id: session.id }, data: { updatedAt: at } });
      await followList(tx, session.id, await masterPoints(tx));
      await settle(tx, session.id);
    }
    return { date: session.date, designName: session.designName };
  });
}
