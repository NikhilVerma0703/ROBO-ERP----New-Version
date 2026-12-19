/**
 * Getting a cleaning photo to the server (CR-011).
 *
 * The same bounds as the trial setup's reference photo (TrialConsumableField):
 * a phone photo is often 4 to 8 MB and a hosted ERP refuses a request over
 * 4.5 MB, so a large one is brought to 2048 px on the device first, and the
 * original and the edited image together are kept under one request's limit.
 */
import type { PhotoEdits } from "@/components/robo/trial/PhotoEditor";
import type { CleaningPayload } from "./types";

const MAX_SIDE = 2048;
const SHRINK_OVER = 1.5 * 1024 * 1024;
const UPLOAD_LIMIT = 4 * 1024 * 1024;
const PAIR_LIMIT = 3.8 * 1024 * 1024;

async function toJpeg(source: Blob, scale: number, quality: number): Promise<Blob | null> {
  const bmp = await createImageBitmap(source);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** The picked photo, checked and brought within bounds. Throws with the sentence to show. */
export async function preparePhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("Pick an image.");
  if (file.size > 15 * 1024 * 1024) throw new Error("That photo is larger than 15 MB.");
  let side = 0;
  try {
    const bmp = await createImageBitmap(file);
    side = Math.max(bmp.width, bmp.height);
    bmp.close();
  } catch {
    // A format this browser cannot draw (HEIC outside Safari): sent as it is, if it fits.
    if (file.size > UPLOAD_LIMIT) throw new Error("This photo is too large to send and cannot be resized in this browser. Take it again as a JPEG.");
    return file;
  }
  if (file.size <= SHRINK_OVER && side <= MAX_SIDE) return file;
  const blob = await toJpeg(file, Math.min(1, MAX_SIDE / side), 0.85);
  if (!blob) return file;
  return new File([blob], `${(file.name || "photo").replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
}

export async function uploadPhoto(
  row: { date: string; designName: string; pointKey: string },
  photo: { file?: File; fromId?: string; edited: Blob | null; edits: PhotoEdits | null; notes: string },
): Promise<CleaningPayload> {
  const originalSize = photo.file?.size ?? 0;
  let edited = photo.edited;
  for (const quality of [0.75, 0.6, 0.45]) {
    if (!edited || originalSize + edited.size <= PAIR_LIMIT) break;
    edited = (await toJpeg(edited, 1, quality)) ?? edited;
  }
  if (edited && originalSize + edited.size > PAIR_LIMIT) {
    throw new Error("This photo is too large to save with its edits. Use Size 50% in the editor and save again.");
  }
  const fd = new FormData();
  fd.append("date", row.date);
  fd.append("designName", row.designName);
  fd.append("pointKey", row.pointKey);
  if (photo.file) fd.append("original", photo.file);
  if (photo.fromId) fd.append("fromId", photo.fromId);
  if (edited) fd.append("edited", new File([edited], "edited.jpg", { type: edited.type || "image/jpeg" }));
  if (photo.edits) fd.append("edits", JSON.stringify(photo.edits));
  if (photo.notes) fd.append("notes", photo.notes);
  const res = await fetch("/api/robo/cleaning/photos", { method: "POST", body: fd });
  const data = (await res.json().catch(() => ({}))) as CleaningPayload & { error?: string };
  if (!res.ok) throw new Error(data.error || "The photo could not be saved.");
  return data;
}
