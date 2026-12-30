// aplikacja/glowny/silnik.js — proces silnika (Python, silnik/localvoice.py) i rozmowa z nim JSON-em w liniach.
// Silnik pada → ponowne uruchomienie po chwili (najwyżej 5 razy z rzędu w ciągu minuty).

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Dzieli strumień na linie; zwraca [pełne linie, reszta]. Czysta funkcja. */
export function podzielLinie(bufor) {
  const czesci = bufor.split('\n');
  const reszta = czesci.pop();
  return [czesci.map((l) => l.replace(/\r$/, '')).filter((l) => l.trim()), reszta];
}

export function sciezkaPythona(repo) {
  return path.join(repo, '.venv', 'Scripts', 'python.exe');
}

export class Silnik {
  /**
   * @param {{repo: string, dziennik: string, naZdarzenie: (z: object) => void, plikTestowy?: string|null}} o
   */
  constructor({ repo, dziennik, naZdarzenie, plikTestowy = null }) {
    this.repo = repo;
    this.dziennik = dziennik;
    this.naZdarzenie = naZdarzenie;
    this.plikTestowy = plikTestowy;
    this.proces = null;
    this.koniec = false;
    this.padniecia = [];
    this.poStarcie = null; // wołane po każdym (ponownym) starcie — wysyła ustawienia
  }

  get dostepny() {
    return fs.existsSync(sciezkaPythona(this.repo));
  }

  start() {
    if (!this.dostepny) {
      this.naZdarzenie({ ev: 'stan', stan: 'blad', tekst: 'Brak silnika (Python w .venv). Uruchom narzedzia\\instaluj.ps1.' });
      return;
    }
    const argumenty = ['-X', 'utf8', '-u', path.join(this.repo, 'silnik', 'localvoice.py')];
    if (this.plikTestowy) argumenty.push('--plik-testowy', this.plikTestowy);
    const env = { ...process.env, PYTHONIOENCODING: 'utf-8', HF_HUB_DISABLE_TELEMETRY: '1' };
    delete env.ELECTRON_RUN_AS_NODE;
    const p = spawn(sciezkaPythona(this.repo), argumenty, { cwd: this.repo, windowsHide: true, env });
    this.proces = p;
    let reszta = '';
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (kawalek) => {
      const [linie, r] = podzielLinie(reszta + kawalek);
      reszta = r;
      for (const linia of linie) {
        let z;
        try { z = JSON.parse(linia); } catch { this.zapiszDziennik(`[stdout] ${linia}`); continue; }
        this.naZdarzenie(z);
      }
    });
    p.stderr.setEncoding('utf8');
    p.stderr.on('data', (t) => this.zapiszDziennik(t.trimEnd()));
    p.on('error', (e) => this.zapiszDziennik(`[start] ${e.message}`));
    p.on('exit', (kod) => {
      if (this.proces === p) this.proces = null;
      this.zapiszDziennik(`[koniec] kod ${kod}`);
      if (this.koniec) return;
      const teraz = Date.now();
      this.padniecia = [...this.padniecia.filter((t) => teraz - t < 60_000), teraz];
      if (this.padniecia.length > 5) {
        this.naZdarzenie({ ev: 'stan', stan: 'blad', tekst: 'Silnik pada przy starcie — szczegóły w runtime\\silnik.log.' });
        return;
      }
      this.naZdarzenie({ ev: 'stan', stan: 'ladowanie', tekst: 'Uruchamiam silnik ponownie…' });
      setTimeout(() => { if (!this.koniec) this.start(); }, 1500);
    });
    this.poStarcie?.();
  }

  wyslij(polecenie) {
    if (!this.proces?.stdin?.writable) return false;
    this.proces.stdin.write(`${JSON.stringify(polecenie)}\n`);
    return true;
  }

  zatrzymaj() {
    this.koniec = true;
    if (!this.proces) return;
    const p = this.proces;
    this.wyslij({ cmd: 'koniec' });
    p.stdin.end();
    setTimeout(() => { if (p.exitCode === null) p.kill(); }, 1500);
  }

  zapiszDziennik(tekst) {
    if (!tekst) return;
    try {
      fs.mkdirSync(path.dirname(this.dziennik), { recursive: true });
      if (fs.existsSync(this.dziennik) && fs.statSync(this.dziennik).size > 500_000) fs.writeFileSync(this.dziennik, '');
      fs.appendFileSync(this.dziennik, `${new Date().toISOString()} ${tekst}\n`);
    } catch { /* dziennik nie może zatrzymać aplikacji */ }
  }
}
