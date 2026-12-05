// addons/lib/util.js - utilitários compartilhados entre o núcleo e os addons

const path = require("path");
const crypto = require("crypto");

function sanitizeId(value) {
  return (
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "addon"
  );
}

function normalizeAddon(mod, file) {
  const base = path.basename(String(file || "addon.js"), path.extname(String(file || ".js")));
  const addon = Object.assign({}, mod || {});

  addon.id = sanitizeId(addon.id || base);
  addon.name = String(addon.name || addon.id);
  addon.version = String(addon.version || "1.0.0");
  addon.description = String(addon.description || "");
  addon.icon = String(addon.icon || "🧩");
  addon.features = Array.isArray(addon.features) ? addon.features.map(String) : [];
  addon.client = addon.client ? String(addon.client) : null;
  addon.setup = typeof addon.setup === "function" ? addon.setup : function noop() {};
  addon.file = String(file || "");
  addon.status = addon.status || "ok";
  addon.error = addon.error || null;
  addon.loadedAt = new Date().toISOString();

  return addon;
}

function extractYouTubeID(input) {
  if (!input) return null;
  const raw = String(input).trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;

  let value = raw;
  if (!/^[a-z]+:\/\//i.test(value)) value = "https://" + value;

  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");

    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return validYouTubeId(id);
    }

    if (host === "youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
      const v = url.searchParams.get("v");
      if (v) return validYouTubeId(v);

      const parts = url.pathname.split("/").filter(Boolean);
      if (parts[0] === "live" && parts[1]) return validYouTubeId(parts[1]);
      if (parts[0] === "shorts" && parts[1]) return validYouTubeId(parts[1]);
      if (parts[0] === "embed" && parts[1]) return validYouTubeId(parts[1]);

      return validYouTubeId(parts[parts.length - 1]);
    }
  } catch (_) {
    // tenta extrair de links sem protocolo/colados com texto
    const match = raw.match(/(?:v=|\/live\/|\/shorts\/|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    if (match) return match[1];
  }

  return null;
}

function validYouTubeId(id) {
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

function uid() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return crypto.randomBytes(16).toString("hex");
}

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function safeFilename(name, fallback = "audio.mp3") {
  const base = path.basename(String(name || fallback));
  const ext = path.extname(base).toLowerCase();
  const stem =
    path
      .basename(base, ext)
      .normalize("NFKD")
      .replace(/[^\w -]+/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 70) || "audio";
  return stem + ext;
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

module.exports = {
  sanitizeId,
  normalizeAddon,
  extractYouTubeID,
  uid,
  clamp,
  safeFilename,
  formatTime
};
