// addons/mixxx.js — integração com Mixxx via OSC (UDP) + API HTTP
const dgram = require("dgram");
const { parseOSC } = require("./lib/osc");

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function truthy(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value > 0;
  if (typeof value === "string") return !/^(0|false|off|stop|pause)$/i.test(value);
  return Boolean(value);
}

module.exports = {
  id: "mixxx",
  name: "Mixxx Connect",
  version: "1.2.0",
  icon: "🎚️",
  description: "Conecta o Mixxx por OSC (UDP 9000) e mostra decks, BPM e faixa em tempo real.",
  features: ["mixxx", "osc", "dj", "deck", "bpm"],
  client: "mixxx.js",

  setup(ctx) {
    const port = Number(process.env.MIXXX_OSC_PORT) || 9000;
    const state = {
      deck1: { title: "", artist: "", bpm: 0, playing: false, position: 0, duration: 0, volume: 0 },
      deck2: { title: "", artist: "", bpm: 0, playing: false, position: 0, duration: 0, volume: 0 },
      crossfader: 0,
      source: "osc",
      updatedAt: null,
      osc: { port, listening: false, error: null }
    };

    let broadcastTimer = null;
    function broadcast() {
      if (broadcastTimer) return;
      broadcastTimer = setTimeout(() => {
        broadcastTimer = null;
        ctx.io.emit("mixxx:state", state);
      }, 80);
    }

    function setDeckValue(deck, key, value) {
      if (key === "play" || key === "playing") deck.playing = truthy(value);
      else if (key === "pause") deck.playing = false;
      else if (key === "title" || key === "track" || key === "track_title") {
        deck.title = String(value || "").slice(0, 200);
      } else if (key === "artist" || key === "track_artist") {
        deck.artist = String(value || "").slice(0, 200);
      } else if (key === "bpm") deck.bpm = Math.round(num(value) * 10) / 10;
      else if (key === "position") deck.position = num(value);
      else if (key === "duration") deck.duration = num(value);
      else if (key === "volume") deck.volume = num(value);
    }

    function applyOscMessage(message) {
      const address = String(message.address || "").toLowerCase();
      const value = message.args && message.args.length ? message.args[0] : null;

      if (address.includes("crossfader")) {
        state.crossfader = num(value);
      }

      const deckMatch = address.match(/deck[ _-]?([12])/);
      if (deckMatch) {
        const deck = state["deck" + deckMatch[1]];
        const last = address.split("/").filter(Boolean).slice(-1)[0] || "";
        const all = address; // ex.: /mixxx/deck1/track/title

        if (/play$/.test(all)) deck.playing = truthy(value);
        else if (/pause$/.test(all)) deck.playing = false;
        else if (/title|track_title|track\/title/.test(all)) {
          deck.title = String(value || "").slice(0, 200);
        } else if (/artist|track_artist|track\/artist/.test(all)) {
          deck.artist = String(value || "").slice(0, 200);
        } else if (/bpm/.test(all)) deck.bpm = Math.round(num(value) * 10) / 10;
        else if (/position/.test(all)) deck.position = num(value);
        else if (/duration/.test(all)) deck.duration = num(value);
        else if (/volume/.test(all)) deck.volume = num(value);
        else if (last === "track" || last === "title") {
          deck.title = String(value || "").slice(0, 200);
        }
      }

      state.source = "osc";
      state.updatedAt = new Date().toISOString();
      broadcast();
    }

    const udp = dgram.createSocket("udp4");
    udp.on("message", (buffer) => {
      try {
        for (const message of parseOSC(buffer)) applyOscMessage(message);
      } catch (err) {
        ctx.warn("OSC inválido:", err.message);
      }
    });
    udp.on("listening", () => {
      state.osc.listening = true;
      state.osc.error = null;
      ctx.log(`✓ Mixxx OSC escutando em udp://0.0.0.0:${port}`);
      broadcast();
    });
    udp.on("error", (err) => {
      state.osc.listening = false;
      state.osc.error = err.message;
      ctx.warn(`Mixxx OSC (${port}): ${err.message}`);
      try {
        udp.close();
      } catch (_) {}
    });

    try {
      udp.bind(port, "0.0.0.0");
    } catch (err) {
      state.osc.error = err.message;
    }

    ctx.app.get("/api/mixxx/state", (req, res) => res.json(state));

    ctx.app.post("/api/mixxx/state", (req, res) => {
      const body = req.body || {};
      for (const deckName of ["deck1", "deck2"]) {
        if (body[deckName] && typeof body[deckName] === "object") {
          for (const [key, value] of Object.entries(body[deckName])) {
            setDeckValue(state[deckName], key, value);
          }
        }
      }
      if (body.crossfader !== undefined) state.crossfader = num(body.crossfader);
      state.source = "http";
      state.updatedAt = new Date().toISOString();
      broadcast();
      res.json({ ok: true, state });
    });

    ctx.app.post("/api/mixxx/test", (req, res) => {
      state.deck1 = {
        title: "Baile de Hoje",
        artist: "DJ Teste",
        bpm: 130,
        playing: true,
        position: 42,
        duration: 210,
        volume: 0.8
      };
      state.deck2 = {
        title: "Frevo da Madrugada",
        artist: "Trio Teste",
        bpm: 122,
        playing: false,
        position: 0,
        duration: 180,
        volume: 0.7
      };
      state.source = "test";
      state.updatedAt = new Date().toISOString();
      broadcast();
      res.json({ ok: true, state });
    });

    // O cliente pode mandar o título do deck para o "Now Playing" da sala.
    ctx.io.on("connection", (socket) => {
      socket.on("mixxx:titleToRoom", ({ room, deck = 1 } = {}) => {
        const r = ctx.getRoom(room);
        if (!r || !socket.data.rooms || !socket.data.rooms.has(r.name)) return;
        const d = state["deck" + deck];
        if (!d || (!d.title && !d.artist)) return;
        const item = ctx.currentItem(r);
        if (!item) return;
        item.title = `${d.artist ? d.artist + " - " : ""}${d.title || "Mixxx"} (deck ${deck})`;
        ctx.savePlaylist(r);
        ctx.broadcastPlaylist(r);
        ctx.broadcastState(r);
      });
    });
  }
};
