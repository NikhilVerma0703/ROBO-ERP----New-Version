import { roboCleaningGate, roboGate } from "@/lib/rbac";
import { inScope, sessionProblem } from "@/lib/robo/cleaning";
import { readSession } from "@/lib/robo/cleaningDb";
import { cleaningExcel } from "@/lib/robo/cleaningExcel";
import { cleaningPdf } from "@/lib/robo/cleaningPdf";
import { reportPhotos } from "@/lib/robo/cleaningPhotos";
import { REMARK_REPORTS, isRemarkReport, remarkPoints } from "@/lib/robo/cleaningRemarks";
import { cleaningRemarksExcel } from "@/lib/robo/cleaningRemarksExcel";
import { cleaningRemarksPdf } from "@/lib/robo/cleaningRemarksPdf";
import { reportFileName } from "@/lib/robo/cleaningReport";

/**
 * GET /api/robo/exports/cleaning?date=&design=&format=excel|pdf: the Cleaning
 * Check Sheet of one record as a file, its photos in it (CR-012). With
 * `remarks=maintenance|production`, only the remarks of that kind (CR-014),
 * each with its point's photos (CR-022). Only the sections of the record's
 * Cleaning Scope Selection (CR-024). The incharge's, like every export under
 * /api/robo/exports.
 */
export async function GET(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboCleaningGate();
  if (notYours) return notYours;
  const p = new URL(req.url).searchParams;
  const date = p.get("date"), design = p.get("design"), format = p.get("format"), remarks = p.get("remarks");
  const problem = sessionProblem(date, design) ?? (format === "excel" || format === "pdf" ? null : "Choose Excel or PDF.")
    ?? (remarks === null || isRemarkReport(remarks) ? null : "Choose the remarks for maintenance or for production.");
  if (problem) return Response.json({ error: problem }, { status: 400 });
  const session = inScope(await readSession(date!, design!));
  if (!session.startedAt) return Response.json({ error: "No cleaning record was saved for that date and name." }, { status: 404 });

  const pdf = format === "pdf";
  let file: Uint8Array, name: string | undefined;
  if (isRemarkReport(remarks)) {
    const points = remarkPoints(session, remarks);
    if (!points.length) return Response.json({ error: `No remarks for ${remarks} were saved on that record.` }, { status: 404 });
    // The photos of the rows in the file only.
    const photos = await reportPhotos({ ...session, points });
    file = pdf ? cleaningRemarksPdf(session, remarks, photos) : await cleaningRemarksExcel(session, remarks, photos);
    name = REMARK_REPORTS[remarks].file;
  } else {
    const photos = await reportPhotos(session);
    file = pdf ? cleaningPdf(session, photos) : await cleaningExcel(session, photos);
  }
  return new Response(file as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${reportFileName(session, pdf ? "pdf" : "xlsx", name)}"`,
      "Cache-Control": "no-store",
    },
  });
}
