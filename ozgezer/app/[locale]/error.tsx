"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";

const TEXT = {
  uz: { title: "Nimadir xato ketdi", body: "Sahifani yuklashda xatolik yuz berdi.", retry: "Qayta urinish", home: "Bosh sahifa" },
  ru: { title: "Что-то пошло не так", body: "При загрузке страницы произошла ошибка.", retry: "Повторить", home: "Главная" },
  en: { title: "Something went wrong", body: "An error occurred while loading this page.", retry: "Try again", home: "Home" },
} as const;

export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale === "ru" || params?.locale === "en" ? params.locale : "uz";
  const t = TEXT[locale];

  useEffect(() => {
    console.error("[page error]", error);
  }, [error]);

  return (
    <section className="container-shell flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <h1 className="display-title text-3xl font-semibold text-[var(--color-ink)] md:text-4xl">
        {t.title}
      </h1>
      <p className="mt-3 max-w-md text-[var(--color-ink)]/65">{t.body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-[var(--color-sky)] px-6 py-3 text-sm font-semibold text-[var(--color-on-accent)] transition hover:opacity-90"
        >
          {t.retry}
        </button>
        <Link
          href={`/${locale}`}
          className="rounded-full border border-[var(--color-ink)]/10 px-6 py-3 text-sm font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-sky)]"
        >
          {t.home}
        </Link>
      </div>
    </section>
  );
}
