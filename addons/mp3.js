// addons/mp3.js — MP3, WAV, OGG, M4A, AAC e FLAC locais
const fs = require("fs");
const path = require("path");
const { safeFilename } = require("./lib/util");

module.exports = {
  id: "mp3",
  name: "MP3 / Biblioteca Local",
  version: "1.1.0",
  icon: "🎧",
  description: "Envie MP3 do PC, toque da biblioteca local e compartilhe na sala.",
  features: ["upload", "mp3", "wav", "ogg", "m4a", "flac", "biblioteca"],
  client: "mp3.js",

  setup(ctx) {
    const dir = ctx.paths.mp3Dir;
    fs.mkdirSync(dir, { recursive: true });

    const allowed = new Set([".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac", ".webm"]);

    // Upload binário direto (sem multer)
    ctx.app.post(
      "/api/media/upload",
      ctx.express.raw({
        type: ["audio/*", "application/octet-stream", "video/webm"],
        limit: "120mb"
      }),
      (req, res) => {
        try {
          if (!req.body || !Buffer.isBuffer(req.body) || req.body.length === 0) {
            return res.status(400).json({ error: "Arquivo vazio" });
          }

          const original = safeFilename(req.query.name || "audio.mp3");
          const ext = path.extname(original).toLowerCase();
          if (!allowed.has(ext)) {
            return res.status(400).json({ error: `Extensão não suportada: ${ext || "?"}` });
          }

          const stem = path.basename(original, ext).replace(/[^\w.-]+/g, "-").slice(0, 70) || "audio";
          const filename = `${Date.now()}-${stem}${ext}`;
          fs.writeFileSync(path.join(dir, filename), req.body);

          res.json({
            ok: true,
            url: `/media/mp3/${encodeURIComponent(filename)}`,
            title: stem.replace(/[-_]+/g, " "),
            size: req.body.length,
            ext
          });
        } catch (err) {
          console.error("Erro no upload MP3:", err);
          res.status(500).json({ error: err.message });
        }
      }
    );

    ctx.app.get("/api/media/list", (req, res) => {
      try {
        const files = fs
          .readdirSync(dir)
          .filter((file) => allowed.has(path.extname(file).toLowerCase()))
          .map((file) => {
            const stat = fs.statSync(path.join(dir, file));
            const ext = path.extname(file).toLowerCase();
            return {
              file,
              title: path.basename(file, ext).replace(/^\d+-/, "").replace(/[-_]+/g, " "),
              url: `/media/mp3/${encodeURIComponent(file)}`,
              size: stat.size,
              modifiedAt: stat.mtime.toISOString()
            };
          })
          .sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));
        res.json(files);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    ctx.app.delete("/api/media/:file", (req, res) => {
      const file = path.basename(String(req.params.file || ""));
      if (!file || !allowed.has(path.extname(file).toLowerCase())) {
        return res.status(400).json({ error: "Arquivo inválido" });
      }
      const full = path.join(dir, file);
      if (!fs.existsSync(full)) return res.status(404).json({ error: "Não encontrado" });
      fs.unlinkSync(full);
      res.json({ ok: true });
    });

    ctx.media.register({
      id: "mp3",
      resolve(input, options) {
        const raw = String(input || "").trim();
        const isLocal = raw.startsWith("/media/") || raw.startsWith("mp3:");
        const isAudioFile = /\.(mp3|wav|ogg|m4a|aac|flac|webm)(\?|$)/i.test(raw);
        if (!isLocal && !isAudioFile) return null;

        let url = isLocal && raw.startsWith("mp3:") ? raw.slice(4) : raw;
        if (url.startsWith("/media/")) {
          const localName = decodeURIComponent(url.split("/").pop() || "");
          if (!fs.existsSync(path.join(dir, localName))) return null;
        }

        const title =
          (options && options.title) ||
          decodeURIComponent((url.split("/").pop() || "MP3").split("?")[0]).replace(/^\d+-/, "");

        return {
          type: "mp3",
          url,
          title,
          duration: 0,
          source: isLocal ? "biblioteca" : "externo"
        };
      }
    });

    // Alguns navegadores só descobrem a duração depois de carregar o áudio.
    ctx.io.on("connection", (socket) => {
      socket.on("media:duration", ({ room, uid: itemUid, duration } = {}) => {
        const r = ctx.getRoom(room);
        if (!r || !socket.data.rooms || !socket.data.rooms.has(r.name)) return;
        const item = (r.playlist || []).find((entry) => entry.uid === itemUid);
        if (!item) return;
        const value = Number(duration);
        if (!Number.isFinite(value) || value <= 0) return;
        item.duration = Math.round(value * 10) / 10;
        ctx.savePlaylist(r);
        ctx.broadcastPlaylist(r);
        ctx.broadcastState(r);
      });
    });
  }
};
