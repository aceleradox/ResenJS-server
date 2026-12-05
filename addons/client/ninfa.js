// addons/client/ninfa.js — HEX + tradutor de console
(function () {
  window.ResenApp.registerClientAddon("ninfa", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    // ---------- tradutor de console ----------
    const logArea = document.createElement("textarea");
    logArea.rows = 4;
    logArea.placeholder = "Cole aqui o erro do console (stack, mensagem, log do Node...)";
    root.appendChild(logArea);

    const row = make("div", "addon-row");
    const translate = make("button", "btn addon-btn", "🪄 Traduzir log");
    const clear = make("button", "btn ghost addon-btn", "Limpar");
    translate.type = "button";
    clear.type = "button";
    row.appendChild(translate);
    row.appendChild(clear);
    root.appendChild(row);

    const status = make("div", "hint", "O Ninfa explica a causa provável e a correção.");
    root.appendChild(status);
    const results = make("div", "addon-list");
    root.appendChild(results);

    async function analyze(text) {
      results.innerHTML = "";
      if (!text || !text.trim()) {
        status.textContent = "Cole um log primeiro.";
        return;
      }
      status.textContent = "Traduzindo...";
      try {
        const response = await fetch("/api/ninfa/log", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text, room: App.room, source: "ninfa-client" })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);

        status.textContent = `Erros: ${data.summary.errors} • Avisos: ${data.summary.warnings} • ${data.summary.unique} tipo(s)`;
        if (!data.diagnostics || !data.diagnostics.length) {
          results.appendChild(make("div", "empty", "Nenhum erro reconhecido no texto."));
          return;
        }
        for (const item of data.diagnostics) {
          const card = make("div", "addon-list-item" + (item.severity === "error" ? " error" : ""));
          const info = make("div", "grow");
          info.appendChild(make("strong", null, `[${item.severity}] ${item.kind}`));
          info.appendChild(make("small", null, item.message));
          info.appendChild(make("small", null, `→ ${item.fix}`));
          if (item.file) info.appendChild(make("small", null, `${item.file}:${item.line || "?"}`));
          card.appendChild(info);
          results.appendChild(card);
        }
      } catch (err) {
        status.textContent = `Falha: ${err.message}`;
      }
    }

    translate.addEventListener("click", () => analyze(logArea.value));
    clear.addEventListener("click", () => {
      logArea.value = "";
      results.innerHTML = "";
      status.textContent = "Limpo.";
    });

    // ---------- HEX ----------
    const hexLabel = make("div", "hint", "Request/valor → HEX");
    root.appendChild(hexLabel);
    const hexRow = make("div", "addon-row");
    const hexInput = document.createElement("input");
    hexInput.type = "text";
    hexInput.placeholder = "texto ou request para converter";
    const encode = make("button", "btn addon-btn", "→ HEX");
    const decode = make("button", "btn ghost addon-btn", "← Texto");
    encode.type = "button";
    decode.type = "button";
    hexRow.appendChild(hexInput);
    hexRow.appendChild(encode);
    hexRow.appendChild(decode);
    root.appendChild(hexRow);

    const hexOut = make("pre", "addon-code");
    root.appendChild(hexOut);

    encode.addEventListener("click", async () => {
      const value = hexInput.value;
      try {
        const response = await fetch("/api/ninfa/hex", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ value })
        });
        const data = await response.json();
        hexOut.textContent = `${data.hex}\n\n${data.dump}`;
      } catch (err) {
        hexOut.textContent = `Erro: ${err.message}`;
      }
    });

    decode.addEventListener("click", async () => {
      try {
        const response = await fetch("/api/ninfa/decode", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ hex: hexInput.value })
        });
        const data = await response.json();
        hexOut.textContent = data.text != null ? data.text : JSON.stringify(data, null, 2);
      } catch (err) {
        hexOut.textContent = `Erro: ${err.message}`;
      }
    });

    // ---------- captura de console ----------
    if (!window.__resenNinfaConsole) {
      window.__resenNinfaConsole = true;
      const originalError = console.error.bind(console);
      const originalWarn = console.warn.bind(console);
      let queue = [];
      let timer = null;

      const flush = () => {
        timer = null;
        if (!queue.length || !App.socket || !App.socket.connected) {
          queue = [];
          return;
        }
        App.socket.emit("ninfa:clientLog", {
          logs: queue.slice(-20),
          source: "console",
          room: App.room
        });
        queue = [];
      };

      const push = (level, args) => {
        queue.push({
          level,
          args: Array.from(args).map((arg) => {
            if (arg instanceof Error) return `${arg.name}: ${arg.message}\n${arg.stack || ""}`;
            if (typeof arg === "object") {
              try {
                return JSON.stringify(arg);
              } catch (_) {
                return String(arg);
              }
            }
            return String(arg);
          }),
          time: new Date().toISOString()
        });
        if (!timer) timer = setTimeout(flush, 800);
      };

      console.error = function () {
        push("error", arguments);
        return originalError.apply(console, arguments);
      };
      console.warn = function () {
        push("warn", arguments);
        return originalWarn.apply(console, arguments);
      };
    }

    window.addEventListener("resen:ninfa", (event) => {
      const payload = event.detail;
      if (!payload || !payload.summary) return;
      status.textContent = `Servidor traduziu um erro: ${payload.summary.errors} erro(s), ${payload.summary.unique} tipo(s).`;
    });
  });
})();
