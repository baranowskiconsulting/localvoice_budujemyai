"""Zapis transkrypcji: osobny plik .txt na każdą, nazwa z datą i godziną.

Copyright 2026 Daniel Baranowski, BudujemyAI. Licencja Apache 2.0.
"""

from __future__ import annotations

import os
from datetime import datetime
from pathlib import Path


def folder_domyslny() -> Path:
    return Path(os.path.expanduser("~")) / "Documents" / "LocalVoice"


def zapisz(folder: str | Path, tekst: str, kiedy: datetime | None = None) -> Path:
    """Zapisuje tekst do „RRRR-MM-DD GG-MM-SS.txt”. Nigdy nie nadpisuje: przy tej samej sekundzie „ (2)”."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    rdzen = (kiedy or datetime.now()).strftime("%Y-%m-%d %H-%M-%S")
    numer = 1
    while True:
        plik = folder / (f"{rdzen}.txt" if numer == 1 else f"{rdzen} ({numer}).txt")
        try:
            with plik.open("x", encoding="utf-8", newline="\r\n") as f:
                f.write(tekst.rstrip() + "\n")
            return plik
        except FileExistsError:
            numer += 1
