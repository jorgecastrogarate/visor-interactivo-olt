/* Pestañas Trimestrales / Anuales */
(() => {
  "use strict";
  const tabs = [...document.querySelectorAll("#ene .tabs [role=tab]")];
  const hashDe = (id) => id === "anual" ? "a-" + document.getElementById("ea-ind").value : document.getElementById("ene-ind").value;
  function activar(id, { hash = true, foco = false } = {}) {
    for (const t of tabs) {
      const on = t.dataset.tab === id;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      if (on && foco) t.focus();
    }
    if (hash) OLT.hash.set(hashDe(id));
  }
  for (const t of tabs) t.addEventListener("click", () => activar(t.dataset.tab));
  document.querySelector("#ene .tabs").addEventListener("keydown", (ev) => {
    const i = tabs.findIndex((t) => t.getAttribute("aria-selected") === "true");
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (paso) { ev.preventDefault(); activar(tabs[(i + paso + tabs.length) % tabs.length].dataset.tab, { foco: true }); }
  });
  const desdeHash = (h = OLT.hash.get()) => {
    if (h.startsWith("a-")) activar("anual", { hash: false });
    else if (h) activar("trim", { hash: false });
  };
  OLT.hash.onChange(desdeHash);
  desdeHash();
})();
