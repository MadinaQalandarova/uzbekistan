import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { ADMIN_SESSION_COOKIE, readAdminSession } from "@/lib/auth";
import { createRegion, invalidateCatalog } from "@/lib/data/catalog-service";
import { normalizeLocale } from "@/lib/i18n";

export async function POST(request: Request) {
  const formData = await request.formData();
  const locale = normalizeLocale(formData.get("locale"));
  const cookieStore = await cookies();
  const session = readAdminSession(cookieStore.get(ADMIN_SESSION_COOKIE)?.value);

  if (!session) {
    return NextResponse.redirect(new URL(`/${locale}/admin/login`, request.url));
  }

  try {
    await createRegion({
      slug: String(formData.get("slug") ?? "").trim(),
      nameUz: String(formData.get("nameUz") ?? "").trim(),
      nameRu: String(formData.get("nameRu") ?? "").trim(),
      nameEn: String(formData.get("nameEn") ?? "").trim(),
      summaryUz: String(formData.get("summaryUz") ?? "").trim(),
      summaryRu: String(formData.get("summaryRu") ?? "").trim(),
      summaryEn: String(formData.get("summaryEn") ?? "").trim(),
      focusUz: String(formData.get("focusUz") ?? "").trim(),
      focusRu: String(formData.get("focusRu") ?? "").trim(),
      focusEn: String(formData.get("focusEn") ?? "").trim(),
    });

    invalidateCatalog();
    return NextResponse.redirect(new URL(`/${locale}/admin/regions?created=1`, request.url));
  } catch (error) {
    console.error("[api] admin/regions/create error:", error);
    const code =
      error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : "UNKNOWN";
    return NextResponse.redirect(
      new URL(`/${locale}/admin/regions?error=${code}`, request.url),
    );
  }
}
