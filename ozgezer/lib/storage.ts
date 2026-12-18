import { randomBytes } from "node:crypto";

/**
 * Joy rasmlarini Supabase Storage'ga yuklash (REST API, qo'shimcha paketsiz).
 *
 * Kerakli env:
 *   SUPABASE_URL                — https://<project>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY   — faqat serverda! (NEXT_PUBLIC_ emas)
 *   SUPABASE_STORAGE_BUCKET     — ixtiyoriy, standart: "place-photos" (public bucket)
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel so'rov limiti ~4.5 MB

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

function getConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "place-photos";
  return url && key ? { url, key, bucket } : null;
}

export function canUploadPhotos() {
  return getConfig() !== null;
}

/* Brauzer yuborgan MIME turiga ishonmaymiz — faylning birinchi baytlarini tekshiramiz */
function sniffImageType(bytes: Uint8Array): string | null {
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...bytes.subarray(start, end));

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return "image/avif";
  return null;
}

export async function uploadPlacePhoto(placeSlug: string, file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("IMAGE_TOO_LARGE");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImageType(bytes);
  if (!type) throw new Error("INVALID_IMAGE_TYPE");

  const config = getConfig();
  if (!config) throw new Error("STORAGE_NOT_CONFIGURED");

  const path = `${placeSlug}/${Date.now()}-${randomBytes(4).toString("hex")}.${EXTENSIONS[type]}`;
  const response = await fetch(`${config.url}/storage/v1/object/${config.bucket}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.key}`,
      apikey: config.key,
      "Content-Type": type,
      "Cache-Control": "31536000",
      "x-upsert": "false",
    },
    body: bytes,
  });

  if (!response.ok) {
    console.error("[storage] upload failed:", response.status, await response.text());
    throw new Error("UPLOAD_FAILED");
  }

  return `${config.url}/storage/v1/object/public/${config.bucket}/${path}`;
}

/* Bazadan o'chirilgan rasm bizning bucket'da bo'lsa, faylni ham o'chiramiz (best-effort) */
export async function deleteStoredPhoto(publicUrl: string) {
  const config = getConfig();
  if (!config) return;

  const prefix = `${config.url}/storage/v1/object/public/${config.bucket}/`;
  if (!publicUrl.startsWith(prefix)) return;

  const path = publicUrl.slice(prefix.length);
  try {
    const response = await fetch(`${config.url}/storage/v1/object/${config.bucket}/${path}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${config.key}`, apikey: config.key },
    });
    if (!response.ok) {
      console.error("[storage] delete failed:", response.status, await response.text());
    }
  } catch (error) {
    console.error("[storage] delete error:", error);
  }
}
