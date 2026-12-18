import { prisma } from "@/lib/prisma";

/*
 * Rate-limit: asosiy ombor — PostgreSQL ("RateLimit" jadvali).
 * Vercel serverless'da har bir instansiyaning xotirasi alohida, shuning uchun
 * faqat xotiradagi Map brute-force'dan himoya qilmaydi. Baza ulanmagan yoki
 * jadval hali yaratilmagan bo'lsa — xotiradagi zaxira rejimga o'tamiz.
 */

type Entry = { count: number; resetAt: number };
const store = new Map<string, Entry>();

function checkMemoryRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = store.get(key);
  if (!entry || now > entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

let dbWarningLogged = false;

async function checkDbRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const resetAt = new Date(Date.now() + windowMs);

  /* Bitta atomik so'rov: oyna tugagan bo'lsa hisoblagich 1 dan boshlanadi, aks holda +1 */
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" < NOW() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" < NOW() THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
    RETURNING "count"
  `;

  /* Vaqti-vaqti bilan eskirgan yozuvlarni tozalaymiz (~1% so'rovlarda) */
  if (Math.random() < 0.01) {
    prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "resetAt" < NOW()`.catch(() => {});
  }

  return Number(rows[0]?.count ?? 1) <= limit;
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  if (process.env.DATABASE_URL) {
    try {
      return await checkDbRateLimit(key, limit, windowMs);
    } catch (error) {
      if (!dbWarningLogged) {
        dbWarningLogged = true;
        console.error(
          "[rate-limit] DB rate-limit ishlamadi, xotiradagi zaxiraga o'tildi " +
            "(migratsiya qo'llanganmi? npm run prisma:migrate:deploy):",
          error,
        );
      }
    }
  }
  return checkMemoryRateLimit(key, limit, windowMs);
}

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

// Har daqiqada eski yozuvlarni tozalash (xotira oqishini oldini oladi)
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of store) if (now > v.resetAt) store.delete(k);
  }, 60_000);
}
