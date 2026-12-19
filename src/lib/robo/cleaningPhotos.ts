/** A record's reference photos, made ready for the Excel and the PDF (CR-012). */
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import type { SessionView } from "@/lib/robo/cleaning";
import type { ReportPhoto, ReportPhotos } from "@/lib/robo/cleaningReport";

/** Tried in turn until a record's photos fit one answer of a hosted ERP (4.5 MB). */
const SIDES = [1000, 720, 480, 320];
const LIMIT = 3 * 1024 * 1024;

const jpeg = async (bytes: Uint8Array, side: number): Promise<ReportPhoto> => {
  const { data, info } = await sharp(bytes, { failOn: "none" })
    .rotate() // the way up the camera noted
    .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 74 })
    .toBuffer({ resolveWithObject: true });
  return { jpeg: new Uint8Array(data), width: info.width, height: info.height };
};

/** The photo the page shows, the edited one where there is one, for every photo of the record. */
export async function reportPhotos(session: SessionView): Promise<ReportPhotos> {
  const photos = new Map<string, ReportPhoto>();
  // One at a time: a stored photo can be several megabytes.
  for (const { id } of session.points.flatMap((p) => p.photos)) {
    const f = await prisma.roboCleaningPhoto.findUnique({ where: { id }, select: { originalData: true, editedData: true } });
    if (!f) continue;
    try {
      photos.set(id, await jpeg(f.editedData ?? f.originalData, SIDES[0]));
    } catch { /* a format this server cannot open (HEIC): the file says so in its place */ }
  }
  for (const side of SIDES.slice(1)) {
    if ([...photos.values()].reduce((n, f) => n + f.jpeg.length, 0) <= LIMIT) break;
    for (const [id, f] of photos) photos.set(id, await jpeg(f.jpeg, side));
  }
  return photos;
}
