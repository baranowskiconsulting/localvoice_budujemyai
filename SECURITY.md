# Polityka bezpieczeństwa — LocalVoice BudujemyAI

*English summary below.*

## Wspierane wersje

Poprawki bezpieczeństwa trafiają do najnowszej wersji z gałęzi `main`. Starszych wersji nie łatam osobno — po poprawce zaktualizuj repozytorium (`git pull`) i uruchom ponownie `narzedzia\instaluj.ps1`.

| Wersja | Wsparcie |
|---|---|
| 0.1.x (gałąź `main`) | tak |
| starsze | nie |

## Jak zgłosić lukę

**Nie zgłaszaj luk publicznie w Issues** — zanim pojawi się poprawka, każdy mógłby ją wykorzystać.

1. **Preferowane:** prywatne zgłoszenie na GitHubie — zakładka **Security** → **Report a vulnerability** w tym repozytorium. Zgłoszenie widzisz tylko Ty i autor.
2. **Albo e-mail:** ai@baranowski.consulting, w temacie „LocalVoice — bezpieczeństwo”.

W zgłoszeniu napisz:
- czego dotyczy luka i jaki może mieć skutek,
- jak ją odtworzyć (kroki, wersja Windows, wersja LocalVoice albo numer commitu),
- czy luka jest już gdzieś opisana publicznie.

Nie dołączaj swoich nagrań ani transkrypcji z prawdziwymi danymi.

## Co dalej

- Potwierdzę otrzymanie zgłoszenia zwykle w ciągu 14 dni.
- Po potwierdzeniu luki przygotuję poprawkę i opiszę ją w historii zmian repozytorium. Jeśli chcesz, podziękuję Ci w opisie poprawki.
- Proszę, nie publikuj szczegółów, dopóki poprawka nie trafi do gałęzi `main`.

## Co szczególnie interesuje

LocalVoice działa lokalnie, nasłuchuje klawiatury i nagrywa mikrofon, więc najważniejsze są zgłoszenia, w których:
- nagranie, tekst albo ustawienia trafiają poza komputer (do sieci, innego programu, logu),
- inny program albo strona internetowa może sterować LocalVoice albo odczytać jego dane,
- hak klawiatury przechwytuje więcej, niż wymaga skrót, albo przekazuje wciśnięcia dalej,
- instalator albo skrypty uruchamiają coś spoza opisanych źródeł.

Pytania o działanie programu i zwykłe błędy zgłaszaj w Issues.

---

## English summary

Security fixes go to the latest version on the `main` branch (0.1.x). Please **do not open public issues** for vulnerabilities. Report them privately via GitHub (**Security → Report a vulnerability**) or by e-mail to ai@baranowski.consulting (subject: "LocalVoice — security"). Include what is affected, steps to reproduce and your Windows and LocalVoice version. I usually acknowledge reports within 14 days. Please don't publish details before a fix lands on `main`.
