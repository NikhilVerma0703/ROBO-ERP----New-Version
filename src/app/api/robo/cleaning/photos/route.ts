import type { Prisma } from "@prisma/client";
import { roboGate } from "@/lib/rbac";
import { MAX_PHOTO_BYTES, isImageType } from "@/lib/robo/trial";
import { cleanDesignName, sessionProblem } from "@/lib/robo/cleaning";
import { CleaningRefused, addPhoto, cleaningAnswer, readSession } from "@/lib/robo/cleaningDb";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/robo/cleaning/photos: a reference photo for one cleaning point (CR-011).
 *
 * multipart/form-data:
 *   date, designName, pointKey: the row it belongs to;
 *   original: the photo as taken or picked, OR
 *   fromId: a photo already on the row that was edited again;
 *   edited: the cropped / annotated image from the editor (optional);
 *   edits: the editor's steps as JSON, so it can be opened again (optional);
 *   notes: the photo's notes (optional).
 *
 * Both images are stored. Answers with the whole record.
 */
export async function POST(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const form = await req.formData().catch(() => null);
  if (!form) return json({ error: "Send the photo as a form upload." }, 400);
  const text = (k: string) => { const v = form.get(k); return typeof v === "string" ? v : ""; };

  const date = text("date"), designName = cleanDesignName(text("designName"));
  const problem = sessionProblem(date, designName);
  if (problem) return json({ error: problem }, 400);

  const original = form.get("original"), edited = form.get("edited");
  const hasOriginal = original instanceof File && original.size > 0;
  const hasEdited = edited instanceof File && edited.size > 0;
  if (hasOriginal && original.size > MAX_PHOTO_BYTES) return json({ error: "That photo is larger than 15 MB." }, 400);
  if (hasOriginal && !isImageType(original.type)) return json({ error: "Pick an image (JPEG, PNG, WebP or HEIC)." }, 400);
  if (hasEdited && (edited.size > MAX_PHOTO_BYTES || !isImageType(edited.type))) return json({ error: "The edited photo could not be read." }, 400);

  let edits: Prisma.InputJsonValue | undefined;
  if (text("edits")) {
    try { edits = JSON.parse(text("edits")) as Prisma.InputJsonValue; } catch { edits = undefined; }
  }
  try {
    await addPhoto({ date, designName, pointKey: text("pointKey") }, {
      original: hasOriginal ? { data: new Uint8Array(await original.arrayBuffer()), type: original.type, name: original.name || null } : null,
      fromId: text("fromId") || null,
      edited: hasEdited ? { data: new Uint8Array(await edited.arrayBuffer()), type: edited.type } : null,
      edits,
      notes: text("notes").trim() || null,
    });
  } catch (e) {
    if (e instanceof CleaningRefused) return json({ error: e.message }, e.status);
    throw e;
  }
  return json(await cleaningAnswer(await readSession(date, designName)), 201);
}
