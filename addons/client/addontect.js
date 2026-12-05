// addons/client/addontect.js — lista addons detectados
(function () {
  window.ResenApp.registerClientAddon("addontect", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const row = make("div", "addon-row");
    const refresh = make("button", "btn ghost addon-btn", "↻ Escanear");
    refresh.type = "button";
    row.appendChild(refresh);
    root.appendChild(row);

    const status = make("div", "hint", "Escaneando addons...");
    root.appendChild(status);
    const list = make("div", "addon-list");
    root.appendChild(list);

    async function scan() {
      list.innerHTML = "";
      try {
        const response = await fetch("/api/addons/detect");
        const report = await response.json();
        const s = report.summary || {};
        status.textContent = `${s.loaded || 0} carregado(s), ${s.errors || 0} erro(s), ${
          s.clientFiles || 0
        } client(s), ${s.skins || 0} skin(s)`;
        for (const addon of report.detected || []) {
          const item = make(
            "div",
            "addon-list-item" + (addon.status === "error" ? " error" : "")
          );
          const info = make("div", "grow");
          info.appendChild(make("strong", null, addon.name || addon.file));
          info.appendChild(
            make(
              "small",
              null,
              `${addon.file} • ${addon.loaded ? addon.status : "não carregado"}${
                addon.client ? ` • client ${addon.client}` : ""
              }`
            )
          );
          item.appendChild(info);
          list.appendChild(item);
        }
        for (const error of report.loadErrors || []) {
          const item = make("div", "addon-list-item error");
          const info = make("div", "grow");
          info.appendChild(make("strong", null, error.file || "addon"));
          info.appendChild(make("small", null, error.error || "erro"));
          item.appendChild(info);
          list.appendChild(item);
        }
      } catch (err) {
        status.textContent = `Falha ao escanear: ${err.message}`;
      }
    }

    refresh.addEventListener("click", scan);
    scan();
    setInterval(scan, 30000);
  });
})();
