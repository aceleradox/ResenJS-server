// addons/client/spotify.js — Spotify, podcast e jam
(function () {
  window.ResenApp.registerClientAddon("spotify", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const row = make("div", "addon-row");
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Link do Spotify (track, album, playlist, episode, show)";
    const add = make("button", "btn addon-btn", "🟢 Adicionar");
    add.type = "button";
    row.appendChild(input);
    row.appendChild(add);
    root.appendChild(row);

    const status = make(
      "div",
      "hint",
      "Jam: play/pause/seek da sala são aplicados ao embed. Podcasts e shows também entram."
    );
    root.appendChild(status);

    add.addEventListener("click", () => {
      const url = input.value.trim();
      if (!url) return;
      if (App.addMedia(url)) {
        status.textContent = "Enviado para a fila do Spotify.";
        input.value = "";
      }
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") add.click();
    });

    const state = make("div", "addon-kv");
    state.appendChild(make("span", null, "Modo da sala"));
    const value = make("b", null, "playlist");
    state.appendChild(value);
    root.appendChild(state);

    function refresh() {
      const s = App.state;
      value.textContent = s ? s.mode : "—";
    }
    window.addEventListener("resen:ready", refresh);
    setInterval(refresh, 2000);
  });
})();
