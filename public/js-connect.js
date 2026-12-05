/*
 * js-connect.js — ResenJS JavaScript Connect SDK
 * Conecte qualquer outro site à sala do ResenJS.
 *
 * <script src="http://localhost:3015/socket.io/socket.io.js"></script>
 * <script src="http://localhost:3015/js-connect.js"></script>
 * <script>
 *   const resen = new ResenConnect({ server: "http://localhost:3015", room: "party", user: "Meu Site" });
 *   resen.on("state", (state) => console.log(state.item && state.item.title));
 *   resen.connect();
 *   resen.add("https://www.youtube.com/watch?v=...");
 *   resen.chat("Salve!");
 * </script>
 */
(function (global) {
  "use strict";

  function loadSocketIO(server) {
    if (global.io) return Promise.resolve(global.io);
    if (global.__resenSocketIOPromise) return global.__resenSocketIOPromise;

    global.__resenSocketIOPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `${server.replace(/\/$/, "")}/socket.io/socket.io.js`;
      script.async = true;
      script.onload = () => (global.io ? resolve(global.io) : reject(new Error("socket.io não carregou")));
      script.onerror = () => reject(new Error(`Falha ao carregar ${script.src}`));
      document.head.appendChild(script);
    });
    return global.__resenSocketIOPromise;
  }

  class ResenConnect extends EventTarget {
    constructor(options) {
      super();
      const opts = options || {};
      this.server = (opts.server || global.location.origin).replace(/\/$/, "");
      this.room = opts.room || "party";
      this.user = opts.user || "Site Externo";
      this.socket = null;
      this.connected = false;
      this.state = null;
      this.playlist = [];
      this.rooms = [];
      this.users = [];
      this._autoConnect = opts.autoConnect !== false;
      this._permission = false;
      if (this._autoConnect) this.connect();
    }

    on(event, handler) {
      this.addEventListener(event, (nativeEvent) => handler(nativeEvent.detail));
      return this;
    }

    off(event, handler) {
      this.removeEventListener(event, handler);
      return this;
    }

    _emit(event, detail) {
      this.dispatchEvent(new CustomEvent(event, { detail }));
    }

    connect() {
      if (this.socket) return this;
      loadSocketIO(this.server)
        .then((io) => {
          this.socket = io(this.server, { transports: ["websocket", "polling"] });

          this.socket.on("connect", () => {
            this.connected = true;
            this._emit("connect", { id: this.socket.id });
            this.socket.emit("requestPermission", { user: this.user, room: this.room });
          });
          this.socket.on("disconnect", (reason) => {
            this.connected = false;
            this._emit("disconnect", reason);
          });
          this.socket.on("connect_error", (err) => this._emit("error", err));

          this.socket.on("permissionGranted", () => {
            this._permission = true;
            this.socket.emit("join", this.room, this.user);
          });
          this.socket.on("permissionDenied", () => this._emit("denied", {}));

          this.socket.on("joined", (payload) => {
            this.room = payload.room;
            this.user = payload.user;
            this._emit("joined", payload);
          });

          this.socket.on("state", (state) => {
            this.state = state;
            this._emit("state", state);
          });
          this.socket.on("playlist", (playlist) => {
            this.playlist = playlist || [];
            this._emit("playlist", this.playlist);
          });
          this.socket.on("rooms", (rooms) => {
            this.rooms = rooms || [];
            this._emit("rooms", this.rooms);
          });
          this.socket.on("userList", (users) => {
            this.users = users || [];
            this._emit("users", this.users);
          });
          this.socket.on("chatHistory", (messages) => this._emit("chatHistory", messages));
          this.socket.on("newMessage", (message) => this._emit("message", message));
          this.socket.on("addResult", (result) => this._emit("addResult", result));
          this.socket.on("capture:live", (payload) => this._emit("capture", payload));
          this.socket.on("capture:stopped", (payload) => this._emit("captureStopped", payload));
          this.socket.on("mixxx:state", (state) => this._emit("mixxx", state));
          this.socket.on("roomCreated", (room) => this._emit("roomCreated", room));
        })
        .catch((err) => this._emit("error", err));

      return this;
    }

    join(room, user) {
      if (room) this.room = room;
      if (user) this.user = user;
      if (!this.socket) return this.connect();
      if (this._permission) this.socket.emit("join", this.room, this.user);
      else this.socket.emit("requestPermission", { user: this.user, room: this.room });
      return this;
    }

    add(input, title) {
      if (!this.socket) return this;
      this.socket.emit("add", { room: this.room, input, title, user: this.user });
      return this;
    }

    remove(index) {
      if (!this.socket) return this;
      this.socket.emit("remove", { room: this.room, index });
      return this;
    }

    play() {
      if (this.socket) this.socket.emit("play", { room: this.room });
      return this;
    }

    pause() {
      if (this.socket) this.socket.emit("pause", { room: this.room });
      return this;
    }

    next() {
      if (this.socket) this.socket.emit("next", { room: this.room });
      return this;
    }

    prev() {
      if (this.socket) this.socket.emit("prev", { room: this.room });
      return this;
    }

    seek(position) {
      if (this.socket) this.socket.emit("seek", { room: this.room, position: Number(position) || 0 });
      return this;
    }

    playIndex(index) {
      if (this.socket) this.socket.emit("playIndex", { room: this.room, index });
      return this;
    }

    chat(message, emoji) {
      if (!this.socket) return this;
      this.socket.emit("chatMessage", {
        room: this.room,
        message: String(message || ""),
        emoji: emoji || "💬"
      });
      return this;
    }

    createRoom(name, description, theme) {
      if (!this.socket) return this;
      this.socket.emit("createRoom", { name, description, theme });
      return this;
    }

    nowPlaying() {
      return this.state && this.state.item ? this.state.item : null;
    }

    disconnect() {
      if (this.socket) this.socket.disconnect();
      this.socket = null;
      this.connected = false;
      return this;
    }
  }

  global.ResenConnect = ResenConnect;
  if (typeof module !== "undefined" && module.exports) module.exports = ResenConnect;
})(typeof window !== "undefined" ? window : globalThis);
