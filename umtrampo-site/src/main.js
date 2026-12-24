import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./style.css";

// Os botões com data-app levam ao sistema; o endereço vem do env-config.js (runtime).
const urlApp = window.__env?.URL_APP || "https://sistema.umtrampo.app/";
document.querySelectorAll("[data-app]").forEach((el) => {
  el.href = urlApp;
});

document.getElementById("ano").textContent = new Date().getFullYear();
