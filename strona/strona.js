/* LocalVoice BudujemyAI — strona: przełącznik motywu (jak na stronie Dyktafonu) i kopiowanie wiadomości dla asystenta AI. */
"use strict";
(() => {
  const $ = (s) => document.querySelector(s);

  // ---------------------------------------------------------------- motyw
  const przycisk = $("#btn-motyw");
  if (przycisk) {
    przycisk.addEventListener("click", () => {
      const ciemny = document.documentElement.dataset.theme
        ? document.documentElement.dataset.theme === "dark"
        : matchMedia("(prefers-color-scheme: dark)").matches;
      const nowy = ciemny ? "light" : "dark";
      document.documentElement.dataset.theme = nowy;
      try { localStorage.setItem("localvoice.motyw", nowy); } catch (e) { /* tryb prywatny */ }
    });
  }

  // ---------------------------------------------------------------- kopiowanie wiadomości dla AI
  const btn = $("#kopiuj-prompt");
  const pre = $("#prompt-tresc");
  if (btn && pre) {
    btn.addEventListener("click", () => {
      const zaznacz = () => {
        const r = document.createRange(); r.selectNodeContents(pre);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        btn.textContent = "Zaznaczone, Ctrl+C";
      };
      try {
        navigator.clipboard.writeText(pre.textContent).then(() => {
          btn.textContent = "Skopiowane";
          setTimeout(() => { btn.textContent = "Kopiuj"; }, 2000);
        }, zaznacz);
      } catch (e) { zaznacz(); }
    });
  }
})();
