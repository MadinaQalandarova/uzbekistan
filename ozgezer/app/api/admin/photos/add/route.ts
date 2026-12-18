import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { ADMIN_SESSION_COOKIE, readAdminSession } from "@/lib/auth";
import { isHttpUrl } from "@/lib/admin-validation";
import { addPlacePhoto, invalidateCatalog } from "@/lib/data/catalog-service";
import { normalizeLocale } from "@/lib/i18n";
import { uploadPlacePhoto } from "@/lib/storage";

/* Lokal fayl (/places/xxx.jpg) yoki tashqi https rasm manzili */
function isAllowedImageUrl(value: string) {
  if (value.startsWith("/") && !value.startsWith("//")) {
    return /^\/[\w\-./]+\.(jpe?g|png|webp|avif)$/i.test(value) && !value.includes("..");
  }
  return isHttpUrl(value) && value.startsWith("https://") && value.length <= 500;
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const locale = normalizeLocale(formData.get("locale"));
  const slug = String(formData.get("slug") ?? "").trim();
  const back = (query: string) =>
    NextResponse.redirect(
      new URL(`/${locale}/admin/places/${encodeURIComponent(slug)}?${query}#photos`, request.url),
    );

  const cookieStore = await cookies();
  const session = readAdminSession(cookieStore.get(ADMIN_SESSION_COOKIE)?.value);

  if (!session) {
    return NextResponse.redirect(new URL(`/${locale}/admin/login`, request.url));
  }

  try {
    const file = formData.get("file");
    const urlInput = String(formData.get("url") ?? "").trim();
    const altText = String(formData.get("altText") ?? "").trim().slice(0, 200);

    let url: string;
    if (file instanceof File && file.size > 0) {
      url = await uploadPlacePhoto(slug, file);
    } else if (urlInput) {
      if (!isAllowedImageUrl(urlInput)) throw new Error("INVALID_IMAGE_URL");
      url = urlInput;
    } else {
      throw new Error("NO_IMAGE");
    }

    await addPlacePhoto(slug, url, altText);
    invalidateCatalog();
    return back("photoAdded=1");
  } catch (error) {
    console.error("[api] admin/photos/add error:", error);
    const code =
      error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : "UNKNOWN";
    return back(`error=${code}`);
  }
}
