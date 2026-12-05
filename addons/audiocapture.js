// addons/audiocapture.js — captura de áudio do PC e transmissão WebRTC para a sala
module.exports = {
  id: "audiocapture",
  name: "Captura de Áudio do PC",
  version: "1.1.0",
  icon: "🎙️",
  description: "Capture o áudio do computador/Mixxx e transmita ao vivo para a sala via WebRTC.",
  features: ["captura", "audio do pc", "webrtc", "mixxx", "ao vivo"],
  client: "audiocapture.js",

  setup(ctx) {
    function clearBroadcast(room, socketId, notify) {
      if (!room || room.broadcaster !== socketId) return false;
      room.broadcaster = null;
      room.broadcasterName = null;
      room.mode = "playlist";
      if (notify !== false) {
        ctx.io.to(room.name).emit("capture:stopped", { socketId });
      }
      ctx.broadcastState(room);
      return true;
    }

    function relay(socket, { to, room } = {}, event, payload) {
      if (!to) return;
      const target = ctx.io.sockets.sockets.get(to);
      if (!target) return;
      const roomName = typeof room === "string" ? room : null;
      if (roomName && (!socket.rooms.has(roomName) || !target.rooms.has(roomName))) return;
      target.emit(event, payload);
    }

    ctx.app.get("/api/capture/info", (req, res) => {
      res.json({
        transport: "webrtc",
        secureContextRequired: true,
        hint: "No Chrome/Edge marque 'Compartilhar áudio do computador'."
      });
    });

    ctx.io.on("connection", (socket) => {
      socket.on("capture:start", ({ room } = {}) => {
        const r = ctx.getRoom(room);
        if (!r || !socket.data.rooms || !socket.data.rooms.has(r.name)) return;

        if (r.broadcaster && r.broadcaster !== socket.id) {
          return socket.emit("capture:error", { message: "Já existe um DJ transmitindo nesta sala." });
        }

        r.broadcaster = socket.id;
        r.broadcasterName = socket.data.username || "DJ";
        r.mode = "capture";
        ctx.io.to(r.name).emit("capture:live", {
          socketId: socket.id,
          name: r.broadcasterName
        });
        ctx.broadcastState(r);
        ctx.log(`🎙️ ${r.broadcasterName} está transmitindo áudio do PC em ${r.name}`);
      });

      socket.on("capture:stop", ({ room } = {}) => {
        const r = ctx.getRoom(room);
        if (!r) return;
        clearBroadcast(r, socket.id, true);
      });

      socket.on("webrtc:request", (payload = {}) => {
        const r = ctx.getRoom(payload.room);
        if (!r || !socket.data.rooms || !socket.data.rooms.has(r.name)) return;
        // o listener pede para o broadcaster criar a oferta
        relay(
          socket,
          { to: r.broadcaster, room: r.name },
          "webrtc:request",
          { from: socket.id, room: r.name }
        );
      });

      socket.on("webrtc:offer", (payload = {}) => {
        const r = ctx.getRoom(payload.room);
        if (!r || !socket.data.rooms || !socket.data.rooms.has(r.name)) return;
        relay(socket, { to: payload.to, room: r.name }, "webrtc:offer", {
          from: socket.id,
          room: r.name,
          sdp: payload.sdp
        });
      });

      socket.on("webrtc:answer", (payload = {}) => {
        const r = ctx.getRoom(payload.room);
        if (!r || !socket.data.rooms || !socket.data.rooms.has(r.name)) return;
        relay(socket, { to: payload.to, room: r.name }, "webrtc:answer", {
          from: socket.id,
          room: r.name,
          sdp: payload.sdp
        });
      });

      socket.on("webrtc:ice", (payload = {}) => {
        const r = ctx.getRoom(payload.room);
        if (!r || !socket.data.rooms || !socket.data.rooms.has(r.name)) return;
        relay(socket, { to: payload.to, room: r.name }, "webrtc:ice", {
          from: socket.id,
          room: r.name,
          candidate: payload.candidate
        });
      });

      socket.on("webrtc:stop", (payload = {}) => {
        const r = ctx.getRoom(payload.room);
        if (!r || !socket.data.rooms || !socket.data.rooms.has(r.name)) return;
        relay(socket, { to: payload.to, room: r.name }, "webrtc:stop", {
          from: socket.id,
          room: r.name
        });
      });
    });
  }
};
