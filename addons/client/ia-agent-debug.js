// addons/client/ia-agent-debug.js — relatório de debug pronto para IA
(function () {
  window.ResenApp.registerClientAddon("ia-agent-debug", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const row = make("div", "addon-row");
    const collect = make("button", "btn addon-btn", "🤖 Coletar relatório");
    const copy = make("button", "btn ghost addon-btn", "Copiar prompt");
    collect.type = "button";
    copy.type = "button";
    row.appendChild(collect);
    row.appendChild(copy);
    root.appendChild(row);

    const status = make("div", "hint", "Coleta addons, erros, arquivos faltando e logs do Ninfa.");
    root.appendChild(status);
    const summary = make("div", "addon-kv");
    root.appendChild(summary);
    const list = make("div", "addon-list");
    root.appendChild(list);
    const prompt = make("pre", "addon-code");
    root.appendChild(prompt);

    let lastPrompt = "";

    async function run() {
      collect.disabled = true;
      status.textContent = "Coletando diagnóstico...";
      list.innerHTML = "";
      try {
        const response = await fetch("/api/ia-debug/report");
        const report = await response.json();
        if (!response.ok) throw new Error(report.error || `HTTP ${response.status}`);

        const s = report.summary || {};
        status.textContent = s.healthy
          ? "✓ Nenhum problema crítico detectado."
          : `Atenção: ${s.missingFiles || 0} arquivo(s) faltando, ${s.ninfa?.errors || 0} erro(s) no Ninfa.`;

        summary.innerHTML = "";
        for (const [label, value] of [
          ["Addons", `${s.addons?.ok || 0}/${s.addons?.total || 0} ok`],
          ["Erros de addon", String(s.addons?.loadErrors || 0)],
          ["Arquivos faltando", String(s.missingFiles || 0)],
          ["Erros capturados", String(s.console?.errors || 0)]
        ]) {
          const line = make("div", "addon-kv");
          line.appendChild(make("span", null, label));
          line.appendChild(make("b", null, value));
          summary.appendChild(line);
        }

        for (const file of report.missingFiles || []) {
          const item = make("div", "addon-list-item error");
          const info = make("div", "grow");
          info.appendChild(make("strong", null, file.file));
          info.appendChild(make("small", null, "arquivo esperado não existe"));
          item.appendChild(info);
          list.appendChild(item);
        }

        for (const diag of (report.diagnostics || []).slice(0, 20)) {
          const item = make("div", "addon-list-item" + (diag.severity === "error" ? " error" : ""));
          const info = make("div", "grow");
          info.appendChild(make("strong", null, `[${diag.severity}] ${diag.kind}`));
          info.appendChild(make("small", null, diag.message));
          info.appendChild(make("small", null, `→ ${diag.fix}`));
          item.appendChild(info);
          list.appendChild(item);
        }

        lastPrompt = report.prompt || "";
        prompt.textContent = lastPrompt.slice(0, 6000);
        App.toast("Relatório IA gerado");
      } catch (err) {
        status.textContent = `Falha: ${err.message}`;
      } finally {
        collect.disabled = false;
      }
    }

    copy.addEventListener("click", async () => {
      if (!lastPrompt) return App.toast("Colete o relatório primeiro.");
      try {
        await navigator.clipboard.writeText(lastPrompt);
        App.toast("Prompt copiado para a IA");
      } catch (_) {
        App.toast("Selecione o texto e copie manualmente");
      }
    });

    collect.addEventListener("click", run);
    run();
  });
})();
