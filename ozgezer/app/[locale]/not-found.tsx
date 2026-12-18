import Link from "next/link";
import { headers } from "next/headers";

const TEXT = {
  uz: {
    title: "Sahifa topilmadi",
    body: "Siz izlagan sahifa mavjud emas yoki ko'chirilgan.",
    home: "Bosh sahifa",
    explore: "Joylarni izlash",
  },
  ru: {
    title: "Страница не найдена",
    body: "Страница, которую вы ищете, не существует или была перемещена.",
    home: "Главная",
    explore: "Поиск мест",
  },
  en: {
    title: "Page not found",
    body: "The page you are looking for doesn't exist or has been moved.",
    home: "Home",
    explore: "Explore places",
  },
} as const;

export default async function NotFound() {
  const requested = (await headers()).get("x-ozgezer-locale");
  const locale = requested === "ru" || requested === "en" ? requested : "uz";
  const t = TEXT[locale];

  return (
    <section className="container-shell flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <p className="text-sm uppercase tracking-[0.28em] text-[var(--color-teal)]">404</p>
      <h1 className="display-title mt-3 text-3xl font-semibold text-[var(--color-ink)] md:text-4xl">
        {t.title}
      </h1>
      <p className="mt-3 max-w-md text-[var(--color-ink)]/65">{t.body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href={`/${locale}`}
          className="rounded-full bg-[var(--color-sky)] px-6 py-3 text-sm font-semibold text-[var(--color-on-accent)] transition hover:opacity-90"
        >
          {t.home}
        </Link>
        <Link
          href={`/${locale}/explore`}
          className="rounded-full border border-[var(--color-ink)]/10 px-6 py-3 text-sm font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-sky)]"
        >
          {t.explore}
        </Link>
      </div>
    </section>
  );
}
