// addons/radio.js — rádios online / streams de áudio
const fs = require("fs");
const path = require("path");

const STATIONS = [
  {
    name: "SomaFM Groove Salad",
    genre: "chill / downtempo",
    url: "https://ice1.somafm.com/groovesalad-128-mp3"
  },
  {
    name: "SomaFM Secret Agent",
    genre: "lounge / spy",
    url: "https://ice1.somafm.com/secretagent-128-mp3"
  },
  {
    name: "SomaFM DEF CON Radio",
    genre: "eletrônico",
    url: "https://ice1.somafm.com/defcon-128-mp3"
  },
  {
    name: "SomaFM Beat Blender",
    genre: "house / deep",
    url: "https://ice1.somafm.com/beatblender-128-mp3"
  }
];

function isStream(input) {
  const raw = String(input || "").trim();
  if (!raw) return false;
  if (/^radio:/i.test(raw)) return true;
  if (/\.(m3u8|pls|m3u)(\?|$)/i.test(raw)) return true;
  if (/\.(aac|ogg|oga)(\?|$)/i.test(raw)) return true;
  if (/^https?:\/\//i.test(raw) && /(icecast|stream|radio|somafm|:8000|:8080|:9000)/i.test(raw)) {
    return true;
  }
  return false;
}

let stations = STATIONS.slice();

function loadStationConfig(ctx) {
  // Standard: usa somente as estações padrão.
  // Para carregar uma rádio personalizada, defina radioStation no perfil
  // (ex.: radioStation: "radiostation.sub15") ou RADIO_CONFIG no ambiente.
  const requested =
    (ctx.config && ctx.config.radioStation) ||
    process.env.RADIO_CONFIG ||
    null;
  if (!requested) return;

  const configPath = path.resolve(ctx.paths.root, String(requested));
  if (!fs.existsSync(configPath)) {
    ctx.warn(`Rádio: arquivo não encontrado (${requested})`);
    return;
  }
  try {
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    if (Array.isArray(config.stations)) {
      const external = config.stations
        .filter((station) => station && station.url)
        .map((station) => ({
          name: String(station.name || "Rádio"),
          genre: String(station.genre || "stream"),
          url: String(station.url),
          source: config.name || "radiostation.sub15"
        }));
      stations = external.concat(STATIONS);
      ctx.log(`✓ Rádio: ${config.name || requested} (${external.length} stream(s))`);
    }
  } catch (err) {
    ctx.warn(`radiostation.sub15 inválido: ${err.message}`);
  }
}

module.exports = {
  id: "radio",
  name: "Rádio Online",
  version: "1.0.0",
  icon: "📡",
  description: "Toque streams de rádio (Icecast, MP3, AAC, OGG, HLS) e estações prontas.",
  features: ["radio", "stream", "icecast", "hls"],
  client: "radio.js",

  setup(ctx) {
    loadStationConfig(ctx);
    ctx.app.get("/api/radio/stations", (req, res) =>
      res.json({ name: "Rádio", stations })
    );

    ctx.media.register({
      id: "radio",
      resolve(input, options) {
        const raw = String(input || "").trim();
        if (!isStream(raw)) return null;

        const url = raw.replace(/^radio:/i, "");
        const title =
          (options && options.title) ||
          (stations.find((station) => station.url === url) || {}).name ||
          "Rádio Online";

        return {
          type: "radio",
          url,
          title,
          live: true,
          duration: 0
        };
      }
    });
  }
};
