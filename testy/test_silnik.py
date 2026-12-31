"""Testy silnika LocalVoice:  .venv\\Scripts\\python -m unittest discover -s testy -v"""

import json
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

KORZEN = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(KORZEN / "silnik"))

import modele  # noqa: E402
import zapis  # noqa: E402
from skrot import VK_ESC, Lapacz, Skrot, nazwa, poprawny, uporzadkuj  # noqa: E402

RCTRL, LCTRL, LSHIFT, LWIN, SPACJA, C, F9 = 0xA3, 0xA2, 0xA0, 0x5B, 0x20, 0x43, 0x78
GB = 1_000_000_000


class TestSkrot(unittest.TestCase):
    def test_przytrzymaj_i_pusc(self):
        s = Skrot([RCTRL])
        self.assertEqual(s.klawisz(RCTRL, True), ("start", False))
        self.assertEqual(s.klawisz(RCTRL, True), (None, False))  # autopowtarzanie
        self.assertEqual(s.klawisz(RCTRL, False), ("stop", False))
        self.assertEqual(s.klawisz(RCTRL, True), ("start", False))  # da się znowu

    def test_esc_anuluje_i_jest_polykany(self):
        s = Skrot([RCTRL])
        s.klawisz(RCTRL, True)
        self.assertEqual(s.klawisz(VK_ESC, True), ("anuluj", True))
        s.klawisz(VK_ESC, False)
        self.assertEqual(s.klawisz(RCTRL, False), (None, False))  # puszczenie po anulowaniu nic nie robi
        self.assertEqual(s.klawisz(RCTRL, True), ("start", False))

    def test_inny_klawisz_przerywa(self):
        """Prawy Ctrl + C (kopiowanie) nie może skończyć się dyktowaniem."""
        s = Skrot([RCTRL])
        s.klawisz(RCTRL, True)
        self.assertEqual(s.klawisz(C, True), ("przerwij", False))
        self.assertEqual(s.klawisz(C, False), (None, False))
        self.assertEqual(s.klawisz(RCTRL, False), (None, False))

    def test_kombinacja_polyka_zwykly_klawisz(self):
        s = Skrot([LCTRL, SPACJA])
        self.assertEqual(s.klawisz(LCTRL, True), (None, False))
        self.assertEqual(s.klawisz(SPACJA, True), ("start", True))
        self.assertEqual(s.klawisz(SPACJA, True), (None, True))  # powtórka też połknięta
        self.assertEqual(s.klawisz(SPACJA, False), ("stop", True))
        self.assertEqual(s.klawisz(SPACJA, True), (None, True))  # Ctrl dalej trzymany: bez nowego startu
        s.klawisz(SPACJA, False)
        s.klawisz(LCTRL, False)
        s.klawisz(LCTRL, True)
        self.assertEqual(s.klawisz(SPACJA, True), ("start", True))

    def test_sama_spacja_pisze_normalnie(self):
        """Skrót Lewy Ctrl + Spacja nie może zabierać Spacji przy zwykłym pisaniu."""
        s = Skrot([LCTRL, SPACJA])
        self.assertEqual(s.klawisz(SPACJA, True), (None, False))
        self.assertEqual(s.klawisz(SPACJA, True), (None, False))  # autopowtarzanie
        self.assertEqual(s.klawisz(SPACJA, False), (None, False))
        s.klawisz(LSHIFT, True)  # Shift + Spacja też przechodzi
        self.assertEqual(s.klawisz(SPACJA, True), (None, False))
        self.assertEqual(s.klawisz(SPACJA, False), (None, False))
        s.klawisz(LSHIFT, False)
        s.klawisz(LCTRL, True)  # dopiero z Ctrl: start i połknięcie
        self.assertEqual(s.klawisz(SPACJA, True), ("start", True))
        self.assertEqual(s.klawisz(SPACJA, False), ("stop", True))

    def test_nie_startuje_z_dodatkowym_klawiszem(self):
        s = Skrot([RCTRL])
        s.klawisz(LSHIFT, True)
        self.assertEqual(s.klawisz(RCTRL, True), (None, False))

    def test_zawieszony_klawisz_jest_czyszczony(self):
        """Hak przegapił puszczenie (np. blokada ekranu): sprawdzenie w systemie usuwa ten klawisz."""
        wcisniete = {LSHIFT: False, RCTRL: True}
        s = Skrot([RCTRL], czy_wcisniety=lambda vk: wcisniete.get(vk, False))
        s.wcisniete.add(LSHIFT)
        self.assertEqual(s.klawisz(RCTRL, True), ("start", False))

    def test_ogolny_ctrl_jako_lewy(self):
        self.assertEqual(uporzadkuj([0x11, SPACJA]), [LCTRL, SPACJA])

    def test_nazwy_i_poprawnosc(self):
        self.assertEqual(nazwa([SPACJA, LCTRL]), "Lewy Ctrl + Spacja")
        self.assertEqual(nazwa([RCTRL]), "Prawy Ctrl")
        self.assertEqual(nazwa([F9]), "F9")
        self.assertTrue(poprawny([LWIN, LCTRL]))
        self.assertFalse(poprawny([VK_ESC]))
        self.assertFalse(poprawny([]))
        self.assertFalse(poprawny([LCTRL, LSHIFT, LWIN, C]))


class TestLapacz(unittest.TestCase):
    def test_lapie_kombinacje_po_puszczeniu_wszystkich(self):
        l = Lapacz()
        self.assertIsNone(l.klawisz(LCTRL, True))
        self.assertIsNone(l.klawisz(LWIN, True))
        self.assertIsNone(l.klawisz(LWIN, False))
        self.assertEqual(l.klawisz(LCTRL, False), [LCTRL, LWIN])

    def test_esc_anuluje(self):
        l = Lapacz()
        l.klawisz(VK_ESC, True)
        self.assertEqual(l.klawisz(VK_ESC, False), "anuluj")


class TestWyborModelu(unittest.TestCase):
    def test_auto_bierze_turbo(self):
        w = modele.wybierz_model("auto", {"large-v3", "large-v3-turbo", "small"}, 100 * GB)
        self.assertEqual((w["model"], w["do_pobrania"]), ("large-v3-turbo", False))

    def test_auto_bez_modeli_i_z_miejscem_pobiera_turbo(self):
        w = modele.wybierz_model("auto", set(), 100 * GB)
        self.assertEqual((w["model"], w["do_pobrania"]), ("large-v3-turbo", True))

    def test_auto_bez_miejsca_bierze_small(self):
        w = modele.wybierz_model("auto", set(), 2 * GB)
        self.assertEqual((w["model"], w["do_pobrania"]), ("small", True))
        self.assertIn("Mało miejsca", w["uwaga"])

    def test_auto_z_samym_small(self):
        w = modele.wybierz_model("auto", {"small"}, 2 * GB)
        self.assertEqual((w["model"], w["do_pobrania"], w["uwaga"]), ("small", False, ""))
        w = modele.wybierz_model("auto", {"small"}, 100 * GB)
        self.assertIn("large-v3-turbo", w["uwaga"])

    def test_wybrany_wprost(self):
        self.assertEqual(modele.wybierz_model("large-v3", {"large-v3"}, 0)["model"], "large-v3")
        w = modele.wybierz_model("large-v3", set(), 1 * GB)
        self.assertTrue(w["do_pobrania"])
        self.assertIn("brakuje miejsca", w["uwaga"])


class TestZapis(unittest.TestCase):
    def test_nazwa_z_data_i_bez_nadpisywania(self):
        with tempfile.TemporaryDirectory() as folder:
            kiedy = datetime(2026, 12, 30, 14, 5, 33)
            p1 = zapis.zapisz(Path(folder) / "nowy", "Pierwsza notatka", kiedy)
            p2 = zapis.zapisz(Path(folder) / "nowy", "Druga", kiedy)
            self.assertEqual(p1.name, "2026-12-30 14-05-33.txt")
            self.assertEqual(p2.name, "2026-12-30 14-05-33 (2).txt")
            self.assertEqual(p1.read_text(encoding="utf-8"), "Pierwsza notatka\n")


class TestProtokol(unittest.TestCase):
    def test_odswiez_i_koniec(self):
        wejscie = "\n".join(json.dumps(p) for p in (
            {"cmd": "ustaw", "ustawienia": {"skrot": [0xA3], "model": "nieznany"}},
            {"cmd": "odswiez"}, {"cmd": "cos"}, "zly json", {"cmd": "koniec"})) + "\n"
        wynik = subprocess.run([sys.executable, "-X", "utf8", str(KORZEN / "silnik" / "localvoice.py")],
                               input=wejscie, capture_output=True, text=True, encoding="utf-8", timeout=120)
        zdarzenia = [json.loads(l) for l in wynik.stdout.splitlines() if l.strip()]
        rodzaje = [z["ev"] for z in zdarzenia]
        self.assertEqual(rodzaje[0], "start")
        for rodzaj in ("skrot", "modele", "mikrofony", "blad"):
            self.assertIn(rodzaj, rodzaje)
        skrot = next(z for z in zdarzenia if z["ev"] == "skrot")
        self.assertEqual(skrot["nazwa"], "Prawy Ctrl")
        modele_ev = next(z for z in zdarzenia if z["ev"] == "modele")
        self.assertEqual([m["nazwa"] for m in modele_ev["lista"]], ["large-v3", "large-v3-turbo", "small"])
        self.assertEqual(wynik.returncode, 0)


if __name__ == "__main__":
    unittest.main()
