import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "pannellum/build/pannellum.css";
import { SwRegistrar } from "@/components/sw-registrar";

export const metadata: Metadata = {
  title: {
    default: "O'zGezer — O'zbekiston sayohat atlasi",
    template: "%s | O'zGezer",
  },
  description:
    "O'zbekiston bo'ylab tarixiy, tabiiy va mahalliy sayohat joylarini kashf eting. Reyting, izohlar va xarita asosida eng yaxshi joylarni toping.",
  keywords: ["O'zbekiston", "sayohat", "turizm", "joylar", "Uzbekistan", "travel", "atlas"],
  openGraph: {
    type: "website",
    siteName: "O'zGezer",
    title: "O'zGezer — O'zbekiston sayohat atlasi",
    description:
      "O'zbekiston bo'ylab tarixiy, tabiiy va mahalliy sayohat joylarini kashf eting.",
    locale: "uz_UZ",
    alternateLocale: ["ru_RU", "en_US"],
  },
  twitter: {
    card: "summary_large_image",
    title: "O'zGezer — O'zbekiston sayohat atlasi",
    description: "O'zbekiston bo'ylab sayohat joylarini kashf eting.",
  },
  robots: {
    index: true,
    follow: true,
  },
  /* PWA */
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "O'zGezer",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/icons/icon-96.png",  sizes: "96x96",   type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/icon.svg",     type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

const LOCALES = ["uz", "ru", "en"];

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const requested = (await headers()).get("x-ozgezer-locale") ?? "";
  const lang = LOCALES.includes(requested) ? requested : "uz";

  return (
    <html lang={lang} className="h-full scroll-smooth antialiased" suppressHydrationWarning>
      {/*
        Flash prevention: runs synchronously before first paint.
        Reads saved theme from localStorage (or OS preference) and
        sets data-theme on <html> before React hydrates.
      */}
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('ozgezer-theme')||'dark';document.documentElement.dataset.theme=t;var p=localStorage.getItem('ozgezer-palette')||'mocha';document.documentElement.dataset.palette=p;var m=location.pathname.match(/^\\/(uz|ru|en)\\b/);if(m)document.documentElement.lang=m[1];}catch(e){}})();`,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.addEventListener('error',function(e){if(e.message&&e.message.includes("Cannot read properties of undefined (reading 'startTime')"))e.preventDefault()});`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <SwRegistrar />
        {children}
      </body>
    </html>
  );
}
