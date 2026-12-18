# O'zGezer

O'zGezer — O'zbekiston bo'ylab sayohat joylarini kashf etish platformasi. 29+ maskan, 13 ta hudud, 6 ta kategoriya, 3 til (uz/ru/en), sharhlar, reytinglar va interaktiv xarita bilan.

Live: https://ozgezer.vercel.app

## Xususiyatlari

- **Katalog**: tarixiy, tabiat, dam olish, ovqat, bozorlar va muzeylar — 13 ta hudud bo'ylab
- **Qidiruv**: matn, viloyat va kategoriya bo'yicha filtrlash (viloyat/kategoriya nomi ham qidiriladi)
- **Xarita**: Leaflet (OSM standard tiles, kalitsiz) + Yandex Go (AppMetrica, 6 xona aniqlik) / Google Maps yo'nalishlari
- **Sharhlar va reytinglar**: foydalanuvchi izohlari moderatsiyadan keyin chiqadi (PENDING), HTML sanitizatsiya, 1000 belgi limiti
- **Ro'yxatdan o'tish**: email validatsiya, scrypt parol hashing, rate-limit
- **Xavfsizlik**: alohida `USER_SECRET`/`ADMIN_SECRET`, HSTS, Permissions-Policy, rate-limit barcha yozuv endpointlarida (view/review/save)
- **PWA**: manifest, service worker (faqat static assets cache), offline qo'llab-quvvatlash
- **Responsivlik**: 320–1440px da horizontal overflow yo'q (scrollbar-gutter: stable, drawer scroll-lock tuzatildi)
- **Tungi rejim**: qotmasdan instant almashadi
- **Tasodifiy joy**: navbar CTA sizni kutilmagan maskanga olib boradi
- **3D virtual sayohat**: 360° panoramalar (Pannellum) — ba'zi joylarda "Virtual sayohat · 3D" bo'limi
- **i18n**: uz/ru/en — sahifalar va kontent (heroTitle, aria-label, barcha UI matnlar) tarjima qilingan

## Texnologiyalar

- Next.js 16 App Router (Turbopack), TypeScript, Tailwind CSS 4
- Prisma 7 + PostgreSQL (Supabase) + `@prisma/adapter-pg`
- Leaflet / React-Leaflet, Pannellum (360°), o'z i18n tizimi (`lib/i18n.ts`, uz/ru/en)
- Vercel hosting

## Ishga tushirish

```bash
cd ozgezer
npm install
cp ../.env.example .env.local  # DATABASE_URL, DIRECT_URL, ADMIN_*, USER_SECRET
npx prisma generate
npx prisma migrate deploy   # migratsiyalarni qo'llash
npm run prisma:seed         # 29 joy + 13 hudud + 6 kategoriya
npm run dev                 # http://localhost:3000
```

**.env.local** muhim o'zgaruvchilar:

| O'zgaruvchi | Tavsif |
|---|---|
| `DATABASE_URL` / `DIRECT_URL` | Supabase PostgreSQL |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_SECRET` | Admin kirish |
| `USER_SECRET` | User sessiyalar uchun alohida kalit (bo'lmasa dev'da ADMIN_SECRET ishlatiladi; production'da majburiy) |
| `NEXT_PUBLIC_SITE_URL` | Deployment URL (metadataBase uchun) |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Admin paneldan rasm yuklash (Supabase Storage). Service key faqat serverda turadi |
| `SUPABASE_STORAGE_BUCKET` | Ixtiyoriy, standart `place-photos` (Supabase'da **public** bucket sifatida yarating) |

## Ma'lumotlar bazasi migratsiyalari

Sxema endi `prisma/migrations/` orqali boshqariladi (`db push` o'rniga).

**Mavjud baza (Supabase production) uchun — bir marta:** jadvallar allaqachon bor, shuning uchun boshlang'ich migratsiya "qo'llangan" deb belgilanadi, hech narsa o'zgarmaydi:

```bash
npm run prisma:baseline        # prisma migrate resolve --applied 0_init
```

**Keyingi o'zgarishlar:**

```bash
# schema.prisma ni o'zgartiring, so'ng:
npm run prisma:migrate -- --name <o'zgarish-nomi>   # lokal/dev bazada yangi migratsiya
npm run prisma:migrate:deploy                       # production bazaga qo'llash
```

Yangi bo'sh baza uchun `npm run prisma:migrate:deploy` hamma jadvallarni yaratadi.

## Endpoint urlari (rate-limited)

- `POST /api/places/view` — 1 view / 5 daqiqa / IP
- `POST /api/reviews/submit` — 3 izoh / soat / user
- `POST /api/places/save` — 20 saqlash / soat / user

## Skriptlar

- `npm run dev` — dev server (Turbopack)
- `npm run build` — `prisma generate && next build`
- `npm run lint` — ESLint
- `npm run prisma:seed` — seed ma'lumotlarini DB ga yuklash
- `node scripts/generate-demo-panorama.mjs` — demo 360° panorama yasash (faqat namuna uchun)

## Virtual 3D sayohat (360° panorama) qo'shish

1. 360° kamerada **2:1 equirectangular** suratga oling (JPG, eni 2048+ px tavsiya etiladi)
2. Faylni `public/panoramas/<slug>-1.jpg` nomi bilan saqlang
3. `lib/place-stories.ts` dagi `PLACE_PANORAMAS` ga qo'shing:
   `"savitskiy-muzeyi": [{ src: "/panoramas/savitskiy-1.jpg", label: { uz: "Asosiy zal", ru: "Главный зал", en: "Main hall" } }]`
4. Joy sahifasida **"Virtual sayohat · 3D"** bo'limi avtomatik chiqadi (Pannellum viewer, kalitsiz, barmoq/sichqon bilan aylantiriladi)

Demo uchun `public/panoramas/demo-savitskiy-hall.png` qo'yilgan — real suratlar chiqqach uni o'chiring va yozuvni yangilang.

## Hissa qo'shish

1. `.env.local` da zarur o'zgaruvchilarni o'rnating
2. Yangi joy qo'shish: admin panel → Joylar → Yangi joy. Rasmlarni joyni tahrirlash sahifasidagi **Rasmlar** bo'limidan yuklang (fayl yoki URL). Statik `PLACE_IMAGES` faqat zaxira sifatida ishlatiladi
3. `npm run build` va `npm run lint` bilan tekshiring, so'ng commit qiling