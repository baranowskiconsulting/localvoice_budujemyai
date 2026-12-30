// aplikacja/glowny/ustawienia.js — ustawienia LocalVoice (runtime/ustawienia.json): wartości domyślne i sprawdzanie.
// Czyste funkcje — testy w testy/ustawienia.test.js.

import fs from 'node:fs';
import path from 'node:path';

export const MODELE = Object.freeze(['auto', 'large-v3', 'large-v3-turbo', 'small']);
export const JEZYKI = Object.freeze(['pl', '']); // '' = Whisper rozpozna sam
export const SKROT_DOMYSLNY = Object.freeze([0xa3]); // Prawy Ctrl

/** @param {string} folderDokumentow */
export function domyslne(folderDokumentow) {
  return {
    model: 'auto',
    jezyk: 'pl',
    skrot: [...SKROT_DOMYSLNY],
    mikrofon: '',
    zapis: false,
    folder: path.join(folderDokumentow, 'LocalVoice'),
  };
}

/** Łączy zapisane/nowe wartości z bieżącymi, odrzucając złe. Zwraca nowy obiekt. */
export function scal(biezace, nowe) {
  const w = { ...biezace };
  if (!nowe || typeof nowe !== 'object') return w;
  if (MODELE.includes(nowe.model)) w.model = nowe.model;
  if (JEZYKI.includes(nowe.jezyk)) w.jezyk = nowe.jezyk;
  if (Array.isArray(nowe.skrot) && nowe.skrot.length >= 1 && nowe.skrot.length <= 3
      && nowe.skrot.every((v) => Number.isInteger(v) && v > 0 && v < 256 && v !== 0x1b)) w.skrot = [...nowe.skrot];
  if (typeof nowe.mikrofon === 'string' && nowe.mikrofon.length < 300) w.mikrofon = nowe.mikrofon;
  if (typeof nowe.zapis === 'boolean') w.zapis = nowe.zapis;
  if (typeof nowe.folder === 'string' && nowe.folder.trim() && path.isAbsolute(nowe.folder)) w.folder = nowe.folder;
  return w;
}

/** @param {string} plik @param {object} bazowe */
export function wczytaj(plik, bazowe) {
  try {
    return scal(bazowe, JSON.parse(fs.readFileSync(plik, 'utf8')));
  } catch {
    return { ...bazowe };
  }
}

/** Zapis atomowy (plik tymczasowy + zamiana). */
export function zapisz(plik, ustawienia) {
  fs.mkdirSync(path.dirname(plik), { recursive: true });
  const tymczasowy = `${plik}.${process.pid}.tmp`;
  fs.writeFileSync(tymczasowy, `${JSON.stringify(ustawienia, null, 2)}\n`);
  fs.renameSync(tymczasowy, plik);
}

/** Czy autostart jest włączony: wpis o tej nazwie z tym samym programem, niewyłączony w Menedżerze zadań.
 *  Z app.getLoginItemSettings().launchItems, nie z openAtLogin: Electron 45 gubi przy odczycie argument
 *  --ukryty i wtedy openAtLogin jest zawsze false. Czysta funkcja. */
export function autostartWlaczony(ustawieniaLogowania, nazwa, program) {
  return (ustawieniaLogowania?.launchItems ?? []).some((w) => w.name === nazwa && w.enabled !== false
    && String(w.path).toLowerCase() === String(program).toLowerCase());
}
