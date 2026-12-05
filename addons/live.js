// addons/live.js — YouTube Live
const { extractYouTubeID } = require("./lib/util");

module.exports = {
  id: "live",
  name: "YouTube Live",
  version: "1.0.0",
  icon: "🔴",
  description: "Cole um link youtube.com/live/ID e transmita a live sincronizada na sala.",
  features: ["youtube", "live", "ao vivo"],
  client: "live.js",

  setup(ctx) {
    ctx.app.get("/api/live/detect", (req, res) => {
      const raw = String(req.query.url || "");
      const videoId = extractYouTubeID(raw);
      const isLive =
        Boolean(videoId) &&
        (/youtube\.com\/live\//i.test(raw) || /live=1/i.test(raw) || /^live:/i.test(raw));
      res.json({ live: isLive, videoId });
    });

    ctx.media.register({
      id: "live",
      resolve(input, options) {
        const raw = String(input || "").trim();
        const explicit = /^live:/i.test(raw) ? raw.slice(5) : raw;
        const looksLive =
          /youtube\.com\/live\//i.test(explicit) ||
          /live=1/i.test(explicit) ||
          /^live:/i.test(raw);

        if (!looksLive) return null;

        const videoId = extractYouTubeID(explicit);
        if (!videoId) return null;

        return {
          type: "youtube",
          url: /^https?:\/\//i.test(explicit)
            ? explicit
            : `https://www.youtube.com/live/${videoId}`,
          videoId,
          title: (options && options.title) || "YouTube Live 🔴",
          live: true
        };
      }
    });
  }
};
