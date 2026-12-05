// addons/client/vibecode.js — diagnóstico e correção de addons
(function () {
  window.ResenApp.registerClientAddon("vibecode", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const row = make("div", "addon-row");
    const scan = make("button", "btn addon-btn", "🧙 Escanear e corrigir");
    scan.type = "button";
    row.appendChild(scan);
    root.appendChild(row);

    const status = make("div", "hint", "Pronto para escanear os addons.");
    root.appendChild(status);
    const list = make("div", "addon-list");
    root.appendChild(list);

    async function run() {
      scan.disabled = true;
      status.textContent = "Escaneando addons...";
      list.innerHTML = "";
      try {
        const response = await fetch("/api/addons/vibecode", { method: "POST" });
        const report = await response.json();
        const s = report.summary || {};
        status.textContent = `OK: ${s.ok || 0} • corrigidos: ${s.fixed || 0} • avisos: ${
          s.warnings || 0
        } • erros: ${s.errors || 0}`;

        for (const addon of report.addons || []) {
          if (!addon.issues.length && !addon.fixes.length) continue;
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
              [...(addon.fixes || []), ...(addon.issues || [])].join(" • ") || "ok"
            )
          );
          item.appendChild(info);
          list.appendChild(item);
        }

        if (!list.children.length) {
          list.appendChild(make("div", "empty", "Nenhum problema encontrado."));
        }
      } catch (err) {
        status.textContent = `Falha: ${err.message}`;
      } finally {
        scan.disabled = false;
      }
    }

    scan.addEventListener("click", run);
    run();
  });
})();
