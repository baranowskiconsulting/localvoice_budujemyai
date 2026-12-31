"""Skrót „przytrzymaj, żeby mówić”: wciśnięty = słucha, puszczony = przepisuje, Esc w trakcie = anuluj.

Skrót to zbiór kodów klawiszy Windows (VK, z rozróżnieniem lewy/prawy), np. {0xA3} = Prawy Ctrl.
Logika (klasy Skrot i Lapacz) nie zależy od systemu i ma testy; NasluchKlawiatury podpina ją pod
niskopoziomowy hak klawiatury Windows (pynput).
Copyright 2026 Daniel Baranowski, BudujemyAI. Licencja Apache 2.0.
"""

from __future__ import annotations

import ctypes
import threading

VK_ESC = 0x1B
VK_LWIN, VK_RWIN = 0x5B, 0x5C
MODYFIKATORY = {0xA0, 0xA1, 0xA2, 0xA3, 0xA4, 0xA5, VK_LWIN, VK_RWIN}
ZNACZNIK = 0x4C56  # dwExtraInfo zdarzeń wysyłanych przez sam LocalVoice (wklejanie) — hak je pomija
DOMYSLNY = [0xA3]  # Prawy Ctrl

NAZWY = {
    0xA2: "Lewy Ctrl", 0xA3: "Prawy Ctrl", 0xA0: "Lewy Shift", 0xA1: "Prawy Shift",
    0xA4: "Lewy Alt", 0xA5: "Prawy Alt", VK_LWIN: "Win", VK_RWIN: "Prawy Win",
    0x20: "Spacja", 0x0D: "Enter", 0x09: "Tab", 0x08: "Backspace", 0x2D: "Insert", 0x2E: "Delete",
    0x24: "Home", 0x23: "End", 0x21: "Page Up", 0x22: "Page Down", 0x13: "Pause", 0x91: "Scroll Lock",
    0x14: "Caps Lock", 0x2C: "Print Screen", 0x5D: "Menu", 0xC0: "`", 0xBD: "-", 0xBB: "=",
    0xDB: "[", 0xDD: "]", 0xDC: "\\", 0xBA: ";", 0xDE: "'", 0xBC: ",", 0xBE: ".", 0xBF: "/",
    0x25: "Strzałka w lewo", 0x26: "Strzałka w górę", 0x27: "Strzałka w prawo", 0x28: "Strzałka w dół",
}
NAZWY.update({0x70 + i: f"F{i + 1}" for i in range(24)})
NAZWY.update({0x30 + i: str(i) for i in range(10)})
NAZWY.update({0x41 + i: chr(0x41 + i) for i in range(26)})
NAZWY.update({0x60 + i: f"Num {i}" for i in range(10)})
# Klawisze z rodzaju ogólnego (bez strony) zamieniamy na lewe — hak i tak podaje stronę.
OGOLNE = {0x10: 0xA0, 0x11: 0xA2, 0x12: 0xA4}


def nazwa(vks: list[int]) -> str:
    return " + ".join(NAZWY.get(vk, f"Klawisz {vk}") for vk in uporzadkuj(vks))


def uporzadkuj(vks) -> list[int]:
    """Modyfikatory najpierw (Ctrl, Shift, Alt, Win), potem reszta — stały zapis skrótu."""
    kolej = [0xA2, 0xA3, 0xA0, 0xA1, 0xA4, 0xA5, VK_LWIN, VK_RWIN]
    vks = {OGOLNE.get(int(v), int(v)) for v in vks}
    return [v for v in kolej if v in vks] + sorted(v for v in vks if v not in MODYFIKATORY)


def poprawny(vks) -> bool:
    """Skrót musi mieć 1–3 klawisze i nie może być samym Esc (Esc anuluje)."""
    vks = uporzadkuj(vks or [])
    return 1 <= len(vks) <= 3 and VK_ESC not in vks


class Skrot:
    """Stan skrótu. klawisz(vk, wcisniety) -> (akcja, polknij).

    akcja: "start" | "stop" | "anuluj" | "przerwij" | None. „przerwij” = w trakcie wciśnięto inny
    klawisz (np. Prawy Ctrl + C do kopiowania) — nagranie wyrzucamy bez komunikatu.
    polknij: True = zdarzenie nie trafia do aktywnej aplikacji: klawisz skrótu nie będący
    modyfikatorem (np. Spacja w Ctrl+Spacja), ale tylko wciśnięty razem z resztą skrótu — sama
    Spacja ma pisać normalnie; puszczenie i powtórki połykamy tylko po połkniętym wciśnięciu.
    Do tego Esc, gdy anuluje.
    """

    def __init__(self, vks, czy_wcisniety=None):
        self.vks = set(uporzadkuj(vks))
        self.wcisniete: set[int] = set()
        self.polkniete: set[int] = set()  # wciśnięcia połknięte — ich powtórki i puszczenie też
        self.aktywny = False   # trwa nagranie
        self.zuzyty = False    # nagranie przerwane/anulowane: czekamy na puszczenie klawiszy skrótu
        self.czy_wcisniety = czy_wcisniety  # sprawdzenie w systemie (usuwa klawisze „zawieszone”)

    def klawisz(self, vk: int, wcisniety: bool):
        vk = OGOLNE.get(vk, vk)
        if wcisniety:
            if self.czy_wcisniety and vk not in self.wcisniete:
                self.wcisniete = {k for k in self.wcisniete if self.czy_wcisniety(k)}
            powtorka = vk in self.wcisniete
            self.wcisniete.add(vk)
            if powtorka:
                return None, vk in self.polkniete
            polknij = vk in self.vks and vk not in MODYFIKATORY and self.wcisniete == self.vks
            if polknij:
                self.polkniete.add(vk)
            if self.aktywny:
                self.aktywny, self.zuzyty = False, True
                if vk == VK_ESC:
                    return "anuluj", True
                return "przerwij", polknij
            if not self.zuzyty and self.wcisniete == self.vks:
                self.aktywny = True
                return "start", polknij
            return None, polknij

        self.wcisniete.discard(vk)
        polknij = vk in self.polkniete
        self.polkniete.discard(vk)
        if vk in self.vks:
            if self.aktywny:
                self.aktywny, self.zuzyty = False, True
                akcja = "stop"
            else:
                akcja = None
            if not (self.wcisniete & self.vks):
                self.zuzyty = False
            return akcja, polknij
        return None, False


class Lapacz:
    """Ustawianie skrótu: zbiera klawisze wciśnięte naraz; gdy wszystkie puszczone — gotowy skrót.

    klawisz(vk, wcisniety) -> lista VK (skrót złapany), "anuluj" (sam Esc) albo None.
    """

    def __init__(self):
        self.wcisniete: set[int] = set()
        self.zebrane: set[int] = set()

    def klawisz(self, vk: int, wcisniety: bool):
        vk = OGOLNE.get(vk, vk)
        if wcisniety:
            self.wcisniete.add(vk)
            self.zebrane.add(vk)
            return None
        self.wcisniete.discard(vk)
        if self.wcisniete or not self.zebrane:
            return None
        zebrane, self.zebrane = self.zebrane, set()
        if VK_ESC in zebrane:
            return "anuluj"
        return uporzadkuj(zebrane)[:3]


class NasluchKlawiatury:
    """Hak klawiatury Windows. na_akcje(akcja) i na_zlapany(vks | "anuluj") wołane z wątku haka —
    mają tylko wrzucić zadanie do kolejki (Windows odłącza hak, który odpowiada za wolno)."""

    WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP = 0x100, 0x101, 0x104, 0x105

    def __init__(self, vks, na_akcje, na_zlapany):
        self.na_akcje, self.na_zlapany = na_akcje, na_zlapany
        self._blokada = threading.Lock()
        self.skrot = Skrot(vks, czy_wcisniety=_czy_wcisniety)
        self.lapacz: Lapacz | None = None
        self.sluchacz = None

    def ustaw(self, vks) -> None:
        with self._blokada:
            self.skrot = Skrot(vks, czy_wcisniety=_czy_wcisniety)

    def lap(self, wlacz: bool) -> None:
        with self._blokada:
            self.lapacz = Lapacz() if wlacz else None

    def start(self) -> None:
        from pynput import keyboard

        self.sluchacz = keyboard.Listener(win32_event_filter=self._filtr)
        self.sluchacz.daemon = True
        self.sluchacz.start()

    def stop(self) -> None:
        if self.sluchacz:
            self.sluchacz.stop()

    def _filtr(self, msg, data):
        if data.dwExtraInfo == ZNACZNIK:
            return False  # nasze własne Ctrl+V: przepuszczamy do systemu, nie liczymy
        if msg in (self.WM_KEYDOWN, self.WM_SYSKEYDOWN):
            wcisniety = True
        elif msg in (self.WM_KEYUP, self.WM_SYSKEYUP):
            wcisniety = False
        else:
            return False
        vk = int(data.vkCode)
        with self._blokada:
            if self.lapacz is not None:
                wynik = self.lapacz.klawisz(vk, wcisniety)
                if wynik is not None:
                    self.lapacz = None
                    self.na_zlapany(wynik)
                return False
            akcja, polknij = self.skrot.klawisz(vk, wcisniety)
        if akcja:
            if not wcisniety and vk in (VK_LWIN, VK_RWIN):
                _maska_menu_start()
            self.na_akcje(akcja)
        if polknij:
            self.sluchacz.suppress_event()
        return False


def _czy_wcisniety(vk: int) -> bool:
    return bool(ctypes.windll.user32.GetAsyncKeyState(vk) & 0x8000)


def _maska_menu_start() -> None:
    """Puszczenie Win bez innego klawisza otwiera menu Start. Krótkie wciśnięcie nieużywanego
    klawisza (0xE8) tuż przed puszczeniem Win temu zapobiega (ten sam sposób stosuje AutoHotkey)."""
    from wklejanie import wyslij_klawisze

    wyslij_klawisze([(0xE8, True), (0xE8, False)])
