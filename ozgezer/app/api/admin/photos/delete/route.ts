import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { ADMIN_SESSION_COOKIE, readAdminSession } from "@/lib/auth";
import { deletePlacePhoto, invalidateCatalog } from "@/lib/data/catalog-service";
import { normalizeLocale } from "@/lib/i18n";
import { deleteStoredPhoto } from "@/lib/storage";

export async function POST(request: Request) {
  const formData = await request.formData();
  const locale = normalizeLocale(formData.get("locale"));
  const slug = String(formData.get("slug") ?? "").trim();
  const photoId = String(formData.get("photoId") ?? "").trim();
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
    const url = await deletePlacePhoto(photoId);
    await deleteStoredPhoto(url);
    invalidateCatalog();
    return back("photoDeleted=1");
  } catch (error) {
    console.error("[api] admin/photos/delete error:", error);
    const code =
      error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : "UNKNOWN";
    return back(`error=${code}`);
  }
}
