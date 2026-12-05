// addons/ia-agent-debug.js — agente de debug que gera relatório pronto para IA
const agentFactory = require("../ia-agent-debug");

module.exports = {
  id: "ia-agent-debug",
  name: "IA Agent Debug",
  version: "1.0.0",
  icon: "🤖",
  description:
    "Coleta erros do servidor, addons, arquivos faltando e logs do Ninfa em um relatório/prompt pronto para a IA corrigir.",
  features: ["ia", "debug", "diagnóstico", "logs", "addons", "prompt"],
  client: "ia-agent-debug.js",

  setup(ctx) {
    const agent = agentFactory.createAgent({
      rootDir: ctx.paths.root,
      config: ctx.config,
      port: Number(process.env.PORT) || Number(ctx.config.port) || 3000,
      getAddons: ctx.getAddons,
      getAddonErrors: ctx.getAddonErrors
    });

    agent.attach();

    function makeReport(extraText, save) {
      const result = agent.report(extraText);
      if (save !== false) agent.save(result);
      return result;
    }

    ctx.app.get("/api/ia-debug/status", (req, res) => res.json(agent.status()));

    ctx.app.get("/api/ia-debug/report", (req, res) => {
      try {
        res.json(makeReport(req.query.text || "", req.query.save !== "0"));
      } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
      }
    });

    ctx.app.get("/api/ia-debug/prompt", (req, res) => {
      try {
        const result = makeReport(req.query.text || "", true);
        res.type("text/markdown").send(result.prompt);
      } catch (err) {
        res.status(500).type("text/plain").send(err.message);
      }
    });

    ctx.app.post("/api/ia-debug/analyze", (req, res) => {
      const text =
        (req.body && (req.body.text || req.body.log)) ||
        (req.query && req.query.text) ||
        "";
      res.json(agent.analyze(text));
    });

    ctx.app.post("/api/ia-debug/record", (req, res) => {
      const body = req.body || {};
      agent.record(body.level || "error", body.text || body.message || "");
      res.json({ ok: true, status: agent.status() });
    });

    ctx.app.get("/api/ia-debug/logs", (req, res) => {
      res.json({ ok: true, logs: agent.getLogs().slice(-80).reverse() });
    });

    ctx.io.on("connection", (socket) => {
      socket.on("ia-debug:collect", (payload = {}) => {
        try {
          const result = makeReport(payload.text || "", true);
          socket.emit("ia-debug:report", {
            ok: true,
            summary: result.summary,
            missingFiles: result.missingFiles,
            diagnostics: result.diagnostics.slice(0, 20),
            prompt: result.prompt,
            paths: result.paths
          });
        } catch (err) {
          socket.emit("ia-debug:report", { ok: false, error: err.message });
        }
      });
    });

    ctx.log("✓ IA Agent Debug: /api/ia-debug/report");
  }
};
