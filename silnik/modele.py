"""Modele Whisper: które są pobrane, który wybrać w trybie „Auto”, pobieranie z postępem.

Modele leżą w zwykłej pamięci podręcznej Hugging Face (~/.cache/huggingface/hub, albo HF_HUB_CACHE),
więc raz pobrany model widzą też inne programy na faster-whisper (np. Klipero) i odwrotnie.
Copyright 2026 Daniel Baranowski, BudujemyAI. Licencja Apache 2.0.
"""

from __future__ import annotations

import os
import shutil
from pathlib import Path

# Kolejność = kolejność w panelu. Rozmiar przybliżony (pliki model.bin + tokenizer), do oceny miejsca na dysku.
MODELE: dict[str, dict] = {
    "large-v3": {
        "repo": "Systran/faster-whisper-large-v3",
        "rozmiar": 3_090_000_000,
        "opis": "najdokładniejszy, 3 GB",
    },
    "large-v3-turbo": {
        "repo": "mobiuslabsgmbh/faster-whisper-large-v3-turbo",
        "rozmiar": 1_620_000_000,
        "opis": "szybszy, 1,6 GB (tryb Auto)",
    },
    "small": {
        "repo": "Systran/faster-whisper-small",
        "rozmiar": 490_000_000,
        "opis": "zapasowy, 0,5 GB — gdy brak miejsca",
    },
}
USTAWIENIA_MODELU = ("auto", *MODELE)  # to, co można wybrać w panelu
PLIKI = ["config.json", "preprocessor_config.json", "model.bin", "tokenizer.json", "vocabulary.*"]
ZAPAS = 1_000_000_000  # tyle miejsca ma zostać na dysku po pobraniu
KOLEJNOSC_AUTO = ("large-v3-turbo", "large-v3", "small")  # spośród pobranych, gdy wybrano „Auto”


def folder_cache() -> Path:
    """Folder pamięci podręcznej Hugging Face (ten sam, którego użyje huggingface_hub)."""
    from huggingface_hub import constants

    return Path(constants.HF_HUB_CACHE)


def wolne_miejsce(folder: Path | None = None) -> int:
    """Wolne bajty na dysku z pamięcią podręczną (folder nie musi jeszcze istnieć)."""
    sciezka = Path(folder or folder_cache())
    while not sciezka.exists() and sciezka.parent != sciezka:
        sciezka = sciezka.parent
    return shutil.disk_usage(sciezka).free


def sciezka_modelu(nazwa: str) -> str | None:
    """Folder pobranego modelu albo None (bez sieci)."""
    from huggingface_hub import snapshot_download

    try:
        folder = snapshot_download(MODELE[nazwa]["repo"], allow_patterns=PLIKI, local_files_only=True)
    except Exception:
        return None
    return folder if (Path(folder) / "model.bin").is_file() else None


def pobrane() -> set[str]:
    return {nazwa for nazwa in MODELE if sciezka_modelu(nazwa)}


def wybierz_model(ustawienie: str, pobrane_modele: set[str], wolne: int) -> dict:
    """Który model załadować.

    Zwraca {"model", "do_pobrania" (bool), "uwaga" (tekst dla panelu albo "")}.
    „Auto” = large-v3-turbo; spośród pobranych kolejno turbo, large-v3, small. Gdy nic nie ma:
    turbo do pobrania, a gdy nie zmieści się na dysku (z zapasem) — small.
    """
    if ustawienie in MODELE:
        if ustawienie in pobrane_modele:
            return {"model": ustawienie, "do_pobrania": False, "uwaga": ""}
        uwaga = f"Model {ustawienie} nie jest pobrany — kliknij „Pobierz”."
        if wolne < MODELE[ustawienie]["rozmiar"] + ZAPAS:
            uwaga = f"Model {ustawienie} nie jest pobrany, a na dysku brakuje miejsca. Wybierz small."
        return {"model": ustawienie, "do_pobrania": True, "uwaga": uwaga}

    for nazwa in KOLEJNOSC_AUTO:
        if nazwa in pobrane_modele:
            uwaga = ""
            if nazwa == "small" and wolne >= MODELE["large-v3-turbo"]["rozmiar"] + ZAPAS:
                uwaga = "Auto używa small. Pobierz large-v3-turbo, żeby tekst był dokładniejszy."
            return {"model": nazwa, "do_pobrania": False, "uwaga": uwaga}
    if wolne >= MODELE["large-v3-turbo"]["rozmiar"] + ZAPAS:
        return {"model": "large-v3-turbo", "do_pobrania": True,
                "uwaga": "Pobierz model large-v3-turbo (1,6 GB), żeby zacząć."}
    return {"model": "small", "do_pobrania": True,
            "uwaga": "Mało miejsca na dysku — Auto użyje modelu small (0,5 GB). Pobierz go, żeby zacząć."}


def pobierz(nazwa: str, postep=None) -> str:
    """Pobiera model do pamięci podręcznej. postep(pobrane_bajty, razem_bajty) wołane w trakcie."""
    from huggingface_hub import HfApi, snapshot_download
    from tqdm.auto import tqdm

    repo = MODELE[nazwa]["repo"]
    razem = MODELE[nazwa]["rozmiar"]
    try:
        info = HfApi().model_info(repo, files_metadata=True)
        wybrane = [s.size or 0 for s in info.siblings if _pasuje(s.rfilename)]
        razem = sum(wybrane) or razem
    except Exception:
        pass  # bez dokładnego rozmiaru postęp liczy się od przybliżonego

    nic = open(os.devnull, "w", encoding="utf-8")  # paski nie piszą na stdout/stderr silnika

    class Postep(tqdm):
        """huggingface_hub zgłasza bajty przez pasek „Downloading bytes”; resztę pasków pomijamy."""

        def __init__(self, *a, **k):
            k["disable"] = False
            k["file"] = nic
            super().__init__(*a, **k)
            self._bajty = str(k.get("desc") or "").startswith("Downloading bytes")

        def update(self, n=1):
            wynik = super().update(n)
            if self._bajty and postep:
                postep(min(int(self.n), razem), razem)
            return wynik

    try:
        folder = snapshot_download(repo, allow_patterns=PLIKI, tqdm_class=Postep)
    finally:
        nic.close()
    if postep:
        postep(razem, razem)
    return folder


def _pasuje(plik: str) -> bool:
    return plik in PLIKI or plik.startswith("vocabulary.")
