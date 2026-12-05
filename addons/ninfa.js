// addons/ninfa.js — HEX + tradutor de console (ninfa.code)
// Transforma requests em hex e traduz logs de console em diagnósticos
// legíveis para a IA achar a causa provável e a correção.
const fs = require("fs");
const path = require("path");
const ninfa = require("../ninfa.code");

module.exports = {
  id: "ninfa",
  name: "Ninfa Debug",
  version: "1.0.0",
  icon: "🪄",
  description:
    "Converte requests em HEX e traduz console logs em diagnóstico com causa provável e correção. Feito para a IA achar erros rápido.",
  features: ["debug", "hex", "console", "log", "diagnóstico", "ia"],
  client: "ninfa.js",

  setup(ctx) {
    const REPORT_PATH = path.join(ctx.paths.addonsDir, ".ninfa-last-report.md");
    const LOG_PATH = path.join(ctx.paths.addonsDir, ".ninfa-logs.json");
    const MAX_LOGS = 120;
    const logs = [];

    function loadLogs() {
      if (!fs.existsSync(LOG_PATH)) return;
      try {
        const parsed = JSON.parse(fs.readFileSync(LOG_PATH, "utf8"));
        if (Array.isArray(parsed)) logs.push(...parsed.slice(-MAX_LOGS));
      } catch (_) {}
    }

    function saveLogs() {
      try {
        fs.writeFileSync(LOG_PATH, JSON.stringify(logs.slice(-MAX_LOGS), null, 2));
      } catch (err) {
        ctx.warn("Ninfa: não foi possível salvar logs:", err.message);
      }
    }

    function saveReport(report) {
      try {
        fs.writeFileSync(REPORT_PATH, report, "utf8");
      } catch (err) {
        ctx.warn("Ninfa: não foi possível salvar relatório:", err.message);
      }
    }

    function analyze(input, meta) {
      const result = ninfa.translateLog(input);
      const entry = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        at: new Date().toISOString(),
        source: (meta && meta.source) || "manual",
        room: (meta && meta.room) || null,
        user: (meta && meta.user) || null,
        summary: result.summary,
        diagnostics: result.diagnostics,
        excerpt: String(ninfa.toLogLines(input)).slice(0, 8000)
      };
      logs.push(entry);
      if (logs.length > MAX_LOGS) logs.splice(0, logs.length - MAX_LOGS);
      saveLogs();
      saveReport(result.report);
      return { result, entry };
    }

    loadLogs();

    ctx.app.get("/api/ninfa/status", (req, res) => {
      res.json({
        ok: true,
        version: ninfa.VERSION,
        reportPath: REPORT_PATH,
        logs: logs.length,
        endpoints: {
          hex: "POST /api/ninfa/hex { value }",
          decode: "POST /api/ninfa/decode { hex }",
          request: "POST /api/ninfa/request { method, url, headers, body }",
          capture: "POST /api/ninfa/capture (dumps this request)",
          log: "POST /api/ninfa/log { text } ou { logs: [...] }",
          logs: "GET /api/ninfa/logs",
          clear: "DELETE /api/ninfa/logs"
        }
      });
    });

    ctx.app.post("/api/ninfa/hex", (req, res) => {
      try {
        const body = req.body || {};
        const value = body.value !== undefined ? body.value : body.text !== undefined ? body.text : "";
        const buffer = ninfa.toBuffer(
          body.encoding === "base64" && typeof value === "string"
            ? Buffer.from(value, "base64")
            : value
        );
        res.json({
          ok: true,
          bytes: buffer.length,
          hex: ninfa.toHex(buffer, { uppercase: body.uppercase !== false }),
          hexCompact: ninfa.toHex(buffer, { spaced: false, uppercase: body.uppercase !== false }),
          dump: ninfa.hexDump(buffer, { width: body.width || 16 })
        });
      } catch (err) {
        res.status(400).json({ ok: false, error: err.message });
      }
    });

    ctx.app.post("/api/ninfa/decode", (req, res) => {
      try {
        const body = req.body || {};
        const hex = body.hex !== undefined ? body.hex : body.value;
        const text = ninfa.fromHex(hex, body.encoding || "utf8");
        res.json({ ok: true, text, bytes: ninfa.normalizeHex(hex).length / 2 });
      } catch (err) {
        res.status(400).json({ ok: false, error: err.message });
      }
    });

    ctx.app.post("/api/ninfa/request", (req, res) => {
      const body = req.body || {};
      try {
        let request = {
          method: body.method || "GET",
          url: body.url || "/",
          headers: body.headers || { "content-type": "application/json" },
          body: body.body !== undefined ? body.body : ""
        };

        // Se veio um request HTTP cru em body.raw
        if (typeof body.raw === "string" && body.raw.trim()) {
          request = body.raw;
        }

        const result = ninfa.requestToHex(request, undefined, {
          width: body.width || 16,
          uppercase: body.uppercase !== false
        });
        res.json(result);
      } catch (err) {
        res.status(400).json({ ok: false, error: err.message });
      }
    });

    // Dump do próprio request recebido (útil para depurar outro site/integração).
    ctx.app.post("/api/ninfa/capture", (req, res) => {
      const result = ninfa.requestToHex(req, req.body, { width: 16 });
      res.json(result);
    });

    ctx.app.post("/api/ninfa/log", (req, res) => {
      const body = req.body || {};
      const payload = body.text !== undefined ? body.text : body.logs !== undefined ? body.logs : body;
      const { result, entry } = analyze(payload, {
        source: body.source || "api",
        room: body.room,
        user: body.user
      });
      res.json({
        ok: true,
        id: entry.id,
        summary: result.summary,
        diagnostics: result.diagnostics,
        report: result.report,
        reportPath: REPORT_PATH
      });
    });

    ctx.app.get("/api/ninfa/logs", (req, res) => {
      const limit = Math.max(1, Math.min(MAX_LOGS, Number(req.query.limit) || 30));
      res.json({ ok: true, total: logs.length, logs: logs.slice(-limit).reverse() });
    });

    ctx.app.delete("/api/ninfa/logs", (req, res) => {
      logs.length = 0;
      try {
        if (fs.existsSync(LOG_PATH)) fs.unlinkSync(LOG_PATH);
        if (fs.existsSync(REPORT_PATH)) fs.unlinkSync(REPORT_PATH);
      } catch (_) {}
      res.json({ ok: true });
    });

    ctx.io.on("connection", (socket) => {
      socket.on("ninfa:clientLog", (payload = {}) => {
        try {
          const room = payload.room || (socket.data && socket.data.room) || null;
          if (room) {
            const r = ctx.getRoom(room);
            if (!r || !socket.data.rooms || !socket.data.rooms.has(r.name)) {
              // aceita logs sem sala, mas não vaza para outras salas
            }
          }
          const { result, entry } = analyze(payload.logs !== undefined ? payload.logs : payload.text, {
            source: payload.source || "client",
            room,
            user: socket.data && socket.data.username
          });
          socket.emit("ninfa:log", {
            id: entry.id,
            summary: result.summary,
            diagnostics: result.diagnostics.slice(0, 12)
          });
        } catch (err) {
          ctx.warn("Ninfa: log do client inválido:", err.message);
        }
      });

      socket.on("ninfa:request", (payload = {}) => {
        try {
          const result = ninfa.requestToHex(
            {
              method: payload.method || "GET",
              url: payload.url || "/",
              headers: payload.headers || {},
              body: payload.body || ""
            },
            undefined,
            { width: 16 }
          );
          socket.emit("ninfa:requestResult", result);
        } catch (err) {
          socket.emit("ninfa:requestResult", { ok: false, error: err.message });
        }
      });
    });

    ctx.log("✓ Ninfa pronta: /api/ninfa/status");
  }
};
