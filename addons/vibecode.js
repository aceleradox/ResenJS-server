// addons/vibecode.js — diagnóstico e auto-correção de addons
const fs = require("fs");
const path = require("path");
const vm = require("vm");

module.exports = {
  id: "vibecode",
  name: "Vibecode Fixer",
  version: "1.2.0",
  icon: "🧙",
  description: "Escaneia cada addon, corrige o que dá (metadados, client, BOM) e gera relatório de erros.",
  features: ["diagnóstico", "fix", "addons", "segurança"],
  client: "vibecode.js",

  setup(ctx) {
    function scan() {
      const report = {
        scannedAt: new Date().toISOString(),
        summary: { ok: 0, fixed: 0, warnings: 0, errors: 0 },
        addons: [],
        loadErrors: [],
        notes: []
      };

      for (const addon of ctx.getAddons()) {
        const item = {
          id: addon.id,
          name: addon.name,
          file: addon.file,
          status: addon.status,
          error: addon.error,
          issues: [],
          fixes: []
        };

        if (!addon.id) {
          addon.id = path.basename(addon.file, ".js").toLowerCase();
          item.fixes.push(`id definido como "${addon.id}"`);
        }
        if (!addon.name) {
          addon.name = addon.id;
          item.fixes.push("name preenchido com o id");
        }
        if (!addon.version) {
          addon.version = "1.0.0";
          item.fixes.push("version definida como 1.0.0");
        }
        if (typeof addon.setup !== "function") {
          addon.setup = function noop() {};
          item.fixes.push("setup vazio criado");
        }

        if (addon.client) {
          const clientPath = path.join(ctx.paths.addonsClientDir, addon.client);
          if (!fs.existsSync(clientPath)) {
            addon.client = null;
            item.fixes.push("client inexistente removido do manifesto");
            item.issues.push(`client não encontrado: ${clientPath}`);
          } else {
            let code = fs.readFileSync(clientPath, "utf8");
            if (code.charCodeAt(0) === 0xfeff) {
              code = code.slice(1);
              fs.writeFileSync(clientPath, code, "utf8");
              item.fixes.push("BOM removido do client");
            }
            try {
              new vm.Script(code, { filename: clientPath });
            } catch (err) {
              item.issues.push(`erro de sintaxe no client: ${err.message}`);
            }
            if (!code.includes("registerClientAddon")) {
              item.issues.push("client não chama ResenApp.registerClientAddon");
            }
          }
        }

        if (addon.status === "error") {
          item.issues.push(`setup falhou: ${addon.error || "erro desconhecido"}`);
        }

        if (item.issues.length) {
          report.summary.errors += addon.status === "error" ? 1 : 0;
          report.summary.warnings += item.issues.length;
        }
        if (item.fixes.length) report.summary.fixed += item.fixes.length;
        if (addon.status === "ok" && !item.issues.length) report.summary.ok++;

        report.addons.push(item);
      }

      for (const err of ctx.getAddonErrors()) {
        report.loadErrors.push({
          file: err.file,
          error: err.error,
          stack: err.stack ? String(err.stack).split("\n").slice(0, 4).join("\n") : undefined
        });
      }

      for (const file of fs.readdirSync(ctx.paths.addonsDir)) {
        if (!file.endsWith(".js")) continue;
        if (!ctx.getAddons().some((addon) => addon.file === file)) {
          report.loadErrors.push({ file, error: "arquivo .js não carregado" });
        }
      }

      const reportPath = path.join(ctx.paths.addonsDir, ".vibecode-report.json");
      try {
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
      } catch (err) {
        report.notes.push(`não foi possível escrever o relatório: ${err.message}`);
      }

      report.reportPath = reportPath;
      return report;
    }

    ctx.app.get("/api/addons/vibecode", (req, res) => res.json(scan()));
    ctx.app.post("/api/addons/vibecode", (req, res) => res.json(scan()));
  }
};
