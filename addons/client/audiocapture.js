// addons/client/audiocapture.js — captura de áudio do PC via WebRTC
(function () {
  window.ResenApp.registerClientAddon("audiocapture", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const row = make("div", "addon-row");
    const start = make("button", "btn addon-btn", "🎙️ Capturar áudio do PC");
    const stop = make("button", "btn ghost addon-btn", "⏹ Parar");
    const listen = make("button", "btn ghost addon-btn", "🔊 Ouvir transmissão");
    start.type = "button";
    stop.type = "button";
    listen.type = "button";
    row.appendChild(start);
    row.appendChild(stop);
    row.appendChild(listen);
    root.appendChild(row);

    const status = make(
      "div",
      "hint",
      "Chrome/Edge: escolha a tela e marque “Compartilhar áudio do computador”."
    );
    root.appendChild(status);

    start.addEventListener("click", async () => {
      status.textContent = "Abrindo seletor de tela/áudio...";
      const result = await App.startCapture();
      if (result && result.ok) {
        status.textContent = "🔴 Transmitindo o áudio do PC para a sala.";
      } else {
        status.textContent = `Não transmitiu: ${(result && result.error) || "cancelado"}`;
      }
    });

    stop.addEventListener("click", () => {
      App.stopCapture(true);
      status.textContent = "Transmissão parada.";
    });

    listen.addEventListener("click", () => {
      App.requestCaptureStream();
      status.textContent = "Pedindo o áudio ao broadcaster...";
    });

    function refresh() {
      const state = App.state;
      if (!state) return;
      if (state.mode === "capture" && state.broadcaster) {
        status.textContent =
          state.broadcaster.socketId === (App.socket && App.socket.id)
            ? "🔴 Você está transmitindo o áudio do PC."
            : `🔴 ${state.broadcaster.name} está transmitindo. Clique em Ouvir.`;
      }
    }

    setInterval(refresh, 1500);
  });
})();
