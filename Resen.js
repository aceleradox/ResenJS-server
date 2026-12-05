// Resen.js — Servidor ResenJS Pro
// Rádio compartilhada com salas, jam sync, MP3, YouTube Live, Spotify,
// Mixxx (OSC), captura de áudio do PC (WebRTC), addons e skins.

const express = require("express");
const bodyParser = require("body-parser");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const fs = require("fs");
const sqlite3 = require("sqlite3").verbose();
const readline = require("readline");

const {
  normalizeAddon,
  extractYouTubeID,
  uid,
  clamp
} = require("./addons/lib/util");

// ===== CONFIGURAÇÃO DA INSTÂNCIA =====
const ARGV = process.argv.slice(2);
let instanceConfig = {};
const configIndex = ARGV.indexOf("--config");
if (configIndex !== -1 && ARGV[configIndex + 1]) {
  const configPath = path.resolve(__dirname, ARGV[configIndex + 1]);
  try {
    instanceConfig = require(configPath);
    console.log(`✓ Perfil carregado: ${instanceConfig.name || path.basename(configPath)}`);
  } catch (err) {
    console.error(`✗ Não foi possível carregar ${configPath}: ${err.message}`);
    process.exit(1);
  }
}

const OPEN_ACCESS =
  process.env.OPEN_ACCESS === "1" ||
  instanceConfig.openAccess === true ||
  ARGV.includes("--open");

// Em ambientes sem TTY (serviço/background) não dá para pedir aprovação no console.
const AUTO_APPROVE = OPEN_ACCESS || !process.stdin.isTTY;
const DEFAULT_ROOM = instanceConfig.defaultRoom || "party";
const DEFAULT_THEME = instanceConfig.defaultTheme || "default";

// ===== EXPRESS + HTTP + SOCKET.IO =====
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  maxHttpBufferSize: 5 * 1024 * 1024
});

app.use(bodyParser.json({ limit: "2mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "2mb" }));

// ===== PASTAS =====
const PUBLIC_DIR = path.join(__dirname, "public");
const ADDONS_DIR = path.join(__dirname, "addons");
const ADDONS_CLIENT_DIR = path.join(ADDONS_DIR, "client");
const MEDIA_DIR = path.join(__dirname, "media");
const MP3_DIR = path.join(MEDIA_DIR, "mp3");
const PLAYLIST_DIR = path.join(__dirname, "playlists");
const PARTYMAP_PATH = path.join(__dirname, "partymap.ppl");
const VERA_PATH = path.join(__dirname, "vera.xml");

for (const dir of [PUBLIC_DIR, ADDONS_DIR, ADDONS_CLIENT_DIR, MEDIA_DIR, MP3_DIR, PLAYLIST_DIR]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

app.use(express.static(PUBLIC_DIR));
app.use("/media", express.static(MEDIA_DIR, { fallthrough: true }));
app.use("/addons/client", express.static(ADDONS_CLIENT_DIR, { fallthrough: true }));

// ===== SQLITE DATABASE =====
const DB_PATH = path.join(__dirname, "music.db");
const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) console.error("❌ Erro ao abrir database:", err.message);
  else {
    console.log("✓ Database SQLite conectado");
    initDatabase();
  }
});

function initDatabase() {
  db.run(`
    CREATE TABLE IF NOT EXISTS music (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL,
      videoId TEXT NOT NULL,
      title TEXT,
      addedBy TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      approved INTEGER DEFAULT 0,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS admin_access (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      socketId TEXT UNIQUE NOT NULL,
      approved INTEGER DEFAULT 0,
      requestedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log("✓ Tabelas de banco de dados inicializadas");
}

// ===== READLINE (APROVAÇÕES NO CONSOLE) =====
const rl = AUTO_APPROVE
  ? null
  : readline.createInterface({ input: process.stdin, output: process.stdout });

// ===== ESTADO DAS SALAS =====
const rooms = {};
const mediaResolvers = [];
const addonRegistry = [];
const addonErrors = [];

function sanitizeRoomName(value) {
  const cleaned = String(value || "")
    .normalize("NFKC")
    .replace(/\.\./g, "")
    .replace(/[^\p{L}\p{N} _-]+/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .toLowerCase();
  return cleaned || "party";
}

function cleanUsername(value) {
  const cleaned = String(value || "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 30);
  return cleaned || "Convidado";
}

function cleanEmoji(value) {
  const cleaned = String(value || "").trim().slice(0, 4);
  return cleaned || "💬";
}

function colorFor(name) {
  const colors = [
    "#FF1E44", "#FF6B00", "#FFD700", "#00FF88",
    "#00BFFF", "#FF69B4", "#9370DB", "#00CED1",
    "#FF4FD8", "#7CFF4F"
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return colors[hash % colors.length];
}

function createRoomObject(name, meta) {
  return {
    name,
    meta: Object.assign(
      {
        description: "",
        theme: DEFAULT_THEME,
        createdAt: new Date().toISOString()
      },
      meta || {}
    ),
    playlist: [],
    index: 0,
    playing: false,
    position: 0,
    updatedAt: Date.now(),
    duration: 0,
    approvedUsers: new Set(),
    users: new Map(),
    messages: [],
    mode: "playlist",
    broadcaster: null,
    broadcasterName: null
  };
}

function ensureRoom(name, meta) {
  const roomName = sanitizeRoomName(name);
  if (!rooms[roomName]) rooms[roomName] = createRoomObject(roomName, meta);
  else if (meta) Object.assign(rooms[roomName].meta, meta);
  return rooms[roomName];
}

function getRoom(name) {
  return rooms[sanitizeRoomName(name)] || null;
}

function normalizePlaylistItem(item) {
  if (!item || typeof item !== "object") return null;
  const normalized = Object.assign({}, item);

  normalized.uid = normalized.uid || uid();
  normalized.addedBy = normalized.addedBy || "desconhecido";
  normalized.addedAt = normalized.addedAt || normalized.timestamp || new Date().toISOString();

  if (!normalized.type) {
    if (normalized.spotifyId) normalized.type = "spotify";
    else if (normalized.videoId || extractYouTubeID(normalized.url)) {
      normalized.type = "youtube";
      normalized.videoId = normalized.videoId || extractYouTubeID(normalized.url);
    } else if (
      normalized.url &&
      (normalized.url.startsWith("/media/") ||
        /\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(normalized.url))
    ) {
      normalized.type = "mp3";
    } else {
      normalized.type = "link";
    }
  }

  if (!normalized.title) normalized.title = normalized.url || "Faixa";
  return normalized;
}

function savePlaylist(room) {
  const dir = path.join(PLAYLIST_DIR, room.name);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  room.playlist.forEach((item, i) => {
    fs.writeFileSync(path.join(dir, `${i}.json`), JSON.stringify(item, null, 2));
  });

  for (const file of fs.readdirSync(dir)) {
    if (!/^\d+\.json$/.test(file)) continue;
    const index = Number(file.split(".")[0]);
    if (index >= room.playlist.length) fs.unlinkSync(path.join(dir, file));
  }

  saveRoomMeta(room);
}

function saveRoomMeta(room) {
  const dir = path.join(PLAYLIST_DIR, room.name);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "room.json"), JSON.stringify(room.meta, null, 2));
}

function loadRooms() {
  if (!fs.existsSync(PLAYLIST_DIR)) return;

  for (const entry of fs.readdirSync(PLAYLIST_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const roomName = sanitizeRoomName(entry.name);
    const dir = path.join(PLAYLIST_DIR, entry.name);
    const room = ensureRoom(roomName);

    const metaPath = path.join(dir, "room.json");
    if (fs.existsSync(metaPath)) {
      try {
        Object.assign(room.meta, JSON.parse(fs.readFileSync(metaPath, "utf8")));
      } catch (err) {
        console.warn(`⚠ room.json inválido em ${entry.name}`);
      }
    }

    const files = fs
      .readdirSync(dir)
      .filter((file) => /^\d+\.json$/.test(file))
      .sort((a, b) => Number(a.split(".")[0]) - Number(b.split(".")[0]));

    room.playlist = files
      .map((file) => {
        try {
          return normalizePlaylistItem(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")));
        } catch (err) {
          console.warn(`⚠ Playlist inválida: ${entry.name}/${file}`);
          return null;
        }
      })
      .filter(Boolean);

    if (room.playlist.length) room.index = 0;
    console.log(`✓ Sala carregada: ${room.name} (${room.playlist.length} faixa(s))`);
  }
}

function currentItem(room) {
  return room.playlist[room.index] || null;
}

function currentPosition(room) {
  const item = currentItem(room);
  let position = Number(room.position) || 0;
  if (room.playing) position += (Date.now() - room.updatedAt) / 1000;
  if (item && item.duration && item.type !== "radio" && item.type !== "youtube-live") {
    position = Math.min(position, Number(item.duration) || position);
  }
  return Math.max(0, position);
}

function buildState(room) {
  const item = currentItem(room);
  return {
    room: room.name,
    item,
    playlistLength: room.playlist.length,
    index: room.index,
    playing: Boolean(room.playing),
    position: currentPosition(room),
    duration: item && item.duration ? Number(item.duration) : 0,
    mode: room.mode || "playlist",
    broadcaster: room.broadcaster
      ? { socketId: room.broadcaster, name: room.broadcasterName || "DJ" }
      : null,
    serverTime: Date.now()
  };
}

function broadcastState(room) {
  io.to(room.name).emit("state", buildState(room));
}

function broadcastPlaylist(room) {
  io.to(room.name).emit("playlist", room.playlist);
}

let roomsBroadcastTimer = null;
function broadcastRooms() {
  if (roomsBroadcastTimer) return;
  roomsBroadcastTimer = setTimeout(() => {
    roomsBroadcastTimer = null;
    io.emit("rooms", listRooms());
  }, 200);
}

function roomSummary(room) {
  const item = currentItem(room);
  return {
    name: room.name,
    description: room.meta.description || "",
    theme: room.meta.theme || DEFAULT_THEME,
    users: room.users.size,
    playlist: room.playlist.length,
    now: item ? item.title || item.url : null,
    nowType: item ? item.type : null,
    playing: Boolean(room.playing),
    mode: room.mode || "playlist",
    broadcaster: room.broadcasterName || null,
    createdAt: room.meta.createdAt
  };
}

function listRooms() {
  return Object.values(rooms)
    .map(roomSummary)
    .sort((a, b) => b.users - a.users || b.playlist - a.playlist || a.name.localeCompare(b.name));
}

function userList(room) {
  const grouped = new Map();
  for (const user of room.users.values()) {
    if (!grouped.has(user.username)) {
      grouped.set(user.username, {
        username: user.username,
        color: user.color,
        connections: 0
      });
    }
    grouped.get(user.username).connections++;
  }
  return Array.from(grouped.values());
}

function pushMessage(room, message) {
  room.messages.push(message);
  if (room.messages.length > 120) room.messages.shift();
}

function systemMessage(room, text, emoji) {
  const msg = {
    username: "🤖 SISTEMA",
    message: text,
    emoji: emoji || "💬",
    timestamp: new Date().toISOString(),
    isSystem: true
  };
  pushMessage(room, msg);
  io.to(room.name).emit("newMessage", msg);
}

function setPlaying(room, playing) {
  room.position = currentPosition(room);
  room.playing = Boolean(playing);
  room.updatedAt = Date.now();
  broadcastState(room);
  broadcastRooms();
}

function setTrack(room, index, playing) {
  if (!room.playlist.length) {
    room.index = 0;
    room.playing = false;
    room.position = 0;
    room.updatedAt = Date.now();
    broadcastState(room);
    return;
  }
  room.index = clamp(index, 0, room.playlist.length - 1);
  room.position = 0;
  room.updatedAt = Date.now();
  room.playing = playing !== false;
  broadcastPlaylist(room);
  broadcastState(room);
  broadcastRooms();
}

function nextTrack(room, auto) {
  if (!room.playlist.length) return;
  if (room.index < room.playlist.length - 1) {
    setTrack(room, room.index + 1, true);
  } else if (!auto) {
    setTrack(room, 0, true);
  } else {
    room.index = room.playlist.length - 1;
    room.position = 0;
    room.playing = false;
    room.updatedAt = Date.now();
    broadcastState(room);
    broadcastRooms();
  }
}

function prevTrack(room) {
  if (!room.playlist.length) return;
  setTrack(room, room.index > 0 ? room.index - 1 : 0, true);
}

// ===== RESOLUÇÃO DE MÍDIA (ADDONS + YOUTUBE CORE) =====
async function resolveMedia(input, options) {
  const raw = String(input || "").trim();
  if (!raw) return null;

  for (const resolver of mediaResolvers) {
    try {
      const media = await resolver.resolve(raw, options || {});
      if (media) {
        return Object.assign(
          {
            type: "link",
            url: raw,
            title: (options && options.title) || raw,
            addedAt: new Date().toISOString()
          },
          media,
          { uid: media.uid || uid() }
        );
      }
    } catch (err) {
      console.warn(`⚠ Resolver ${resolver.id || "?"} falhou: ${err.message}`);
    }
  }

  const videoId = extractYouTubeID(raw);
  if (videoId) {
    const live = /\/live\//i.test(raw) || /live=1/i.test(raw);
    return {
      type: "youtube",
      url: raw,
      videoId,
      title: (options && options.title) || (live ? "YouTube Live" : "YouTube"),
      live,
      uid: uid(),
      addedAt: new Date().toISOString()
    };
  }

  return null;
}

// ===== FILA DE APROVAÇÃO DE MÚSICA =====
const approvalQueue = [];
let approving = false;

function processApprovalQueue() {
  if (approving || approvalQueue.length === 0) return;

  approving = true;
  const request = approvalQueue.shift();
  const { socket, room, media, user } = request;

  if (AUTO_APPROVE) {
    approveMusic(request, true);
    approving = false;
    setImmediate(processApprovalQueue);
    return;
  }

  if (!rl) {
    approveMusic(request, false);
    approving = false;
    setImmediate(processApprovalQueue);
    return;
  }

  const label = media.title || media.url;
  rl.question(`\n🎵 [${room}] ${user} pediu: ${label}\nAprovar? (s/n): `, (answer) => {
    approveMusic(request, answer.toLowerCase() === "s");
    approving = false;
    processApprovalQueue();
  });
}

function approveMusic(request, approved) {
  const { socket, room: roomName, media, user } = request;
  if (!approved) {
    if (socket && socket.connected) socket.emit("addResult", { ok: false, reason: "recusada" });
    console.log("❌ Música recusada");
    return;
  }

  const room = ensureRoom(roomName);
  const item = normalizePlaylistItem(
    Object.assign({}, media, {
      uid: media.uid || uid(),
      addedBy: user,
      addedAt: media.addedAt || new Date().toISOString()
    })
  );

  room.playlist.push(item);
  savePlaylist(room);

  db.run(
    `INSERT INTO music (url, videoId, title, addedBy) VALUES (?, ?, ?, ?)`,
    [item.url, item.videoId || item.spotifyId || item.uid, item.title || item.url, user],
    (err) => {
      if (err) console.error("Erro ao salvar no DB:", err.message);
    }
  );

  const shouldStart = room.playlist.length === 1 && !room.playing;
  if (shouldStart) {
    room.index = 0;
    room.playing = true;
    room.position = 0;
    room.updatedAt = Date.now();
  }

  broadcastPlaylist(room);
  broadcastState(room);
  broadcastRooms();

  if (socket && socket.connected) socket.emit("addResult", { ok: true, item });
  console.log(`✅ Música aprovada [${room.name}]: ${item.title}`);
}

// ===== FILAS DE APROVAÇÃO DE USUÁRIO/ADMIN =====
const userApprovalQueue = [];
let userApproving = false;

function grantUser(socket, username) {
  db.run(`INSERT OR REPLACE INTO users (username, approved) VALUES (?, 1)`, [username]);
  if (socket.connected) socket.emit("permissionGranted", { auto: false });
  console.log(`✅ Usuário '${username}' aprovado`);
}

function denyUser(socket) {
  if (socket.connected) socket.emit("permissionDenied");
  console.log("❌ Usuário negado");
}

function processUserApprovalQueue() {
  if (userApproving || userApprovalQueue.length === 0) return;

  userApproving = true;
  const request = userApprovalQueue.shift();
  const { socket, username, room } = request;

  if (!socket.connected) {
    userApproving = false;
    setImmediate(processUserApprovalQueue);
    return;
  }

  if (AUTO_APPROVE || !rl) {
    grantUser(socket, username);
    userApproving = false;
    setImmediate(processUserApprovalQueue);
    return;
  }

  rl.question(`\n👤 [${room}] ${username} quer entrar. Aprovar? (s/n): `, (answer) => {
    if (answer.toLowerCase() === "s") grantUser(socket, username);
    else denyUser(socket);
    userApproving = false;
    processUserApprovalQueue();
  });
}

const adminApprovalQueue = [];
let adminApproving = false;

function grantAdmin(socket) {
  db.run(`INSERT OR REPLACE INTO admin_access (socketId, approved) VALUES (?, 1)`, [socket.id]);
  if (socket.connected) socket.emit("adminPermissionGranted", { auto: false });
  console.log(`✅ Acesso Admin aprovado: ${socket.id}`);
}

function denyAdmin(socket) {
  if (socket.connected) socket.emit("adminPermissionDenied");
  console.log(`❌ Acesso Admin negado: ${socket.id}`);
}

function processAdminApprovalQueue() {
  if (adminApproving || adminApprovalQueue.length === 0) return;

  adminApproving = true;
  const request = adminApprovalQueue.shift();
  const { socket } = request;

  if (!socket.connected) {
    adminApproving = false;
    setImmediate(processAdminApprovalQueue);
    return;
  }

  if (AUTO_APPROVE || !rl) {
    grantAdmin(socket);
    adminApproving = false;
    setImmediate(processAdminApprovalQueue);
    return;
  }

  rl.question(`\n🔐 Alguém quer acessar o Painel Admin. Aprovar? (s/n): `, (answer) => {
    if (answer.toLowerCase() === "s") grantAdmin(socket);
    else denyAdmin(socket);
    adminApproving = false;
    processAdminApprovalQueue();
  });
}

// ===== ADDONS =====
const addonContext = {
  app,
  io,
  db,
  express,
  paths: {
    root: __dirname,
    publicDir: PUBLIC_DIR,
    addonsDir: ADDONS_DIR,
    addonsClientDir: ADDONS_CLIENT_DIR,
    mediaDir: MEDIA_DIR,
    mp3Dir: MP3_DIR,
    playlistDir: PLAYLIST_DIR
  },
  media: {
    register(resolver) {
      if (resolver && typeof resolver.resolve === "function") {
        mediaResolvers.push(resolver);
        console.log(`✓ Fonte de mídia registrada: ${resolver.id || "sem-id"}`);
      }
    }
  },
  getAddons: () => addonRegistry,
  getAddonErrors: () => addonErrors,
  rooms,
  ensureRoom,
  getRoom,
  savePlaylist,
  saveRoomMeta,
  broadcastState,
  broadcastPlaylist,
  broadcastRooms,
  setPlaying,
  setTrack,
  nextTrack,
  prevTrack,
  currentItem,
  currentPosition,
  buildState,
  resolveMedia,
  listRooms,
  uid,
  clamp,
  extractYouTubeID,
  config: instanceConfig,
  log: (...args) => console.log(...args),
  warn: (...args) => console.warn(...args)
};

function loadAddons() {
  if (!fs.existsSync(ADDONS_DIR)) return;

  const files = fs
    .readdirSync(ADDONS_DIR)
    .filter((file) => file.endsWith(".js"))
    .sort();

  for (const file of files) {
    const fullPath = path.join(ADDONS_DIR, file);
    try {
      delete require.cache[require.resolve(fullPath)];
      const mod = require(fullPath);
      const addon = normalizeAddon(mod, file);

      try {
        addon.setup(addonContext);
      } catch (err) {
        addon.status = "error";
        addon.error = err.message;
        addonErrors.push({ file, addon: addon.id, error: err.message, stack: err.stack });
        console.error(`✗ Addon ${file} (setup): ${err.message}`);
      }

      addonRegistry.push(addon);
      console.log(`✓ Addon: ${addon.name} v${addon.version} [${addon.status}]`);
    } catch (err) {
      addonErrors.push({ file, error: err.message, stack: err.stack });
      console.error(`✗ Addon ${file} (load): ${err.message}`);
    }
  }
}

function addonPayload() {
  return {
    addons: addonRegistry.map((addon) => ({
      id: addon.id,
      name: addon.name,
      version: addon.version,
      description: addon.description,
      icon: addon.icon,
      features: addon.features,
      client: addon.client ? `/addons/client/${encodeURIComponent(addon.client)}` : null,
      status: addon.status,
      error: addon.error,
      file: addon.file
    })),
    summary: {
      total: addonRegistry.length,
      ok: addonRegistry.filter((addon) => addon.status === "ok").length,
      errors: addonRegistry.filter((addon) => addon.status === "error").length,
      loadErrors: addonErrors.length
    }
  };
}

// ===== ROTAS =====
app.get("/api/config", (req, res) => {
  res.json({
    name: instanceConfig.name || "ResenJS Pro",
    motto: instanceConfig.motto || "Rádio compartilhada, jam sync e addons",
    defaultRoom: DEFAULT_ROOM,
    defaultTheme: DEFAULT_THEME,
    openAccess: AUTO_APPROVE,
    port: Number(process.env.PORT) || Number(instanceConfig.port) || 3000
  });
});

app.get("/api/rooms", (req, res) => res.json(listRooms()));

app.get("/api/rooms/:name", (req, res) => {
  const room = getRoom(req.params.name);
  if (!room) return res.status(404).json({ error: "Sala não encontrada" });
  res.json({
    room: roomSummary(room),
    playlist: room.playlist,
    state: buildState(room),
    users: userList(room)
  });
});

app.post("/api/rooms", (req, res) => {
  const name = sanitizeRoomName(req.body && req.body.name);
  if (!name) return res.status(400).json({ error: "Nome inválido" });

  if (rooms[name]) {
    return res.json({ ok: true, created: false, room: roomSummary(rooms[name]) });
  }

  const room = ensureRoom(name, {
    description: String((req.body && req.body.description) || "").slice(0, 160),
    theme: String((req.body && req.body.theme) || DEFAULT_THEME).slice(0, 60),
    createdAt: new Date().toISOString()
  });

  saveRoomMeta(room);
  broadcastRooms();
  res.status(201).json({ ok: true, created: true, room: roomSummary(room) });
});

app.get("/api/addons", (req, res) => res.json(addonPayload()));

function readPartyMap() {
  if (!fs.existsSync(PARTYMAP_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(PARTYMAP_PATH, "utf8"));
  } catch (err) {
    console.warn("⚠ partymap.ppl inválido:", err.message);
    return null;
  }
}

app.get("/api/partymap", (req, res) => {
  const map = readPartyMap();
  if (!map) return res.status(404).json({ error: "partymap.ppl não encontrado ou inválido" });
  res.json(map);
});

app.get("/api/vera", (req, res) => {
  if (!fs.existsSync(VERA_PATH)) return res.status(404).type("text/plain").send("vera.xml não encontrado");
  res.type("application/xml").send(fs.readFileSync(VERA_PATH, "utf8"));
});

app.post("/api/partymap/apply", (req, res) => {
  const map = readPartyMap();
  if (!map || !Array.isArray(map.map)) {
    return res.status(400).json({ error: "partymap.ppl inválido" });
  }

  const created = [];
  for (const entry of map.map) {
    const name = sanitizeRoomName(entry.room || entry.title);
    if (!name) continue;
    const existed = Boolean(rooms[name]);
    const room = ensureRoom(name, {
      description: String(entry.description || entry.title || "").slice(0, 160),
      theme: String(entry.skin || entry.theme || DEFAULT_THEME).slice(0, 60)
    });
    saveRoomMeta(room);
    created.push({ name, existed });
  }

  broadcastRooms();
  res.json({ ok: true, created, rooms: listRooms() });
});

app.get("/api/music", (req, res) => {
  db.all(`SELECT * FROM music ORDER BY id DESC`, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.delete("/api/music/:id", (req, res) => {
  db.run(`DELETE FROM music WHERE id = ?`, [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true, deleted: this.changes });
  });
});

app.put("/api/music/:id", (req, res) => {
  const { title, url } = req.body || {};
  db.run(
    `UPDATE music SET title = ?, url = ? WHERE id = ?`,
    [title, url, req.params.id],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, updated: this.changes });
    }
  );
});

app.get("/api/stats", (req, res) => {
  db.get(`SELECT COUNT(*) AS total FROM music`, (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({
      music: row ? row.total : 0,
      rooms: Object.keys(rooms).length,
      online: Object.values(rooms).reduce((sum, room) => sum + room.users.size, 0),
      addons: addonPayload().summary
    });
  });
});

app.get("/health", (req, res) => res.json({ ok: true, uptime: process.uptime() }));

// ===== SOCKET.IO =====
function socketRoom(socket, payload) {
  const requested =
    typeof payload === "string"
      ? payload
      : payload && payload.room
        ? payload.room
        : socket.data.room;
  const name = sanitizeRoomName(requested);
  const room = rooms[name];
  if (!room) return null;
  if (socket.data.rooms && !socket.data.rooms.has(name)) return null;
  return room;
}

function leaveRoom(socket, roomName) {
  const room = rooms[roomName];
  if (!room) return;

  if (room.broadcaster === socket.id) {
    room.broadcaster = null;
    room.broadcasterName = null;
    room.mode = "playlist";
    io.to(room.name).emit("capture:stopped", { socketId: socket.id });
    broadcastState(room);
  }

  const user = room.users.get(socket.id);
  room.users.delete(socket.id);
  socket.leave(room.name);

  if (user) {
    systemMessage(room, `${user.username} saiu da sala`, "👋");
    io.to(room.name).emit("userList", userList(room));
    console.log(`👋 ${user.username} saiu de ${room.name}`);
  }

  if (socket.data.rooms) socket.data.rooms.delete(room.name);
  if (socket.data.room === room.name) socket.data.room = null;
  broadcastRooms();
}

io.on("connection", (socket) => {
  console.log(`\n🔌 Cliente conectado: ${socket.id}`);
  socket.data.rooms = new Set();

  socket.on("requestPermission", ({ user, room } = {}) => {
    const username = cleanUsername(user);
    const roomName = sanitizeRoomName(room || DEFAULT_ROOM);
    socket.data.username = username;
    socket.data.requestedRoom = roomName;

    if (AUTO_APPROVE) {
      socket.emit("permissionGranted", { auto: true });
      return;
    }

    db.get(
      `SELECT * FROM users WHERE username = ? AND approved = 1`,
      [username],
      (err, row) => {
        if (row) socket.emit("permissionGranted", { auto: true });
        else {
          userApprovalQueue.push({ socket, username, room: roomName });
          processUserApprovalQueue();
        }
      }
    );
  });

  socket.on("requestAdminPermission", () => {
    if (AUTO_APPROVE) {
      socket.emit("adminPermissionGranted", { auto: true });
      return;
    }

    db.get(
      `SELECT * FROM admin_access WHERE socketId = ? AND approved = 1`,
      [socket.id],
      (err, row) => {
        if (row) socket.emit("adminPermissionGranted", { auto: true });
        else {
          adminApprovalQueue.push({ socket });
          processAdminApprovalQueue();
        }
      }
    );
  });

  socket.on("join", (roomArg, usernameArg) => {
    const roomName = sanitizeRoomName(roomArg || socket.data.requestedRoom || DEFAULT_ROOM);
    const username = cleanUsername(usernameArg || socket.data.username);
    const room = ensureRoom(roomName);

    for (const oldRoom of Array.from(socket.data.rooms || [])) {
      if (oldRoom !== roomName) leaveRoom(socket, oldRoom);
    }

    socket.join(roomName);
    socket.data.rooms.add(roomName);
    socket.data.room = roomName;
    socket.data.username = username;

    const color = colorFor(username);
    socket.data.color = color;

    room.users.set(socket.id, {
      socketId: socket.id,
      username,
      color,
      joinedAt: new Date().toISOString()
    });

    socket.emit("joined", {
      room: roomName,
      user: username,
      color,
      openAccess: AUTO_APPROVE,
      theme: room.meta.theme || DEFAULT_THEME
    });
    socket.emit("chatHistory", room.messages);
    socket.emit("playlist", room.playlist);
    socket.emit("state", buildState(room));
    socket.emit("rooms", listRooms());

    io.to(roomName).emit("userList", userList(room));
    systemMessage(room, `${username} entrou na sala`, "👋");
    broadcastRooms();

    console.log(`✓ ${username} entrou na sala: ${roomName}`);
  });

  socket.on("add", async (payload = {}) => {
    const room = socketRoom(socket, payload);
    if (!room) return socket.emit("addResult", { ok: false, reason: "Sala inválida" });

    const input = payload.input || payload.url;
    const user = socket.data.username || cleanUsername(payload.user);

    let media = null;
    try {
      media = await resolveMedia(input, { title: payload.title, user });
    } catch (err) {
      console.error("Erro ao resolver mídia:", err.message);
    }

    if (!media) {
      return socket.emit("addResult", {
        ok: false,
        reason: "Link não reconhecido. Use YouTube, Live, Spotify, MP3 ou rádio."
      });
    }

    approvalQueue.push({ socket, room: room.name, media, user });
    processApprovalQueue();
    console.log(`[FILA] ${user} pediu: ${media.title || media.url}`);
  });

  socket.on("remove", (payload = {}) => {
    const room = socketRoom(socket, payload);
    if (!room) return;
    const index = Number(payload.index);
    if (!Number.isInteger(index) || index < 0 || index >= room.playlist.length) return;

    room.playlist.splice(index, 1);
    if (room.index >= room.playlist.length) {
      room.index = Math.max(0, room.playlist.length - 1);
      room.position = 0;
      room.updatedAt = Date.now();
    }
    if (!room.playlist.length) {
      room.playing = false;
      room.position = 0;
    }

    savePlaylist(room);
    broadcastPlaylist(room);
    broadcastState(room);
    broadcastRooms();
  });

  socket.on("playIndex", (payload = {}) => {
    const room = socketRoom(socket, payload);
    if (!room) return;
    const index = Number(payload.index);
    if (!Number.isInteger(index) || index < 0 || index >= room.playlist.length) return;
    setTrack(room, index, true);
  });

  socket.on("play", (payload) => {
    const room = socketRoom(socket, payload);
    if (!room || !room.playlist.length) return;
    setPlaying(room, true);
  });

  socket.on("pause", (payload) => {
    const room = socketRoom(socket, payload);
    if (!room) return;
    setPlaying(room, false);
  });

  socket.on("next", (payload) => {
    const room = socketRoom(socket, payload);
    if (!room) return;
    nextTrack(room, false);
  });

  socket.on("prev", (payload) => {
    const room = socketRoom(socket, payload);
    if (!room) return;
    prevTrack(room);
  });

  socket.on("seek", (payload = {}) => {
    const room = socketRoom(socket, payload);
    if (!room) return;
    const position = clamp(payload.position, 0, 24 * 60 * 60);
    room.position = position;
    room.updatedAt = Date.now();
    broadcastState(room);
  });

  socket.on("ended", (payload = {}) => {
    const room = socketRoom(socket, payload);
    if (!room) return;
    const item = currentItem(room);
    if (item && payload.uid && item.uid !== payload.uid) return;
    nextTrack(room, true);
  });

  socket.on("chatMessage", (payload = {}) => {
    const room = socketRoom(socket, payload);
    if (!room) return;
    if (!room.users.has(socket.id)) return;

    const text = String(payload.message || "").trim().slice(0, 500);
    if (!text) return;

    const user = room.users.get(socket.id);
    const msg = {
      username: user.username,
      message: text,
      emoji: cleanEmoji(payload.emoji),
      color: user.color,
      timestamp: new Date().toISOString()
    };

    pushMessage(room, msg);
    io.to(room.name).emit("newMessage", msg);
    console.log(`💬 [${room.name}] ${user.username}: ${text}`);
  });

  socket.on("createRoom", (payload = {}) => {
    const name = sanitizeRoomName(payload.name);
    let room = rooms[name];
    if (!room) {
      room = ensureRoom(name, {
        description: String(payload.description || "").slice(0, 160),
        theme: String(payload.theme || DEFAULT_THEME).slice(0, 60),
        createdAt: new Date().toISOString()
      });
      saveRoomMeta(room);
      broadcastRooms();
    }
    socket.emit("roomCreated", { ok: true, room: roomSummary(room) });
  });

  socket.on("disconnect", () => {
    for (const roomName of Array.from(socket.data.rooms || [])) {
      leaveRoom(socket, roomName);
    }
    console.log(`🔌 Cliente desconectado: ${socket.id}`);
  });
});

// ===== JAM SYNC (estado autoritativo a cada 5s) =====
const jamTimer = setInterval(() => {
  for (const room of Object.values(rooms)) {
    if (room.users.size > 0) broadcastState(room);
  }
}, 5000);
if (typeof jamTimer.unref === "function") jamTimer.unref();

// ===== REMOVER SALA (CLI) =====
const removeIndex = ARGV.indexOf("remove");
if (removeIndex !== -1) {
  const roomName = sanitizeRoomName(ARGV[removeIndex + 1]);
  if (!roomName) {
    console.log("Uso: node Resen.js remove <room>");
    process.exit(0);
  }

  const dir = path.join(PLAYLIST_DIR, roomName);
  if (fs.existsSync(dir)) {
    for (const file of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, file));
    fs.rmdirSync(dir);
  }

  console.log(`✓ Sala '${roomName}' removida`);
  process.exit(0);
}

// ===== INICIAR =====
loadRooms();
loadAddons();

const PORT = Number(process.env.PORT) || Number(instanceConfig.port) || 3000;

server.listen(PORT, () => {
  console.log("\n🚀 ResenJS Pro rodando");
  console.log(`   Local:    http://localhost:${PORT}`);
  console.log(`   Perfil:   ${instanceConfig.name || "padrão"}`);
  console.log(`   Sala:     ${DEFAULT_ROOM}`);
  console.log(`   Skin:     ${DEFAULT_THEME}`);
  console.log(`   Acesso:   ${AUTO_APPROVE ? "aberto (sem aprovação)" : "com aprovação no console"}`);
  console.log(`   Addons:   ${addonRegistry.length} carregado(s)`);
  console.log(`   Database: ${DB_PATH}\n`);
});
