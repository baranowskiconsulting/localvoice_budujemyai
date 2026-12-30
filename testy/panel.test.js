// Testy procesu głównego panelu (czyste funkcje):  node --test "testy/**/*.test.js"
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { plikDlaAdresu } from '../aplikacja/glowny/protokol.js';
import { podzielLinie } from '../aplikacja/glowny/silnik.js';
import * as U from '../aplikacja/glowny/ustawienia.js';

const REPO = 'C:\\repo';

test('ustawienia: domyślne i odrzucanie złych wartości', () => {
  const d = U.domyslne('C:\\Users\\x\\Documents');
  assert.equal(d.model, 'auto');
  assert.deepEqual(d.skrot, [0xa3]);
  assert.equal(d.folder, path.join('C:\\Users\\x\\Documents', 'LocalVoice'));
  const w = U.scal(d, { model: 'gpt', jezyk: 'de', skrot: [0x1b], folder: 'wzgledny', zapis: 'tak', mikrofon: 5 });
  assert.deepEqual(w, d);
  const ok = U.scal(d, { model: 'small', jezyk: '', skrot: [0xa2, 0x20], folder: 'D:\\Notatki', zapis: true, mikrofon: 'BRIO' });
  assert.deepEqual(ok, { model: 'small', jezyk: '', skrot: [0xa2, 0x20], folder: 'D:\\Notatki', zapis: true, mikrofon: 'BRIO' });
});

test('ustawienia: zapis i odczyt, uszkodzony plik = domyślne', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-'));
  const plik = path.join(folder, 'runtime', 'ustawienia.json');
  const d = U.domyslne(folder);
  U.zapisz(plik, U.scal(d, { model: 'large-v3', zapis: true }));
  assert.equal(U.wczytaj(plik, d).model, 'large-v3');
  fs.writeFileSync(plik, '{zly');
  assert.deepEqual(U.wczytaj(plik, d), d);
  fs.rmSync(folder, { recursive: true, force: true });
});

test('silnik: dzielenie strumienia na linie', () => {
  assert.deepEqual(podzielLinie('{"a":1}\r\n{"b"'), [['{"a":1}'], '{"b"']);
  assert.deepEqual(podzielLinie('\n\n'), [[], '']);
});

test('protokół: tylko pliki okien i zasobów, bez wyjścia z repo', () => {
  assert.equal(plikDlaAdresu('app://localvoice/aplikacja/okna/panel/index.html', REPO), path.join(REPO, 'aplikacja', 'okna', 'panel', 'index.html'));
  assert.equal(plikDlaAdresu('app://localvoice/aplikacja/okna/../../runtime/ustawienia.json', REPO), null);
  assert.equal(plikDlaAdresu('app://localvoice/aplikacja/okna/%2e%2e/glowny/index.js', REPO), null);
  assert.equal(plikDlaAdresu('app://localvoice/silnik/localvoice.py', REPO), null);
  assert.equal(plikDlaAdresu('app://inny/aplikacja/okna/panel/index.html', REPO), null);
  assert.equal(plikDlaAdresu('app://localvoice/aplikacja/okna/panel/plik.exe', REPO), null);
});

test('autostart: odczyt z launchItems (Electron gubi --ukryty w openAtLogin)', () => {
  const exe = 'C:\\dev\\lv\\electron.exe';
  const wpis = { name: 'LocalVoice', path: exe, args: ['C:\\dev\\lv'], scope: 'user', enabled: true };
  assert.equal(U.autostartWlaczony({ openAtLogin: false, launchItems: [wpis] }, 'LocalVoice', exe.toUpperCase()), true);
  assert.equal(U.autostartWlaczony({ launchItems: [{ ...wpis, enabled: false }] }, 'LocalVoice', exe), false); // wyłączony w Menedżerze zadań
  assert.equal(U.autostartWlaczony({ launchItems: [{ ...wpis, path: 'C:\\inny\\electron.exe' }] }, 'LocalVoice', exe), false);
  assert.equal(U.autostartWlaczony({ launchItems: [] }, 'LocalVoice', exe), false);
  assert.equal(U.autostartWlaczony(undefined, 'LocalVoice', exe), false);
});
