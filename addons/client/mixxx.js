// addons/client/mixxx.js — decks do Mixxx via OSC/HTTP
(function () {
  window.ResenApp.registerClientAddon("mixxx", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const top = make("div", "addon-row");
    const test = make("button", "btn ghost addon-btn", "Testar decks");
    const toRoom = make("button", "btn addon-btn", "Usar título na sala");
    test.type = "button";
    toRoom.type = "button";
    top.appendChild(test);
    top.appendChild(toRoom);
    root.appendChild(top);

    const status = make("div", "hint", "Aguardando Mixxx em OSC UDP 9000...");
    root.appendChild(status);
    const decks = make("div", "addon-slot");
    root.appendChild(decks);

    function deckCard(deck, number) {
      const card = make("div", "deck-card" + (deck.playing ? " playing" : ""));
      card.appendChild(make("div", "deck-title", `${number === 1 ? "A" : "B"} • ${deck.title || "—"}`));
      const meta = make("div", "deck-meta");
      meta.textContent = `${deck.artist || "sem artista"} • ${deck.bpm || 0} BPM • ${
        deck.playing ? "tocando" : "parado"
      }`;
      card.appendChild(meta);
      return card;
    }

    function render(state) {
      decks.innerHTML = "";
      if (!state) return;
      decks.appendChild(deckCard(state.deck1 || {}, 1));
      decks.appendChild(deckCard(state.deck2 || {}, 2));
      const cross = make("div", "addon-kv");
      cross.appendChild(make("span", null, "Crossfader"));
      cross.appendChild(make("b", null, String(state.crossfader || 0)));
      decks.appendChild(cross);
      status.textContent = state.osc && state.osc.error
        ? `OSC: ${state.osc.error}`
        : `OSC ${state.osc && state.osc.port ? state.osc.port : 9000} • ${state.source || "—"}`;
      if (state.deck1 && state.deck1.bpm) App.bpm = state.deck1.bpm;
    }

    async function refresh() {
      try {
        const response = await fetch("/api/mixxx/state");
        render(await response.json());
      } catch (_) {}
    }

    test.addEventListener("click", async () => {
      try {
        const response = await fetch("/api/mixxx/test", { method: "POST" });
        render(await response.json().then((data) => data.state));
        App.toast("Decks de teste carregados");
      } catch (err) {
        status.textContent = `Teste falhou: ${err.message}`;
      }
    });

    toRoom.addEventListener("click", () => {
      if (!App.socket || !App.room) return App.toast("Entre em uma sala primeiro.");
      App.socket.emit("mixxx:titleToRoom", { room: App.room, deck: 1 });
      App.toast("Título do deck A enviado para a sala");
    });

    window.addEventListener("resen:mixxx", (event) => render(event.detail));
    refresh();
    setInterval(refresh, 4000);
  });
})();
