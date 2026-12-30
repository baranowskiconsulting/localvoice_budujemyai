// Obrazek do udostępnień (strona/og.png, 1200×630) i ikony PNG strony localvoice.budujemyai.pl
// (wzorzec: budujemyai-live/narzedzia/og.mjs). Renderuje szablon HTML w Chrome/Edge przez playwright-core.
// Czcionka systemowa (Segoe UI), jak na stronie; obrazy wbudowane jako data:.
// Użycie: node narzedzia/og.mjs
//   PLAYWRIGHT_CORE — ścieżka do pakietu playwright-core (domyślnie z projektu danielbaranowski.pl)
//   CHROME          — ścieżka do Chrome albo Edge
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const STRONA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'strona');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'C:/dev/danielbaranowski.pl/node_modules/playwright-core');
const CHROME = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p));

const dane = (plik, typ) => `data:${typ};base64,${fs.readFileSync(path.join(STRONA, plik)).toString('base64')}`;

// Styl jak obrazek strony Dyktafonu (og-dyktafon.png): ciemne tło, ikona z nazwą, duże hasło, fioletowa plakietka,
// po prawej prawdziwe okno aplikacji. Czcionka systemowa (Segoe UI), jak na stronie.
const OG = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><style>
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; background: #141413; color: #fff; font-family: "Segoe UI Variable Display", "Segoe UI", sans-serif; position: relative; overflow: hidden; }
.lewa { position: absolute; left: 70px; top: 72px; width: 640px; }
.marka { display: flex; align-items: center; gap: 18px; }
.marka img { width: 60px; height: 60px; border-radius: 14px; }
.marka b { display: block; font-size: 30px; font-weight: 700; line-height: 1.1; }
.marka span { display: block; font-size: 21px; color: #a3a19b; }
h1 { margin-top: 64px; font-size: 64px; font-weight: 700; line-height: 1.1; letter-spacing: -0.01em; }
p { margin-top: 26px; font-size: 29px; line-height: 1.4; color: #c9c7c1; font-family: "Segoe UI", sans-serif; }
.plakietka { display: inline-block; margin-top: 30px; padding: 9px 22px; border-radius: 999px; background: #29243f; color: #c4b8ff; font-size: 23px; font-family: "Segoe UI", sans-serif; }
.okno { position: absolute; right: 48px; top: 34px; width: 412px; height: 562px; border-radius: 14px; overflow: hidden; background: #0b0f17; border: 1px solid #34333b; box-shadow: 0 18px 50px rgba(0,0,0,.5); }
.okno img { display: block; width: 100%; }
</style></head><body>
<div class="lewa">
  <div class="marka"><img src="${dane('favicon.svg', 'image/svg+xml')}"><div><b>LocalVoice</b><span>BudujemyAI</span></div></div>
  <h1>Mów zamiast pisać.<br>Tekst sam wpada<br>przy kursorze.</h1>
  <p>Whisper na Twoim komputerze.<br>Bez chmury, bez konta, bezpłatnie.</p>
  <span class="plakietka">Windows 10/11 · open source</span>
</div>
<div class="okno"><img src="${dane('img/panel-gora.webp', 'image/webp')}"></div>
</body></html>`;

const IKONA = (px) => `<!doctype html><html><head><style>html,body{margin:0;width:${px}px;height:${px}px;overflow:hidden;background:transparent}img{display:block;width:${px}px;height:${px}px}</style></head>
<body><img src="data:image/svg+xml;base64,${fs.readFileSync(path.join(STRONA, 'favicon.svg')).toString('base64')}"></body></html>`;

async function zrob(przegladarka, html, w, h, plik) {
  const ctx = await przegladarka.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  // favicon z przezroczystymi rogami; ikona iPhone'a pełnym kwadratem (iOS sam zaokrągla rogi)
  if (plik === 'apple-touch-icon.png') await page.addStyleTag({ content: 'html,body{background:#111827}' });
  await page.screenshot({ path: path.join(STRONA, plik), omitBackground: plik === 'favicon-48.png' });
  await ctx.close();
  console.log(`${plik} ${w}×${h}`);
}

const przegladarka = await chromium.launch({ executablePath: CHROME });
try {
  await zrob(przegladarka, OG, 1200, 630, 'og.png');
  await zrob(przegladarka, IKONA(48), 48, 48, 'favicon-48.png');
  await zrob(przegladarka, IKONA(180), 180, 180, 'apple-touch-icon.png');
} finally {
  await przegladarka.close();
}
