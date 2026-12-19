import { prisma } from "@/lib/prisma";
import { roboGate } from "@/lib/rbac";
import { CleaningRefused, cleaningAnswer, readSession, removePhoto } from "@/lib/robo/cleaningDb";

/**
 * GET /api/robo/cleaning/photos/[id]?v=edited|original: the image itself
 * (CR-011). `edited` falls back to the original when the photo was not edited.
 * A stored photo never changes (an edit is a new row), so it may be cached.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = await roboGate();
  if (refused) return refused;
  const { id } = await params;
  const wantEdited = new URL(req.url).searchParams.get("v") !== "original";
  const photo = await prisma.roboCleaningPhoto.findUnique({
    where: { id },
    select: { originalData: true, originalType: true, editedData: true, editedType: true },
  });
  if (!photo) return Response.json({ error: "Photo not found." }, { status: 404 });
  const useEdited = wantEdited && photo.editedData && photo.editedType;
  const type = useEdited ? photo.editedType! : photo.originalType;
  return new Response(new Uint8Array(useEdited ? photo.editedData! : photo.originalData), {
    headers: {
      "Content-Type": type,
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Disposition": `inline; filename="${useEdited ? "edited" : "original"}-${id}.${type.split("/")[1] ?? "jpg"}"`,
    },
  });
}

/** DELETE: takes the photo off its row. The images are kept and the row is marked removed. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = await roboGate();
  if (refused) return refused;
  const { id } = await params;
  try {
    const { date, designName } = await removePhoto(id);
    return Response.json(await cleaningAnswer(await readSession(date, designName)), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof CleaningRefused) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
