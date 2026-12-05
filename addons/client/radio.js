// addons/client/radio.js — estações de rádio standard e streams
(function () {
  window.ResenApp.registerClientAddon("radio", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const custom = make("div", "addon-row");
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "URL do stream (mp3/aac/ogg) ou radio:URL";
    const add = make("button", "btn addon-btn", "📡 Tocar");
    add.type = "button";
    custom.appendChild(input);
    custom.appendChild(add);
    root.appendChild(custom);

    const status = make("div", "hint", "Carregando estações...");
    root.appendChild(status);
    const list = make("div", "addon-list");
    root.appendChild(list);

    function play(url, name) {
      App.addMedia(url, name);
    }

    add.addEventListener("click", () => {
      const url = input.value.trim();
      if (!url) return;
      play(url, "Rádio Online");
      input.value = "";
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") add.click();
    });

    async function load() {
      list.innerHTML = "";
      try {
        const response = await fetch("/api/radio/stations");
        const data = await response.json();
        status.textContent = `${data.name || "Rádio"} • ${data.stations.length} estação(ões) standard`;
        for (const station of data.stations) {
          const row = make("div", "addon-list-item");
          const info = make("div", "grow");
          info.appendChild(make("strong", null, station.name));
          info.appendChild(make("small", null, station.genre || "stream"));
          row.appendChild(info);
          const button = make("button", "btn addon-btn", "▶");
          button.type = "button";
          button.title = station.url;
          button.addEventListener("click", () => play(station.url, station.name));
          row.appendChild(button);
          list.appendChild(row);
        }
      } catch (err) {
        status.textContent = `Erro ao carregar rádio: ${err.message}`;
      }
    }

    load();
  });
})();
