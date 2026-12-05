// addons-loader.js — descobre addons do servidor e monta no grid
(function () {
  "use strict";

  const App = window.ResenApp;
  if (!App) {
    console.error("ResenApp não carregou antes de addons-loader.js");
    return;
  }

  const grid = document.getElementById("addons-grid");
  const count = document.getElementById("addon-count");
  const loadedScripts = new Set();

  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function renderAddon(addon) {
    const card = make("article", "addon-card");
    card.dataset.addonId = addon.id;

    const head = make("div", "addon-head");
    head.appendChild(make("span", "addon-icon", addon.icon || "🧩"));

    const title = make("div", "addon-title");
    title.appendChild(make("strong", null, addon.name || addon.id));
    title.appendChild(make("small", null, `v${addon.version || "1.0.0"} • ${addon.file || addon.id}`));
    head.appendChild(title);

    const status = make("span", "addon-status" + (addon.status === "error" ? " error" : ""));
    status.title = addon.error || addon.status || "ok";
    head.appendChild(status);
    card.appendChild(head);

    if (addon.description) card.appendChild(make("p", "addon-desc", addon.description));

    if (Array.isArray(addon.features) && addon.features.length) {
      const tags = make("div", "addon-tags");
      for (const feature of addon.features.slice(0, 8)) {
        tags.appendChild(make("span", "addon-tag", feature));
      }
      card.appendChild(tags);
    }

    if (addon.status === "error") {
      const error = make("div", "hint", `Erro no addon: ${addon.error || "desconhecido"}`);
      error.style.color = "var(--danger)";
      card.appendChild(error);
    }

    const slot = make("div", "addon-slot");
    slot.id = `addon-slot-${addon.id}`;
    card.appendChild(slot);
    grid.appendChild(card);

    App.registerAddonRoot(addon.id, slot);

    if (addon.client && !loadedScripts.has(addon.client)) {
      loadedScripts.add(addon.client);
      const script = document.createElement("script");
      script.src = addon.client;
      script.async = false;
      script.onerror = () => {
        slot.appendChild(
          make("div", "hint", `Não foi possível carregar o client: ${addon.client}`)
        );
      };
      document.body.appendChild(script);
    } else if (!addon.client) {
      slot.appendChild(make("div", "hint", "Este addon não tem interface no cliente."));
    }
  }

  async function loadAddons() {
    grid.innerHTML = "";
    const loading = make("div", "empty", "Carregando addons...");
    grid.appendChild(loading);

    try {
      const response = await fetch("/api/addons");
      const data = await response.json();
      grid.innerHTML = "";

      App.addonDefs = Array.isArray(data.addons) ? data.addons : [];
      if (count) count.textContent = String(App.addonDefs.length);

      if (!App.addonDefs.length) {
        grid.appendChild(make("div", "empty", "Nenhum addon encontrado em /addons."));
        return;
      }

      for (const addon of App.addonDefs) renderAddon(addon);

      const summary = data.summary || {};
      if (summary.errors) {
        App.toast(`${summary.errors} addon(s) com erro. Veja o card vermelho.`, 4200);
      }
    } catch (err) {
      grid.innerHTML = "";
      const box = make("div", "empty", `Falha ao carregar addons: ${err.message}`);
      grid.appendChild(box);
    }
  }

  window.addEventListener("resen:ready", loadAddons, { once: true });
  if (document.readyState === "complete") loadAddons();
  else window.addEventListener("load", () => {
    if (!grid.children.length) loadAddons();
  });
})();
