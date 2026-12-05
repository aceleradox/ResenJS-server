// addons/client/live.js — YouTube Live
(function () {
  window.ResenApp.registerClientAddon("live", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const row = make("div", "addon-row");
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "youtube.com/live/ID ou live:ID";
    const detect = make("button", "btn ghost addon-btn", "Detectar");
    const add = make("button", "btn addon-btn", "🔴 Assistir");
    detect.type = "button";
    add.type = "button";
    row.appendChild(input);
    row.appendChild(detect);
    row.appendChild(add);
    root.appendChild(row);

    const status = make("div", "hint", "Cole o link de uma live do YouTube.");
    root.appendChild(status);

    detect.addEventListener("click", async () => {
      const url = input.value.trim();
      if (!url) return;
      try {
        const response = await fetch(`/api/live/detect?url=${encodeURIComponent(url)}`);
        const data = await response.json();
        status.textContent = data.live
          ? `✓ Live detectada: ${data.videoId}`
          : data.videoId
            ? `Vídeo normal detectado (${data.videoId}); também funciona.`
            : "Não reconheci um vídeo/live do YouTube.";
      } catch (err) {
        status.textContent = `Erro: ${err.message}`;
      }
    });

    add.addEventListener("click", () => {
      const url = input.value.trim();
      if (!url) return;
      if (/^[A-Za-z0-9_-]{11}$/.test(url)) App.addMedia(`live:${url}`, "YouTube Live");
      else App.addMedia(url);
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") add.click();
    });
  });
})();
