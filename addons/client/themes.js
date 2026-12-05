// addons/client/themes.js — seletor de skins
(function () {
  window.ResenApp.registerClientAddon("themes", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const status = make("div", "hint", "Standard é o padrão. Escolha outra skin quando quiser.");
    const grid = make("div", "skin-swatches");
    root.appendChild(status);
    root.appendChild(grid);

    async function load() {
      let themes = App.themes;
      if (!themes || !themes.length) {
        try {
          const response = await fetch("/api/themes");
          const data = await response.json();
          themes = data.themes || [];
        } catch (_) {
          themes = [];
        }
      }

      grid.innerHTML = "";
      for (const theme of themes) {
        const button = make("button", "skin-swatch" + (App.theme === theme.id ? " active" : ""));
        button.type = "button";
        button.title = theme.name;
        const dot = make("span", "skin-dot");
        dot.style.background = (theme.colors && theme.colors[0]) || "var(--accent)";
        dot.style.color = dot.style.background;
        button.appendChild(dot);
        button.appendChild(make("span", null, theme.name));
        button.addEventListener("click", () => {
          App.setTheme(theme.id);
          for (const el of grid.querySelectorAll(".skin-swatch")) el.classList.remove("active");
          button.classList.add("active");
          status.textContent = `Skin aplicada: ${theme.name}`;
        });
        grid.appendChild(button);
      }
    }

    load();
  });
})();
