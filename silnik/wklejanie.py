"""Wklejanie tekstu tam, gdzie stoi kursor: schowek + Ctrl+V, potem przywrócenie poprzedniego schowka.

Copyright 2026 Daniel Baranowski, BudujemyAI. Licencja Apache 2.0.
"""

from __future__ import annotations

import ctypes
import time
from ctypes import wintypes

from skrot import MODYFIKATORY, ZNACZNIK

CF_UNICODETEXT = 13
GMEM_MOVEABLE = 0x0002
INPUT_KEYBOARD = 1
KEYEVENTF_KEYUP = 0x0002
VK_CONTROL, VK_V = 0x11, 0x56

user32 = ctypes.WinDLL("user32", use_last_error=True)
kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
user32.OpenClipboard.argtypes = [wintypes.HWND]
user32.GetClipboardData.restype = wintypes.HANDLE
user32.GetClipboardData.argtypes = [wintypes.UINT]
user32.SetClipboardData.restype = wintypes.HANDLE
user32.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]
user32.IsClipboardFormatAvailable.argtypes = [wintypes.UINT]
user32.GetAsyncKeyState.argtypes = [ctypes.c_int]
user32.GetAsyncKeyState.restype = ctypes.c_short
kernel32.GlobalAlloc.restype = wintypes.HGLOBAL
kernel32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
kernel32.GlobalLock.restype = wintypes.LPVOID
kernel32.GlobalLock.argtypes = [wintypes.HGLOBAL]
kernel32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
kernel32.GlobalFree.argtypes = [wintypes.HGLOBAL]


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD),
                ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.c_size_t)]


class _MOUSEINPUT(ctypes.Structure):  # tylko po to, by unia miała rozmiar jak w Windows
    _fields_ = [("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD),
                ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.c_size_t)]


class INPUT(ctypes.Structure):
    class _U(ctypes.Union):
        _fields_ = [("ki", KEYBDINPUT), ("mi", _MOUSEINPUT)]

    _anonymous_ = ("u",)
    _fields_ = [("type", wintypes.DWORD), ("u", _U)]


def wyslij_klawisze(zdarzenia: list[tuple[int, bool]], znacznik: int = ZNACZNIK) -> None:
    """Wysyła wciśnięcia/puszczenia klawiszy (vk, wcisniety). Znacznik pozwala hakowi je pominąć."""
    tablica = (INPUT * len(zdarzenia))()
    for i, (vk, wcisniety) in enumerate(zdarzenia):
        tablica[i].type = INPUT_KEYBOARD
        tablica[i].ki = KEYBDINPUT(vk, 0, 0 if wcisniety else KEYEVENTF_KEYUP, 0, znacznik)
    user32.SendInput(len(zdarzenia), tablica, ctypes.sizeof(INPUT))


def _otworz_schowek() -> bool:
    for _ in range(20):  # inny program może go chwilę trzymać
        if user32.OpenClipboard(None):
            return True
        time.sleep(0.025)
    return False


def czytaj_schowek() -> str | None:
    """Tekst ze schowka albo None (pusty, nie-tekst albo zajęty)."""
    if not user32.IsClipboardFormatAvailable(CF_UNICODETEXT) or not _otworz_schowek():
        return None
    try:
        uchwyt = user32.GetClipboardData(CF_UNICODETEXT)
        if not uchwyt:
            return None
        wskaznik = kernel32.GlobalLock(uchwyt)
        try:
            return ctypes.wstring_at(wskaznik) if wskaznik else None
        finally:
            kernel32.GlobalUnlock(uchwyt)
    finally:
        user32.CloseClipboard()


def ustaw_schowek(tekst: str) -> bool:
    dane = ctypes.create_unicode_buffer(tekst)
    rozmiar = ctypes.sizeof(dane)
    if not _otworz_schowek():
        return False
    try:
        user32.EmptyClipboard()
        uchwyt = kernel32.GlobalAlloc(GMEM_MOVEABLE, rozmiar)
        if not uchwyt:
            return False
        wskaznik = kernel32.GlobalLock(uchwyt)
        ctypes.memmove(wskaznik, dane, rozmiar)
        kernel32.GlobalUnlock(uchwyt)
        if not user32.SetClipboardData(CF_UNICODETEXT, uchwyt):
            kernel32.GlobalFree(uchwyt)
            return False
        return True  # od teraz pamięć należy do schowka
    finally:
        user32.CloseClipboard()


def poczekaj_na_puszczenie(limit_s: float = 1.5) -> None:
    """Ctrl+V z wciśniętym jeszcze Shift/Alt/Win dałby inny skrót — czekamy, aż palce zejdą z klawiszy."""
    koniec = time.monotonic() + limit_s
    while time.monotonic() < koniec:
        if not any(user32.GetAsyncKeyState(vk) & 0x8000 for vk in MODYFIKATORY):
            return
        time.sleep(0.02)


def wklej(tekst: str, przywroc_schowek: bool = True) -> bool:
    """Wkleja tekst do aktywnego okna. Zwraca False, gdy schowek był zajęty."""
    poprzedni = czytaj_schowek() if przywroc_schowek else None
    if not ustaw_schowek(tekst):
        return False
    poczekaj_na_puszczenie()
    wyslij_klawisze([(VK_CONTROL, True), (VK_V, True), (VK_V, False), (VK_CONTROL, False)])
    if poprzedni is not None:
        time.sleep(0.4)  # aplikacja musi zdążyć odczytać schowek, zanim go oddamy
        if czytaj_schowek() == tekst:  # nikt w międzyczasie nie skopiował czegoś nowego
            ustaw_schowek(poprzedni)
    return True
