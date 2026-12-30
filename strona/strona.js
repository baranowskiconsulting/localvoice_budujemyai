// Strona localvoice.budujemyai.pl: kopiowanie wiadomości dla asystenta AI i spis treści (wzorzec: localcam.pl).
(function () {
  var btn = document.getElementById('kopiuj-prompt');
  var pre = document.getElementById('prompt-tresc');
  if (btn && pre) btn.addEventListener('click', function () {
    var zaznacz = function () {
      var r = document.createRange(); r.selectNodeContents(pre);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      btn.textContent = 'Zaznaczone, Ctrl+C';
    };
    try {
      navigator.clipboard.writeText(pre.textContent).then(function () {
        btn.textContent = 'Skopiowane';
        setTimeout(function () { btn.textContent = 'Kopiuj'; }, 2000);
      }, zaznacz);
    } catch (e) { zaznacz(); }
  });

  // Konspekt: podświetla dział, w którym jesteś; na węższym ekranie otwiera się przyciskiem
  var nav = document.getElementById('konspekt');
  var przycisk = document.querySelector('.toc-btn');
  var linki = Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]'));
  var cele = linki.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  function zamknij() { nav.classList.remove('open'); przycisk.setAttribute('aria-expanded', 'false'); }
  przycisk.addEventListener('click', function (e) {
    e.stopPropagation();
    var otwarty = nav.classList.toggle('open');
    przycisk.setAttribute('aria-expanded', otwarty ? 'true' : 'false');
  });
  linki.forEach(function (a) { a.addEventListener('click', zamknij); });
  document.addEventListener('click', function (e) { if (nav.classList.contains('open') && !nav.contains(e.target)) zamknij(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { zamknij(); przycisk.focus(); } });

  function biezacy() {
    var prog = Math.min(120, window.innerHeight * 0.3);
    var dol = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    var akt = 0, aktGl = 0;
    cele.forEach(function (el, i) {
      if (el && el.getBoundingClientRect().top <= prog) {
        akt = i;
        if (!linki[i].closest('ol ol')) aktGl = i;
      }
    });
    if (dol) { akt = aktGl = cele.length - 1; }
    linki.forEach(function (a, i) {
      if (i === akt || i === aktGl) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', biezacy, { passive: true });
  window.addEventListener('resize', biezacy);
  biezacy();
})();
