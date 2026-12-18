import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { normalizeLocale } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { USER_SESSION_COOKIE, readUserSession } from "@/lib/user-auth";

export async function POST(request: Request) {
  const formData = await request.formData();
  const locale = normalizeLocale(formData.get("locale"));
  const placeSlug = String(formData.get("placeSlug") ?? "").trim();

  const back = new URL(`/${locale}/places/${placeSlug}`, request.url);
  const redirect = (url: URL) => NextResponse.redirect(url);

  const cookieStore = await cookies();
  const session = readUserSession(cookieStore.get(USER_SESSION_COOKIE)?.value);

  if (!session) {
    return NextResponse.redirect(new URL(`/${locale}/login`, request.url));
  }

  // Rate limit: 20 ta saqlash / soat / foydalanuvchi
  const saveKey = `save:${session.userId}`;
  if (!(await checkRateLimit(saveKey, 20, 60 * 60 * 1000))) {
    back.searchParams.set("error", "RATE_LIMITED");
    return redirect(back);
  }

  if (!process.env.DATABASE_URL) {
    back.searchParams.set("error", "DB_NOT_CONFIGURED");
    return redirect(back);
  }

  try {
    const place = await prisma.place.findUnique({
      where: { slug: placeSlug },
      select: { id: true },
    });

    if (!place) {
      back.searchParams.set("error", "PLACE_NOT_FOUND");
      return redirect(back);
    }

    const existing = await prisma.savedPlace.findUnique({
      where: { userId_placeId: { userId: session.userId, placeId: place.id } },
    });

    if (existing) {
      // Saqlangan bo'lsa — o'chirish (toggle)
      await prisma.savedPlace.delete({
        where: { userId_placeId: { userId: session.userId, placeId: place.id } },
      });
    } else {
      await prisma.savedPlace.create({
        data: { userId: session.userId, placeId: place.id, type: "WANT_TO_GO" },
      });
    }

    return redirect(back);
  } catch (error) {
    console.error("[api] places/save error:", error);
    back.searchParams.set("error", "UNKNOWN");
    return redirect(back);
  }
}
