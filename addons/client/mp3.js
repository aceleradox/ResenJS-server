// addons/client/mp3.js — upload e biblioteca de MP3
(function () {
  const id = "mp3";
  window.ResenApp.registerClientAddon(id, (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const row = make("div", "addon-row");
    const file = document.createElement("input");
    file.type = "file";
    file.accept = "audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac";
    const upload = make("button", "btn addon-btn", "⬆ Enviar");
    upload.type = "button";
    row.appendChild(file);
    row.appendChild(upload);
    root.appendChild(row);

    const status = make("div", "hint", "MP3/WAV/OGG/M4A/AAC/FLAC até 120 MB");
    root.appendChild(status);

    const list = make("div", "addon-list");
    root.appendChild(list);
    const refresh = make("button", "btn ghost addon-btn", "↻ Atualizar biblioteca");
    refresh.type = "button";
    root.appendChild(refresh);

    upload.addEventListener("click", async () => {
      const selected = file.files && file.files[0];
      if (!selected) {
        status.textContent = "Escolha um arquivo primeiro.";
        return;
      }

      upload.disabled = true;
      status.textContent = `Enviando ${selected.name} (${Math.round(selected.size / 1024)} KB)...`;

      try {
        const response = await fetch(
          `/api/media/upload?name=${encodeURIComponent(selected.name)}`,
          {
            method: "POST",
            headers: { "content-type": selected.type || "application/octet-stream" },
            body: selected
          }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);

        status.textContent = `✓ ${data.title || selected.name} enviado.`;
        App.addMedia(data.url, data.title);
        file.value = "";
        await loadLibrary();
      } catch (err) {
        status.textContent = `✗ ${err.message}`;
      } finally {
        upload.disabled = false;
      }
    });

    async function loadLibrary() {
      list.innerHTML = "";
      try {
        const response = await fetch("/api/media/list");
        const files = await response.json();
        if (!Array.isArray(files) || !files.length) {
          list.appendChild(make("div", "empty", "Biblioteca vazia."));
          return;
        }

        for (const item of files) {
          const rowEl = make("div", "addon-list-item");
          const info = make("div", "grow");
          info.appendChild(make("strong", null, item.title || item.file));
          info.appendChild(make("small", null, `${Math.round(item.size / 1024)} KB`));
          rowEl.appendChild(info);

          const add = make("button", "btn addon-btn", "▶ Fila");
          add.type = "button";
          add.addEventListener("click", () => App.addMedia(item.url, item.title));
          rowEl.appendChild(add);
          list.appendChild(rowEl);
        }
      } catch (err) {
        list.appendChild(make("div", "empty", `Erro ao listar: ${err.message}`));
      }
    }

    refresh.addEventListener("click", loadLibrary);
    loadLibrary();
  });
})();
