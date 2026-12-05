// addons/client/javascript-connect.js — SDK para outro site
(function () {
  window.ResenApp.registerClientAddon("javascript-connect", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const row = make("div", "addon-row");
    const open = make("a", "btn addon-btn", "🧩 Abrir demo");
    open.href = "/connect.html";
    open.target = "_blank";
    open.rel = "noopener";
    const copy = make("button", "btn ghost addon-btn", "Copiar snippet");
    copy.type = "button";
    const reload = make("button", "btn ghost addon-btn", "↻");
    reload.type = "button";
    row.appendChild(open);
    row.appendChild(copy);
    row.appendChild(reload);
    root.appendChild(row);

    const status = make("div", "hint", "Carregando SDK...");
    root.appendChild(status);
    const code = make("pre", "addon-code");
    root.appendChild(code);

    let snippet = "";

    async function load() {
      try {
        const response = await fetch("/api/connect/snippet");
        snippet = await response.text();
        code.textContent = snippet;
        const info = await fetch("/api/connect/info").then((r) => r.json());
        status.textContent = `SDK: ${info.sdk} • Demo: ${info.demo} • Socket: ${info.socketPath}`;
      } catch (err) {
        status.textContent = `Falha: ${err.message}`;
      }
    }

    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(snippet);
        App.toast("Snippet copiado");
      } catch (_) {
        App.toast("Selecione o código e copie manualmente");
      }
    });

    reload.addEventListener("click", load);
    load();
  });
})();
