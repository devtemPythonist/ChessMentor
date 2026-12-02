# ♞ ChessMentor — shaxmat ustozingiz

O'z xatolaringizdan o'rganish uchun shaxmat o'yinlari tahlili. Chess.com nikingizni kiriting, o'yinni tanlang —
ChessMentor har bir yurishni **Stockfish** bilan tahlil qiladi, sifatini taxtada ko'rsatadi va nima uchun yurish
yomon bo'lganini oddiy o'zbek tilida tushuntiradi. «🎯 Mashq» bo'limida xato qilgan pozitsiyalaringizni qayta yechasiz.

Hamma narsa brauzerda ishlaydi — server kerak emas. Telegram Mini App sifatida ham ishlaydi (@ChessMentorbot).

## Imkoniyatlar

- Chess.com Published-Data API orqali oxirgi o'yinlar (kalit kerak emas), oy tanlash
- Zaxira: Chess.com JSON yoki `.pgn` fayl yuklash, PGN matnini joylash
- Har bir yurish klassi: ★ Eng yaxshi, ! A'lo, ✓ Yaxshi, ?! Noaniqlik, ? Xato, ?? Qo'pol xato, □ Majburiy
- Baho chizig'i, g'alaba ehtimoli grafigi, aniqlik foizi (Lichess formulalari)
- Qoidaga asoslangan o'zbekcha izohlar: mat xavfi, o'tkazib yuborilgan mat, material yo'qotish/yutish
- Eng yaxshi davomni taxtada ko'rish, xatolar orasida sakrash, ←/→ tugmalari
- Mashq rejimi: o'z xatolaringizni topishmoq sifatida qayta yechish

## Ishga tushirish

Node.js 18+ kerak.

```bash
npm install        # bog'liqliklarni o'rnatish
npm run dev        # ishlab chiqish serveri (http://localhost:5173)
npm run build      # production yig'ish -> dist/
npm run preview    # yig'ilgan versiyani ko'rish
```

Tahlil testini Node'da ishga tushirish:

```bash
npm run test:analyze                                  # ichki namunaviy o'yin
node scripts/test-analyze.mjs games.json 0 14         # JSON fayldagi 0-o'yin, chuqurlik 14
node scripts/test-analyze.mjs game.pgn                # PGN fayl
```

`dist/` papkasi to'liq statik: uni istalgan hostingga (GitHub Pages, Netlify, Vercel, Cloudflare Pages)
istalgan papkaga joylash mumkin (`base: './'`). Stockfish'ning lite single-threaded versiyasi ishlatiladi,
shuning uchun maxsus COOP/COEP sarlavhalari kerak emas.

## Loyiha tuzilmasi

```
src/services/chesscom.js       Chess.com API, fayl/PGN o'qish, localStorage
src/engine/engine.js           UCI Stockfish o'rami (navbat bilan)
src/engine/useEngine.js        ilova uchun yagona dvigatel (Web Worker)
src/analysis/analyze.js        baholash, klassifikatsiya, aniqlik
src/analysis/explain.js        o'zbekcha izohlar
src/components/*.vue           BoardView, EvalBar, EvalGraph, GameList, GameView, TrainingPanel
public/engine/                 stockfish-19-lite-single.js + .wasm
public/cm-assets/              cm-chessboard donalari va sprite'lari
scripts/test-analyze.mjs       Node testi
```

## Android ilova (APK)

Ilova **Capacitor** bilan Android'ga o'ralgan (`android/` papkasi, paket nomi `uz.chessmentor.app`). Stockfish, taxta va mashqlar telefon ichida oflayn ishlaydi; faqat Chesscom o'yinlarini yuklash uchun internet kerak. Barcha ma'lumotlar (nik, mashqlar progressi) telefonning o'zida saqlanadi. APK'ni **GitHub Actions** yig'adi — kompyuterga Android Studio o'rnatish shart emas.

### 1. Workflow faylini joyiga qo'yish

`ci/android.yml` faylini `.github/workflows/android.yml` ga ko'chiring (papkalarni yarating) va commit qiling. Yoki GitHub saytida: repo → **Actions → New workflow → set up a workflow yourself** → nomini `android.yml` qilib, `ci/android.yml` ichidagi matnni joylang.

### 2. Imzo kaliti (GitHub Secrets)

Repo → **Settings → Secrets and variables → Actions → Secrets** ga `android-signing/SECRETS.txt` dagi qiymatlarni qo'shing:

- `ANDROID_KEYSTORE_BASE64` — `keystore.base64.txt` ichidagi matn
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS` — `chessmentor`
- `ANDROID_KEY_PASSWORD`

Secrets qo'shilmasa ham APK yig'iladi (debug imzo bilan), lekin har yig'ishda imzo boshqacha bo'lgani uchun yangilashda eski ilovani o'chirib o'rnatishga to'g'ri keladi.

### 3. APK'ni olish

`main` (yoki `master`) ga push qiling yoki **Actions → Android APK → Run workflow** ni bosing. 5–10 daqiqadan so'ng **Artifacts** bo'limida `ChessMentor-apk` paydo bo'ladi — zip ichidagi `ChessMentor.apk` ni telefonga o'rnating (noma'lum manbalardan o'rnatishga ruxsat bering).

Imzo kaliti (`.jks`) va parollarni xavfsiz joyda saqlang va Git'ga qo'shmang.

Mahalliy yig'ish (ixtiyoriy, Android Studio bilan): `npm run android:sync` → `npm run android:open`.

## Telegram Mini App sozlash (BotFather)

1. `npm run build` va `dist/` ni HTTPS hostingga joylang (masalan, `https://username.github.io/ChessMentor/`).
2. Telegram'da [@BotFather](https://t.me/BotFather) ga yozing.
3. `/mybots` → **@ChessMentorbot** → **Bot Settings** → **Menu Button** → **Configure menu button**.
4. Ilova URL manzilini yuboring, so'ng tugma nomini kiriting (masalan, `Tahlil`).
5. Ixtiyoriy: `/newapp` buyrug'i bilan to'liq Mini App yarating va xuddi shu URL'ni bering.

Ilova Telegram ichida ochilganini `tgWebApp` parametri orqali aniqlaydi, `telegram-web-app.js` ni faqat shunda yuklaydi,
`Telegram.WebApp.ready()` va `expand()` ni chaqiradi hamda Telegram mavzu ranglaridan foydalanadi.

## Litsenziyalar

- **Stockfish.js** — GPL-3.0 (https://github.com/nmrugg/stockfish.js). Dvigatel fayllari `public/engine/` da GPL-3.0 shartlari asosida tarqatiladi.
- **cm-chessboard** — MIT (https://github.com/shaack/cm-chessboard)
- **chess.js** — BSD-2-Clause (https://github.com/jhlywa/chess.js)
- **Capacitor** — MIT
- **Topishmoqlar** — Lichess ochiq bazasi, CC0 (30 000 talik qism: github.com/redsteadz/PuzzledChess)

Stockfish GPL-3.0 litsenziyasida bo'lgani uchun ilovani tarqatishda manba kodini ham ochiq qoldiring.
