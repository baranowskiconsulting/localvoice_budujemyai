// aplikacja/glowny/protokol.js — strony okien pod app://localvoice/<ścieżka względem repo> (wzorzec: budujemyai-live).
// Tylko pliki z białej listy, bez „..”, z typem MIME i ścisłą CSP; okna nie łączą się z siecią.

import fs from 'node:fs';
import path from 'node:path';

export const SCHEMAT = 'app';
export const HOST = 'localvoice';
export const ZRODLO = `${SCHEMAT}://${HOST}`;

export const DOZWOLONE = Object.freeze(['aplikacja/okna/', 'aplikacja/zasoby/']);

export const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
});

export const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'",
  "connect-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

/** Plik dla adresu app://localvoice/… albo null. Czysta funkcja. */
export function plikDlaAdresu(adres, repo) {
  let u;
  try { u = new URL(adres); } catch { return null; }
  if (u.protocol !== `${SCHEMAT}:` || u.host !== HOST) return null;
  let rel;
  try { rel = decodeURIComponent(u.pathname).replace(/^\/+/, ''); } catch { return null; }
  if (!rel || rel.includes('\\') || rel.split('/').some((c) => c === '..' || c === '.' || c === '')) return null;
  if (!DOZWOLONE.some((d) => rel.startsWith(d))) return null;
  if (!MIME[path.extname(rel).toLowerCase()]) return null;
  return path.join(repo, ...rel.split('/'));
}

/** Obsługa protocol.handle. */
export async function obsluzZadanie(zadanie, repo) {
  const plik = plikDlaAdresu(zadanie.url, repo);
  if (!plik) return new Response('Nie ma', { status: 404 });
  try {
    const dane = await fs.promises.readFile(plik);
    return new Response(dane, {
      headers: {
        'content-type': MIME[path.extname(plik).toLowerCase()],
        'content-security-policy': CSP,
        'x-content-type-options': 'nosniff',
        'cache-control': 'no-store',
      },
    });
  } catch {
    return new Response('Nie ma', { status: 404 });
  }
}
