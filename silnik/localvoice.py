"""LocalVoice — silnik dyktowania: skrót klawiszowy, mikrofon, Whisper, wklejanie, zapis.

Uruchamia go panel (Electron) i rozmawia z nim JSON-em, jedna wiadomość w linii:
  panel -> silnik (stdin):  {"cmd": "ustaw", "ustawienia": {...}} | {"cmd": "odswiez"}
                            {"cmd": "pobierz", "model": "small"} | {"cmd": "lap_skrot", "wlacz": true}
                            {"cmd": "koniec"}
  silnik -> panel (stdout): {"ev": "stan" | "modele" | "mikrofony" | "skrot" | "zlapany" | "poziom"
                                   | "wynik" | "pobieranie" | "blad", ...}
Koniec stdin (panel zamknięty) = koniec silnika.

Do testów bez mikrofonu:  python localvoice.py --plik-testowy nagranie.wav
(po wciśnięciu i puszczeniu skrótu silnik „usłyszy” to nagranie).
Copyright 2026 Daniel Baranowski, BudujemyAI. Licencja Apache 2.0.
"""

from __future__ import annotations

import argparse
import json
import queue
import sys
import threading
import time
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import modele  # noqa: E402
import skrot as skrot_mod  # noqa: E402
import zapis  # noqa: E402

WERSJA = "0.1.0"
MIN_NAGRANIE_S = 0.3
DOMYSLNE = {
    "model": "auto",            # auto | large-v3 | large-v3-turbo | small
    "jezyk": "pl",              # pl | "" (wykryj sam)
    "skrot": skrot_mod.DOMYSLNY,
    "mikrofon": "",             # "" = domyślny mikrofon Windows
    "zapis": False,
    "folder": str(zapis.folder_domyslny()),
    "urzadzenie": "auto",       # auto | cuda | cpu
}


class Silnik:
    def __init__(self, plik_testowy: str | None = None):
        self.ustawienia = dict(DOMYSLNE)
        self.plik_testowy = plik_testowy
        self._wyjscie = threading.Lock()
        self.akcje: queue.Queue = queue.Queue()
        self.do_przepisania: queue.Queue = queue.Queue()
        self.whisper = None
        self.nagrywarka = None
        self.nagrywa_od = 0.0
        self.pobierane: set[str] = set()
        self.wybor = {"model": None, "do_pobrania": True, "uwaga": ""}
        self.klawiatura = skrot_mod.NasluchKlawiatury(self.ustawienia["skrot"], self.akcje.put, self._zlapany)
        self._ladowanie = threading.Lock()

    # ------------------------------------------------------------------ komunikacja

    def wyslij(self, ev: str, **dane) -> None:
        linia = json.dumps({"ev": ev, **dane}, ensure_ascii=False)
        with self._wyjscie:
            sys.stdout.write(linia + "\n")
            sys.stdout.flush()

    def stan(self, stan: str, tekst: str = "", **dane) -> None:
        self.wyslij("stan", stan=stan, tekst=tekst, **dane)

    def blad(self, tekst: str) -> None:
        self.wyslij("blad", tekst=tekst)

    # ------------------------------------------------------------------ start i polecenia

    def uruchom(self) -> None:
        self.wyslij("start", wersja=WERSJA, testowy=bool(self.plik_testowy))
        self.klawiatura.start()
        threading.Thread(target=self._sterownik, daemon=True, name="sterownik").start()
        threading.Thread(target=self._przepisywacz, daemon=True, name="przepisywacz").start()
        for linia in sys.stdin:
            linia = linia.strip()
            if not linia:
                continue
            try:
                polecenie = json.loads(linia)
                if self.polecenie(polecenie) == "koniec":
                    break
            except Exception as e:  # zły JSON albo błąd w poleceniu — silnik działa dalej
                self.blad(f"Polecenie nie wyszło: {e}")
                traceback.print_exc(file=sys.stderr)
        self.klawiatura.stop()

    def polecenie(self, p: dict):
        cmd = p.get("cmd")
        if cmd == "ustaw":
            self.ustaw(p.get("ustawienia") or {})
        elif cmd == "odswiez":
            self.wyslij_modele()
            self.wyslij_mikrofony()
        elif cmd == "pobierz":
            self.pobierz(str(p.get("model")))
        elif cmd == "lap_skrot":
            self.klawiatura.lap(bool(p.get("wlacz")))
        elif cmd == "koniec":
            return "koniec"
        else:
            self.blad(f"Nieznane polecenie: {cmd}")
        return None

    def ustaw(self, nowe: dict) -> None:
        stare = dict(self.ustawienia)
        for klucz, wartosc in nowe.items():
            if klucz in DOMYSLNE:
                self.ustawienia[klucz] = wartosc
        if self.ustawienia["model"] not in modele.USTAWIENIA_MODELU:
            self.ustawienia["model"] = "auto"
        if not skrot_mod.poprawny(self.ustawienia["skrot"]):
            self.ustawienia["skrot"] = skrot_mod.DOMYSLNY
        self.ustawienia["skrot"] = skrot_mod.uporzadkuj(self.ustawienia["skrot"])
        if self.ustawienia["skrot"] != stare["skrot"] or not getattr(self, "_skrot_wyslany", False):
            self.klawiatura.ustaw(self.ustawienia["skrot"])
            self._skrot_wyslany = True
        self.wyslij("skrot", vks=self.ustawienia["skrot"], nazwa=skrot_mod.nazwa(self.ustawienia["skrot"]))
        if self.whisper is None or (self.ustawienia["model"], self.ustawienia["urzadzenie"]) != (
                stare["model"], stare["urzadzenie"]):
            self.wyslij_modele(zaladuj=True)

    # ------------------------------------------------------------------ modele

    def wyslij_modele(self, zaladuj: bool = False) -> None:
        pobrane = modele.pobrane()
        wolne = modele.wolne_miejsce()
        self.wybor = modele.wybierz_model(self.ustawienia["model"], pobrane, wolne)
        lista = [{"nazwa": n, "opis": m["opis"], "rozmiar": m["rozmiar"], "pobrany": n in pobrane,
                  "pobierany": n in self.pobierane} for n, m in modele.MODELE.items()]
        self.wyslij("modele", lista=lista, wolne=wolne, wybor=self.wybor, folder=str(modele.folder_cache()),
                    zaladowany=getattr(self.whisper, "nazwa", None),
                    urzadzenie=getattr(self.whisper, "urzadzenie", None))
        if zaladuj:
            if self.wybor["do_pobrania"]:
                self.stan("brak_modelu", self.wybor["uwaga"])
            else:
                threading.Thread(target=self._zaladuj, daemon=True, name="ladowanie").start()

    def _zaladuj(self) -> None:
        with self._ladowanie:
            nazwa = self.wybor["model"]
            folder = modele.sciezka_modelu(nazwa) if nazwa else None
            if not folder:
                return
            if self.whisper is None:
                from whisper_model import Whisper

                self.whisper = Whisper()
            if self.whisper.nazwa == nazwa and self.ustawienia["urzadzenie"] == "auto":
                self.stan("gotowy", self.wybor["uwaga"], model=nazwa, urzadzenie=self.whisper.urzadzenie)
                return
            self.stan("ladowanie", f"Ładuję model {nazwa}…", model=nazwa)
            try:
                t0 = time.perf_counter()
                urz = self.whisper.zaladuj(nazwa, folder, self.ustawienia["urzadzenie"])
                print(f"model {nazwa} na: {urz} w {time.perf_counter() - t0:.1f} s"
                      + (f" (karta graficzna: {self.whisper.blad_gpu})" if self.whisper.blad_gpu else ""),
                      file=sys.stderr, flush=True)
            except Exception as e:
                self.stan("blad", f"Nie udało się załadować modelu {nazwa}: {e}")
                return
            self.stan("gotowy", self.wybor["uwaga"], model=nazwa, urzadzenie=urz)
            self.wyslij_modele()

    def pobierz(self, nazwa: str) -> None:
        if nazwa not in modele.MODELE or nazwa in self.pobierane:
            return
        rozmiar = modele.MODELE[nazwa]["rozmiar"]
        if modele.wolne_miejsce() < rozmiar + modele.ZAPAS:
            self.blad(f"Za mało miejsca na dysku na model {nazwa} (potrzeba ok. "
                      f"{(rozmiar + modele.ZAPAS) / 1e9:.1f} GB z zapasem).")
            return
        self.pobierane.add(nazwa)
        self.wyslij_modele()

        def praca():
            ostatnio = [0.0]

            def postep(bajty, razem):
                teraz = time.monotonic()
                if teraz - ostatnio[0] > 0.25 or bajty >= razem:
                    ostatnio[0] = teraz
                    self.wyslij("pobieranie", model=nazwa, pobrane=bajty, razem=razem)

            try:
                modele.pobierz(nazwa, postep)
            except Exception as e:
                self.blad(f"Pobieranie modelu {nazwa} nie wyszło: {e}")
            finally:
                self.pobierane.discard(nazwa)
            self.wyslij_modele(zaladuj=not getattr(self.whisper, "nazwa", None)
                               or self.wybor.get("model") == nazwa)

        threading.Thread(target=praca, daemon=True, name=f"pobieranie-{nazwa}").start()

    def wyslij_mikrofony(self) -> None:
        try:
            from nagrywanie import lista_mikrofonow

            self.wyslij("mikrofony", lista=lista_mikrofonow())
        except Exception as e:
            self.blad(f"Nie widzę mikrofonów: {e}")

    def _zlapany(self, wynik) -> None:
        if wynik == "anuluj":
            self.wyslij("zlapany", anulowano=True)
        else:
            self.wyslij("zlapany", vks=wynik, nazwa=skrot_mod.nazwa(wynik), poprawny=skrot_mod.poprawny(wynik))

    # ------------------------------------------------------------------ dyktowanie

    def _sterownik(self) -> None:
        """Reaguje na skrót: start/stop/anuluj nagrania. Szybki — przepisywanie robi inny wątek."""
        while True:
            akcja = self.akcje.get()
            try:
                if akcja == "start":
                    self._start_nagrania()
                elif akcja == "stop":
                    self._stop_nagrania(przepisz=True)
                elif akcja in ("anuluj", "przerwij"):
                    self._stop_nagrania(przepisz=False, powod=akcja)
            except Exception as e:
                self.nagrywarka = None
                self.stan("blad", f"Mikrofon: {e}")
                traceback.print_exc(file=sys.stderr)

    def _start_nagrania(self) -> None:
        if self.wybor.get("do_pobrania"):
            self.stan("brak_modelu", self.wybor.get("uwaga") or "Najpierw pobierz model.", dyktowanie=True)
            return
        from nagrywanie import Nagrywarka, NagrywarkaZPliku

        poziom = lambda v: self.wyslij("poziom", wartosc=round(v, 3))  # noqa: E731
        if self.plik_testowy:
            self.nagrywarka = NagrywarkaZPliku(self.plik_testowy, poziom)
        else:
            self.nagrywarka = Nagrywarka(self.ustawienia["mikrofon"] or None, poziom)
        self.nagrywa_od = time.monotonic()
        self.stan("slucham")
        otwarcie = self.nagrywarka.start()
        print(f"mikrofon otwarty w {otwarcie * 1000:.0f} ms", file=sys.stderr, flush=True)

    def _stop_nagrania(self, przepisz: bool, powod: str = "") -> None:
        if self.nagrywarka is None:
            return
        nagrywarka, self.nagrywarka = self.nagrywarka, None
        probki, czestotliwosc = nagrywarka.stop()
        trwanie = time.monotonic() - self.nagrywa_od
        if not przepisz:
            self.stan("anulowano" if powod == "anuluj" else "gotowy",
                      "Anulowano" if powod == "anuluj" else "")
            return
        if self.plik_testowy:
            trwanie = len(probki) / czestotliwosc
        if trwanie < MIN_NAGRANIE_S:
            self.stan("gotowy", "Za krótko — przytrzymaj skrót, gdy mówisz.")
            return
        self.stan("przepisuje", trwanie=round(trwanie, 1))
        self.do_przepisania.put((probki, czestotliwosc, trwanie))

    def _przepisywacz(self) -> None:
        while True:
            probki, czestotliwosc, trwanie = self.do_przepisania.get()
            try:
                self._przepisz(probki, czestotliwosc, trwanie)
            except Exception as e:
                self.stan("blad", f"Przepisywanie nie wyszło: {e}")
                traceback.print_exc(file=sys.stderr)

    def _przepisz(self, probki, czestotliwosc, trwanie) -> None:
        from nagrywanie import do_16k
        from wklejanie import wklej

        if self.whisper is None or self.whisper.nazwa is None:
            self._zaladuj()
        if self.whisper is None or self.whisper.nazwa is None:
            self.stan("brak_modelu", "Model nie jest gotowy.")
            return
        t0 = time.perf_counter()
        tekst = self.whisper.przepisz(do_16k(probki, czestotliwosc), self.ustawienia["jezyk"] or None)
        czas = time.perf_counter() - t0
        if not tekst:
            self.stan("gotowy", "Nic nie usłyszałem.")
            return
        wklejono = wklej(tekst)
        plik = None
        if self.ustawienia["zapis"]:
            try:
                plik = str(zapis.zapisz(self.ustawienia["folder"] or zapis.folder_domyslny(), tekst))
            except OSError as e:
                self.blad(f"Nie zapisałem transkrypcji: {e}")
        self.wyslij("wynik", tekst=tekst, plik=plik, wklejono=wklejono, trwanie=round(trwanie, 1),
                    czas=round(czas, 2), model=self.whisper.nazwa)
        self.stan("gotowy", "" if wklejono else "Schowek zajęty — tekst jest w panelu, skopiuj go.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--plik-testowy", help="nagranie (WAV/MP3) zamiast mikrofonu — do testów")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", newline="\n")
    sys.stderr.reconfigure(encoding="utf-8")
    sys.stdin.reconfigure(encoding="utf-8")
    Silnik(args.plik_testowy).uruchom()


if __name__ == "__main__":
    main()
