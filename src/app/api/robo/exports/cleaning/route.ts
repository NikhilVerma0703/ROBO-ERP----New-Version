import { roboCleaningGate, roboGate } from "@/lib/rbac";
import { sessionProblem } from "@/lib/robo/cleaning";
import { readSession } from "@/lib/robo/cleaningDb";
import { cleaningExcel } from "@/lib/robo/cleaningExcel";
import { cleaningPdf } from "@/lib/robo/cleaningPdf";
import { reportPhotos } from "@/lib/robo/cleaningPhotos";
import { reportFileName } from "@/lib/robo/cleaningReport";

/**
 * GET /api/robo/exports/cleaning?date=&design=&format=excel|pdf: the Cleaning
 * Check Sheet of one record as a file, its photos in it (CR-012). The
 * incharge's, like every export under /api/robo/exports.
 */
export async function GET(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboCleaningGate();
  if (notYours) return notYours;
  const p = new URL(req.url).searchParams;
  const date = p.get("date"), design = p.get("design"), format = p.get("format");
  const problem = sessionProblem(date, design) ?? (format === "excel" || format === "pdf" ? null : "Choose Excel or PDF.");
  if (problem) return Response.json({ error: problem }, { status: 400 });
  const session = await readSession(date!, design!);
  if (!session.startedAt) return Response.json({ error: "No cleaning record was saved for that date and name." }, { status: 404 });

  const photos = await reportPhotos(session);
  const pdf = format === "pdf";
  const file = pdf ? cleaningPdf(session, photos) : await cleaningExcel(session, photos);
  return new Response(file as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${reportFileName(session, pdf ? "pdf" : "xlsx")}"`,
      "Cache-Control": "no-store",
    },
  });
}
