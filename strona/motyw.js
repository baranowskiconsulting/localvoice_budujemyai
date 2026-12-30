// Motyw strony przed pierwszym rysowaniem: zapisany wybór albo ustawienie systemu (jak na stronie Dyktafonu).
try {
  var m = localStorage.getItem("localvoice.motyw");
  if (m === "light" || m === "dark") document.documentElement.dataset.theme = m;
} catch (e) {}
