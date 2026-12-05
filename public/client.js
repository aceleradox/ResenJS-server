// client.js — ResenJS Pro
// Player multi-fonte, salas, jam sync, skins, neon no ritmo e API de addons.
(function () {
  "use strict";

  const App = {
    version: "2.0.0",
    socket: null,
    config: {},
    room: null,
    user: null,
    color: "#ff1e44",
    rooms: [],
    state: null,
    stateAt: 0,
    playlist: [],
    themes: [],
    theme: localStorage.getItem("resen.theme") || "default",
    userPickedTheme: localStorage.getItem("resen.themePicked") === "1",
    addonDefs: [],
    addonMounts: new Map(),
    addonRoots: new Map(),
    clientAddons: new Map(),
    bpm: 128,
    beat: 0,
    analyser: null,
    audioCtx: null,
    eqNodes: null,
    capture: {
      stream: null,
      broadcaster: false,
      pcs: new Map(),
      listenerPc: null,
      listenerActive: false
    },
    yt: { player: null, ready: false, apiLoading: false, videoId: null, lastPlaying: null },
    audio: { currentUrl: null, lastDurationUid: null },
    spotify: { api: null, controller: null, ready: false, uri: null, lastPlaying: null, lastPosition: null },
    flags: { draggingProgress: false, unlocked: false, seeking: false }
  };

  const $ = (id) => document.getElementById(id);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, Number(value) || 0));
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return `${min}:${String(sec).padStart(2, "0")}`;
  }

  function typeLabel(type) {
    return (
      {
        youtube: "YouTube",
        "youtube-live": "Live",
        mp3: "MP3",
        spotify: "Spotify",
        radio: "Rádio",
        capture: "Captura",
        link: "Link"
      }[type] || type || "Mídia"
    );
  }

  async function fetchJSON(url, options) {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    return data;
  }

  let toastTimer = null;
  function toast(message, ms) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), ms || 3200);
    if (App.socket && App.socket.connected) {
      try {
        App.socket.emit("ninfa:clientLog", {
          text: `INFO ${message}`,
          source: "ui-toast",
          room: App.room
        });
      } catch (_) {}
    }
  }

  function setHint(id, text, isError) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || "";
    el.style.color = isError ? "var(--danger)" : "";
  }

  function absoluteURL(url) {
    if (!url) return "";
    try {
      return new URL(url, location.href).href;
    } catch (_) {
      return url;
    }
  }

  function sameOrigin(url) {
    try {
      return new URL(url, location.href).origin === location.origin;
    } catch (_) {
      return false;
    }
  }

  // ================================================================
  // TEMA / SKIN
  // ================================================================

  async function loadThemes() {
    try {
      const data = await fetchJSON("/api/themes");
      App.themes = Array.isArray(data.themes) ? data.themes : [];
    } catch (_) {
      App.themes = [
        { id: "default", name: "Standard (padrão)", file: null, colors: ["#ff1e44", "#ff6b00"] },
        { id: "baile-funk", name: "Baile Funk", file: "/skin/baile-funk.css" },
        { id: "frevo", name: "Frevo", file: "/skin/frevo.css" },
        { id: "desande-automotivo", name: "Desande Automotivo", file: "/skin/desande-automotivo.css" },
        { id: "ritmo-dos-fluxo", name: "Ritmo dos Fluxo", file: "/skin/ritmo-dos-fluxo.css" },
        { id: "baile-noturno", name: "Baile Noturno", file: "/skin/baile-noturno.css" },
        { id: "festa-de-15-anos", name: "Festa de 15 Anos", file: "/skin/festa-de-15-anos.css" }
      ];
    }

    if (!App.themes.some((theme) => theme.id === App.theme)) App.theme = "default";

    for (const select of [$("join-theme"), $("theme-select")]) {
      if (!select) continue;
      select.innerHTML = "";
      for (const theme of App.themes) {
        const option = document.createElement("option");
        option.value = theme.id;
        option.textContent = theme.name;
        select.appendChild(option);
      }
      select.value = App.theme;
    }

    applyTheme(App.theme, true);
  }

  function applyTheme(id, silent) {
    const theme = App.themes.find((item) => item.id === id) || App.themes[0] || {
      id: "default",
      file: null
    };

    App.theme = theme.id;
    document.documentElement.dataset.theme = theme.id;
    localStorage.setItem("resen.theme", theme.id);

    const link = $("theme-link");
    if (link) {
      if (theme.file) {
        link.href = `${theme.file}?v=${encodeURIComponent(theme.id)}`;
        link.disabled = false;
      } else {
        link.href = "";
        link.disabled = true;
      }
    }

    const joinSelect = $("join-theme");
    const topSelect = $("theme-select");
    if (joinSelect) joinSelect.value = theme.id;
    if (topSelect) topSelect.value = theme.id;

    if (App.socket && App.room) {
      try {
        App.socket.emit("ninfa:clientLog", {
          text: `INFO skin aplicada: ${theme.id}`,
          source: "theme",
          room: App.room
        });
      } catch (_) {}
    }

    if (!silent) toast(`Skin: ${theme.name}`);
  }

  function pickTheme(id) {
    App.userPickedTheme = true;
    localStorage.setItem("resen.themePicked", "1");
    applyTheme(id);
  }

  // ================================================================
  // SALAS
  // ================================================================

  function renderRooms() {
    const list = $("room-list");
    if (!list) return;
    list.innerHTML = "";

    if (!App.rooms.length) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Nenhuma sala ainda. Crie a primeira!";
      list.appendChild(empty);
      return;
    }

    const datalist = $("room-suggestions");
    if (datalist) {
      datalist.innerHTML = "";
      for (const room of App.rooms) {
        const option = document.createElement("option");
        option.value = room.name;
        datalist.appendChild(option);
      }
    }

    for (const room of App.rooms) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "room-item";
      button.dataset.room = room.name;

      const dot = document.createElement("span");
      dot.className = "room-dot";
      dot.style.background = room.playing ? "var(--ok)" : "var(--muted)";
      button.appendChild(dot);

      const info = document.createElement("span");
      info.className = "room-info";
      const strong = document.createElement("strong");
      strong.textContent = room.name;
      const small = document.createElement("small");
      small.textContent = room.now
        ? `${room.playing ? "▶" : "⏸"} ${room.now}`
        : room.description || "sala sem fila";
      info.appendChild(strong);
      info.appendChild(small);
      button.appendChild(info);

      const users = document.createElement("span");
      users.className = "room-users";
      users.textContent = `${room.users} 👤`;
      button.appendChild(users);

      button.addEventListener("click", () => {
        const input = $("room");
        if (input) input.value = room.name;
        if (App.socket && App.socket.connected) joinRoom(room.name);
        else toast(`Sala selecionada: ${room.name}`);
      });

      list.appendChild(button);
    }
  }

  async function refreshRooms() {
    try {
      const rooms = await fetchJSON("/api/rooms");
      App.rooms = Array.isArray(rooms) ? rooms : [];
      renderRooms();
    } catch (err) {
      setHint("join-hint", `Não consegui carregar as salas: ${err.message}`, true);
    }
  }

  async function createRoom(name) {
    const status = $("create-room-status");
    if (!name.trim()) return;
    try {
      const data = await fetchJSON("/api/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, theme: App.theme })
      });
      setHint("create-room-status", data.created ? `Sala "${data.room.name}" criada!` : `Sala "${data.room.name}" já existe.`);
      const input = $("new-room-name");
      if (input) input.value = "";
      await refreshRooms();
      const roomInput = $("room");
      if (roomInput) roomInput.value = data.room.name;
    } catch (err) {
      setHint("create-room-status", err.message, true);
    }
  }

  // ================================================================
  // SOCKET / ENTRADA
  // ================================================================

  let permissionGranted = false;
  let pendingJoin = null;

  function connectSocket() {
    if (App.socket) return App.socket;

    App.socket = io({ transports: ["websocket", "polling"] });

    App.socket.on("connect", () => {
      permissionGranted = false;
      if (pendingJoin) {
        App.socket.emit("requestPermission", {
          user: pendingJoin.user,
          room: pendingJoin.room
        });
      }
    });

    App.socket.on("connect_error", (err) => {
      setHint("join-hint", `Conexão falhou: ${err.message}`, true);
      toast("Servidor offline? Confira o Resen.js.");
    });

    App.socket.on("permissionDenied", () => {
      setHint("join-hint", "Acesso negado pelo administrador.", true);
      toast("Acesso negado.");
    });

    App.socket.on("permissionGranted", () => {
      permissionGranted = true;
      if (!pendingJoin) return;
      App.socket.emit("join", pendingJoin.room, pendingJoin.user);
    });

    App.socket.on("joined", (payload) => {
      App.room = payload.room;
      App.user = payload.user;
      App.color = payload.color || App.color;
      pendingJoin = null;

      $("join-screen").classList.add("hidden");
      $("player-screen").classList.remove("hidden");
      $("room-display").textContent = `🏠 ${payload.room}`;
      $("user-display").textContent = `👤 ${payload.user}`;

      if (!App.userPickedTheme && payload.theme) applyTheme(payload.theme, true);

      $("playlist").innerHTML = "";
      $("chat-messages").innerHTML = "";
      App.playlist = [];
      App.state = null;

      loadYouTubeAPI();
      initAudioGraph();
      ensureAudioUnlockHint();

      if (App.socket) {
        App.socket.emit("ninfa:clientLog", {
          text: `INFO entrou na sala ${payload.room} como ${payload.user}`,
          source: "join",
          room: payload.room
        });
      }

      toast(`Entrou em ${payload.room}`, 2200);
    });

    App.socket.on("playlist", (list) => {
      App.playlist = Array.isArray(list) ? list : [];
      renderPlaylist();
    });

    App.socket.on("state", (state) => {
      App.state = state;
      App.stateAt = Date.now();
      applyState(state || {});
    });

    App.socket.on("rooms", (rooms) => {
      App.rooms = Array.isArray(rooms) ? rooms : [];
      renderRooms();
    });

    App.socket.on("userList", (users) => {
      renderUsers(Array.isArray(users) ? users : []);
    });

    App.socket.on("chatHistory", (messages) => {
      const box = $("chat-messages");
      if (!box) return;
      box.innerHTML = "";
      for (const message of messages || []) addChatMessage(message);
      box.scrollTop = box.scrollHeight;
    });

    App.socket.on("newMessage", (message) => {
      addChatMessage(message);
      const box = $("chat-messages");
      if (box) box.scrollTop = box.scrollHeight;
    });

    App.socket.on("addResult", (result) => {
      if (result && result.ok) {
        setHint("add-result", `✓ Adicionado: ${(result.item && result.item.title) || "faixa"}`);
        $("url").value = "";
        toast("Adicionado à fila!");
      } else {
        setHint("add-result", `✗ ${(result && result.reason) || "não foi possível adicionar"}`, true);
      }
    });

    App.socket.on("roomCreated", (data) => {
      if (data && data.room) {
        setHint("create-room-status", `Sala "${data.room.name}" criada!`);
        refreshRooms();
      }
    });

    App.socket.on("capture:live", (payload) => {
      toast(`🔴 ${payload.name || "DJ"} está transmitindo o áudio do PC`);
      if (payload.socketId && payload.socketId !== App.socket.id) requestCaptureStream();
    });

    App.socket.on("capture:stopped", () => {
      stopListeningCapture();
      toast("Transmissão de áudio encerrada");
    });

    App.socket.on("capture:error", (payload) => {
      toast((payload && payload.message) || "Erro na captura");
    });

    App.socket.on("webrtc:request", (payload) => {
      if (App.capture.broadcaster) sendCaptureOffer(payload && payload.from);
    });

    App.socket.on("webrtc:offer", async (payload) => {
      if (!payload || !payload.from) return;
      try {
        const pc = createListenerPeer(payload.from);
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        App.socket.emit("webrtc:answer", {
          room: App.room,
          to: payload.from,
          sdp: pc.localDescription
        });
      } catch (err) {
        console.warn("WebRTC offer:", err);
      }
    });

    App.socket.on("webrtc:answer", async (payload) => {
      if (!payload || !App.capture.pcs.has(payload.from)) return;
      const pc = App.capture.pcs.get(payload.from);
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      } catch (err) {
        console.warn("WebRTC answer:", err);
      }
    });

    App.socket.on("webrtc:ice", async (payload) => {
      if (!payload || !payload.candidate) return;
      const pc = App.capture.pcs.get(payload.from) || App.capture.listenerPc;
      if (!pc || !pc.remoteDescription) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch (_) {}
    });

    App.socket.on("webrtc:stop", (payload) => {
      if (!payload || !payload.from) return;
      const pc = App.capture.pcs.get(payload.from);
      if (pc) {
        pc.close();
        App.capture.pcs.delete(payload.from);
      }
    });

    App.socket.on("mixxx:state", (state) => {
      App.mixxxState = state;
      if (state && state.deck1 && state.deck1.bpm) App.bpm = state.deck1.bpm;
      window.dispatchEvent(new CustomEvent("resen:mixxx", { detail: state }));
    });

    App.socket.on("ninfa:log", (payload) => {
      window.dispatchEvent(new CustomEvent("resen:ninfa", { detail: payload }));
    });

    return App.socket;
  }

  function joinRoom(roomName) {
    const user = (App.user || ($("username") && $("username").value.trim()) || "Convidado").slice(0, 30);
    const room = String(roomName || "").trim() || "party";

    App.user = user;
    pendingJoin = { room, user };

    if (!App.socket) connectSocket();
    else if (permissionGranted) App.socket.emit("join", room, user);
    else App.socket.emit("requestPermission", { user, room });

    if (!$("player-screen").classList.contains("hidden")) {
      $("chat-messages").innerHTML = "";
      $("playlist").innerHTML = "";
      App.state = null;
      App.playlist = [];
    }
  }

  function enterFromForm() {
    const user = $("username").value.trim();
    const room = $("room").value.trim() || App.config.defaultRoom || "party";
    if (!user) {
      setHint("join-hint", "Digite seu nome para entrar.", true);
      $("username").focus();
      return;
    }

    const theme = $("join-theme").value;
    if (theme && theme !== App.theme) {
      App.userPickedTheme = true;
      localStorage.setItem("resen.themePicked", "1");
      applyTheme(theme, true);
    }

    localStorage.setItem("resen.user", user);
    setHint("join-hint", "Conectando...");
    joinRoom(room);
  }

  function leaveRoom() {
    stopCapture(true);
    stopListeningCapture();
    if (App.socket) {
      App.socket.disconnect();
      App.socket = null;
    }
    permissionGranted = false;
    App.room = null;
    App.state = null;
    App.playlist = [];
    $("player-screen").classList.add("hidden");
    $("join-screen").classList.remove("hidden");
    $("playlist").innerHTML = "";
    $("chat-messages").innerHTML = "";
    refreshRooms();
  }

  // ================================================================
  // PLAYLIST / NOW PLAYING / PROGRESSO
  // ================================================================

  function renderPlaylist() {
    const list = $("playlist");
    if (!list) return;
    list.innerHTML = "";

    const count = $("playlist-count");
    if (count) count.textContent = `${App.playlist.length} faixa(s)`;

    if (!App.playlist.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = "Fila vazia. Adicione uma música.";
      list.appendChild(li);
      return;
    }

    App.playlist.forEach((item, index) => {
      const li = document.createElement("li");
      li.className = "playlist-item";
      if (App.state && App.state.index === index) li.classList.add("current");

      const indexEl = document.createElement("span");
      indexEl.className = "playlist-index";
      indexEl.textContent = String(index + 1);
      li.appendChild(indexEl);

      const main = document.createElement("div");
      main.className = "playlist-main";
      const title = document.createElement("div");
      title.className = "playlist-title";
      title.textContent = item.title || item.url || "Faixa";

      const sub = document.createElement("div");
      sub.className = "playlist-sub";
      sub.textContent = `${typeLabel(item.type)} • ${item.addedBy || "?"}${
        item.live ? " • AO VIVO" : ""
      }`;
      main.appendChild(title);
      main.appendChild(sub);
      li.appendChild(main);

      const actions = document.createElement("div");
      actions.className = "playlist-actions";

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "btn ghost";
      playBtn.title = "Tocar esta";
      playBtn.textContent = "▶";
      playBtn.addEventListener("click", () => {
        App.socket.emit("playIndex", { room: App.room, index });
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn ghost";
      removeBtn.title = "Remover";
      removeBtn.textContent = "✕";
      removeBtn.addEventListener("click", () => {
        App.socket.emit("remove", { room: App.room, index });
      });

      actions.appendChild(playBtn);
      actions.appendChild(removeBtn);
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  function showStage(name) {
    for (const id of ["stage-youtube", "stage-audio", "stage-spotify", "stage-capture", "stage-none"]) {
      const el = $(id);
      if (el) el.classList.toggle("hidden", id !== name);
    }
  }

  function updateNow(state) {
    const item = state.item;
    const nowText = $("now-text");
    const nowType = $("now-type");
    const nowMeta = $("now-meta");
    const total = $("time-total");
    const progress = $("progress");

    if (state.mode === "capture" && state.broadcaster) {
      nowText.textContent =
        state.broadcaster.socketId === (App.socket && App.socket.id)
          ? "Você está transmitindo o áudio do PC"
          : `${state.broadcaster.name || "DJ"} está transmitindo o áudio do PC`;
      nowType.textContent = "AO VIVO";
      nowMeta.textContent = "WebRTC • áudio do computador";
      if (total) total.textContent = "AO VIVO";
      if (progress) {
        progress.value = 0;
        progress.disabled = true;
      }
      return;
    }

    if (!item) {
      nowText.textContent = "Nada tocando";
      nowType.textContent = "—";
      nowMeta.textContent = "Adicione uma música para começar";
      if (total) total.textContent = "0:00";
      if (progress) {
        progress.value = 0;
        progress.disabled = false;
      }
      return;
    }

    nowText.textContent = item.title || item.url || "Faixa";
    nowType.textContent = item.live ? "AO VIVO" : typeLabel(item.type);
    nowMeta.textContent = `${typeLabel(item.type)} • por ${item.addedBy || "?"}${
      item.source ? ` • ${item.source}` : ""
    }`;
    if (progress) progress.disabled = Boolean(item.live || item.type === "radio");
    if (total) total.textContent = item.live || item.type === "radio" ? "AO VIVO" : formatTime(item.duration || 0);
  }

  function applyState(state) {
    updateNow(state);
    updateLiveBanner(state);

    const item = state.item;
    if (state.mode === "capture" && state.broadcaster) {
      showStage("stage-capture");
      pauseOtherSources("capture");
      if (state.broadcaster.socketId !== (App.socket && App.socket.id)) requestCaptureStream();
      if (App.capture.broadcaster) updateCaptureHint();
      renderProgress();
      return;
    }

    if (!item) {
      showStage("stage-none");
      pauseOtherSources("none");
      renderProgress();
      return;
    }

    if (item.type === "youtube") {
      showStage("stage-youtube");
      pauseOtherSources("youtube");
      syncYouTube(state);
    } else if (item.type === "spotify") {
      showStage("stage-spotify");
      pauseOtherSources("spotify");
      syncSpotify(state);
    } else if (item.type === "mp3" || item.type === "radio" || item.type === "link") {
      showStage("stage-audio");
      pauseOtherSources("audio");
      syncAudio(state);
    } else {
      showStage("stage-none");
      pauseOtherSources("none");
    }

    renderProgress();
    renderPlaylist();
  }

  function updateLiveBanner(state) {
    const banner = $("live-banner");
    if (!banner) return;
    const live = state.mode === "capture" && state.broadcaster;
    banner.classList.toggle("hidden", !live);
    if (!live) return;
    const self = state.broadcaster.socketId === (App.socket && App.socket.id);
    $("live-text").textContent = self
      ? "você está transmitindo o áudio do PC"
      : `${state.broadcaster.name || "DJ"} está transmitindo o áudio do PC`;
  }

  function estimatedPosition(state) {
    let position = Number(state.position) || 0;
    if (state.playing) position += (Date.now() - App.stateAt) / 1000;
    if (state.duration) position = Math.min(position, state.duration);
    return Math.max(0, position);
  }

  let progressTimer = null;
  function startProgressLoop() {
    if (progressTimer) return;
    progressTimer = setInterval(renderProgress, 500);
  }

  function renderProgress() {
    const state = App.state;
    const current = $("time-current");
    const total = $("time-total");
    const progress = $("progress");
    if (!state || !progress) return;

    const item = state.item;
    const live = !item || item.live || item.type === "radio" || state.mode === "capture";
    if (live) {
      if (current) current.textContent = "0:00";
      if (total) total.textContent = "AO VIVO";
      if (!App.flags.draggingProgress) progress.value = 0;
      progress.disabled = true;
      return;
    }

    let position = estimatedPosition(state);
    if (item.type === "youtube" && App.yt.ready && App.yt.player && App.yt.player.getCurrentTime) {
      try {
        position = App.yt.player.getCurrentTime() || position;
      } catch (_) {}
    } else if ((item.type === "mp3" || item.type === "link") && $("mp3-player")) {
      const audio = $("mp3-player");
      if (!audio.paused && Number.isFinite(audio.currentTime)) position = audio.currentTime;
    }

    const duration = Number(state.duration) || (item && item.duration) || 0;
    if (current) current.textContent = formatTime(position);
    if (total) total.textContent = formatTime(duration);

    if (!App.flags.draggingProgress) {
      progress.disabled = false;
      progress.max = duration || 100;
      progress.value = duration ? clamp((position / duration) * 100, 0, 100) : 0;
    }
  }

  // ================================================================
  // YOUTUBE
  // ================================================================

  function loadYouTubeAPI() {
    if (window.YT && window.YT.Player) {
      initYouTubePlayer();
      return;
    }
    if (App.yt.apiLoading) return;
    App.yt.apiLoading = true;
    if (!window.onYouTubeIframeAPIReady) {
      window.onYouTubeIframeAPIReady = () => initYouTubePlayer();
    }
    if (!$$('script[src*="youtube.com/iframe_api"]').length) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    }
  }

  function initYouTubePlayer() {
    if (App.yt.player) return;
    const mount = $("yt-player");
    if (!mount || !window.YT || !window.YT.Player) return;

    App.yt.player = new window.YT.Player("yt-player", {
      width: "100%",
      height: "100%",
      videoId: "",
      playerVars: { autoplay: 0, controls: 1, rel: 0, playsinline: 1, origin: location.origin },
      events: {
        onReady: () => {
          App.yt.ready = true;
          if (App.state) syncYouTube(App.state);
        },
        onStateChange: (event) => {
          if (event.data === 0) {
            const item = App.state && App.state.item;
            if (item && item.uid && App.socket) {
              App.socket.emit("ended", { room: App.room, uid: item.uid });
            }
          }
        },
        onError: (event) => {
          console.warn("YouTube:", event.data);
          toast("Vídeo do YouTube indisponível ou bloqueado.");
        }
      }
    });
  }

  function syncYouTube(state) {
    const item = state.item;
    if (!item || !item.videoId) return;

    loadYouTubeAPI();
    if (!App.yt.ready) {
      App.yt.pending = { state };
      return;
    }

    const player = App.yt.player;
    if (App.yt.videoId !== item.videoId) {
      App.yt.videoId = item.videoId;
      try {
        player.loadVideoById(item.videoId, Math.max(0, estimatedPosition(state)));
      } catch (_) {}
    }

    if (!state.playing) {
      try {
        player.pauseVideo();
      } catch (_) {}
      App.yt.lastPlaying = false;
      return;
    }

    try {
      const playerState = player.getPlayerState ? player.getPlayerState() : -1;
      if (playerState !== 1) player.playVideo();
    } catch (_) {}

    if (!item.live) {
      try {
        const current = player.getCurrentTime ? player.getCurrentTime() : 0;
        const target = estimatedPosition(state);
        if (Math.abs(current - target) > 3) player.seekTo(target, true);
      } catch (_) {}
    } else {
      try {
        player.playVideo();
      } catch (_) {}
    }

    App.yt.lastPlaying = true;
  }

  // ================================================================
  // ÁUDIO (MP3 / RÁDIO / LINK)
  // ================================================================

  function syncAudio(state) {
    const item = state.item;
    const audio = $("mp3-player");
    if (!audio || !item) return;

    const url = absoluteURL(item.url);
    if (App.audio.currentUrl !== url) {
      App.audio.currentUrl = url;
      audio.src = url;
      audio.load();
    }

    if (sameOrigin(url) || String(item.url || "").startsWith("blob:")) {
      attachMediaElement(audio);
    }

    if (state.playing) {
      const playPromise = audio.play();
      if (playPromise && playPromise.catch) {
        playPromise.catch(() => {
          showUnlock(true);
        });
      }
    } else {
      try {
        audio.pause();
      } catch (_) {}
    }

    if (!item.live && item.type !== "radio") {
      const target = estimatedPosition(state);
      if (Number.isFinite(target) && Math.abs((audio.currentTime || 0) - target) > 2.5) {
        try {
          audio.currentTime = target;
        } catch (_) {}
      }
    }
  }

  function pauseOtherSources(active) {
    if (active !== "youtube" && App.yt.player && App.yt.player.pauseVideo) {
      try {
        App.yt.player.pauseVideo();
      } catch (_) {}
    }
    if (active !== "audio") {
      const audio = $("mp3-player");
      if (audio && !audio.paused) {
        try {
          audio.pause();
        } catch (_) {}
      }
    }
    if (active !== "spotify" && App.spotify.controller) {
      try {
        App.spotify.controller.pause();
      } catch (_) {}
    }
  }

  // ================================================================
  // SPOTIFY
  // ================================================================

  let spotifyApiPromise = null;
  function loadSpotifyApi() {
    if (window.SpotifyIframeApi) {
      App.spotify.api = window.SpotifyIframeApi;
      return Promise.resolve(window.SpotifyIframeApi);
    }
    if (spotifyApiPromise) return spotifyApiPromise;

    spotifyApiPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Spotify iFrame API demorou demais")), 12000);
      window.onSpotifyIframeApiReady = (api) => {
        clearTimeout(timer);
        window.SpotifyIframeApi = api;
        App.spotify.api = api;
        resolve(api);
      };
      if (!$$('script[src*="spotify.com/embed/iframe-api"]').length) {
        const script = document.createElement("script");
        script.src = "https://open.spotify.com/embed/iframe-api/v1";
        script.async = true;
        script.onerror = () => {
          clearTimeout(timer);
          reject(new Error("Não foi possível carregar a API do Spotify"));
        };
        document.body.appendChild(script);
      }
    }).catch((err) => {
      console.warn("Spotify API:", err.message);
      return null;
    });

    return spotifyApiPromise;
  }

  function syncSpotify(state) {
    const item = state.item;
    if (!item || !item.spotifyUri) return;

    const mount = $("spotify-embed");
    if (!mount) return;

    if (App.spotify.uri === item.spotifyUri && App.spotify.ready && App.spotify.controller) {
      applySpotifyState(state);
      return;
    }

    App.spotify.uri = item.spotifyUri;
    App.spotify.ready = false;
    App.spotify.lastPlaying = null;
    App.spotify.lastPosition = null;
    mount.innerHTML = "";

    loadSpotifyApi().then((api) => {
      if (!api) {
        mount.innerHTML = `<iframe src="${item.embedUrl}" width="100%" height="152" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
        return;
      }
      api.createController(
        mount,
        { uri: item.spotifyUri, width: "100%", height: 152 },
        (controller) => {
          App.spotify.controller = controller;
          App.spotify.ready = true;
          try {
            controller.addListener("playback_update", (event) => {
              App.spotify.last = event && event.data;
            });
          } catch (_) {}
          if (App.state) applySpotifyState(App.state);
        }
      );
    });
  }

  function applySpotifyState(state) {
    const controller = App.spotify.controller;
    if (!controller || !App.spotify.ready) return;

    try {
      if (state.playing) {
        if (App.spotify.lastPlaying !== true) controller.play();
        App.spotify.lastPlaying = true;
      } else {
        if (App.spotify.lastPlaying !== false) controller.pause();
        App.spotify.lastPlaying = false;
      }

      if (state.playing && !state.item.live) {
        const target = estimatedPosition(state);
        if (App.spotify.lastPosition == null || Math.abs(target - App.spotify.lastPosition) > 4) {
          if (typeof controller.seek === "function") controller.seek(target);
          App.spotify.lastPosition = target;
        }
      }
    } catch (err) {
      console.warn("Spotify sync:", err.message);
    }
  }

  // ================================================================
  // EQ + ANALISADOR + NEON
  // ================================================================

  function initAudioGraph() {
    if (App.audioCtx) {
      if (App.audioCtx.state === "suspended") App.audioCtx.resume().catch(() => {});
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;

    App.audioCtx = new Ctx();
    App.analyser = App.audioCtx.createAnalyser();
    App.analyser.fftSize = 256;
    App.analyser.smoothingTimeConstant = 0.82;

    const bass = App.audioCtx.createBiquadFilter();
    bass.type = "lowshelf";
    bass.frequency.value = 200;
    bass.gain.value = 0;

    const mid = App.audioCtx.createBiquadFilter();
    mid.type = "peaking";
    mid.frequency.value = 1000;
    mid.Q.value = 0.9;
    mid.gain.value = 0;

    const treble = App.audioCtx.createBiquadFilter();
    treble.type = "highshelf";
    treble.frequency.value = 3200;
    treble.gain.value = 0;

    bass.connect(mid).connect(treble).connect(App.analyser).connect(App.audioCtx.destination);
    App.eqNodes = { bass, mid, treble };

    applyEqValues();
  }

  function attachMediaElement(element) {
    if (!element) return false;
    initAudioGraph();
    if (!App.audioCtx || !App.eqNodes) return false;
    if (element._resenSource) return true;

    try {
      const source = App.audioCtx.createMediaElementSource(element);
      source.connect(App.eqNodes.bass);
      element._resenSource = source;
      return true;
    } catch (_) {
      return false;
    }
  }

  function applyEqValues() {
    const bass = Number(($("eq-bass") && $("eq-bass").value) || 0);
    const mid = Number(($("eq-mid") && $("eq-mid").value) || 0);
    const treble = Number(($("eq-treble") && $("eq-treble").value) || 0);

    if (App.eqNodes) {
      App.eqNodes.bass.gain.value = bass;
      App.eqNodes.mid.gain.value = mid;
      App.eqNodes.treble.gain.value = treble;
    }

    for (const [id, value] of [
      ["eq-bass-value", bass],
      ["eq-mid-value", mid],
      ["eq-treble-value", treble]
    ]) {
      const el = $(id);
      if (el) el.textContent = value > 0 ? `+${value}` : String(value);
    }
  }

  function ensureAudioUnlockHint() {
    initAudioGraph();
    if (App.audioCtx && App.audioCtx.state === "suspended") showUnlock(true);
  }

  function showUnlock(show) {
    const box = $("audio-unlock");
    if (box) box.classList.toggle("hidden", !show);
  }

  function unlockAudio() {
    App.flags.unlocked = true;
    initAudioGraph();
    if (App.audioCtx) App.audioCtx.resume().catch(() => {});
    showUnlock(false);

    if (App.state) {
      if (App.state.item && App.state.item.type === "youtube") syncYouTube(App.state);
      else if (App.state.item && App.state.item.type === "spotify") applySpotifyState(App.state);
      else if (App.state.item) syncAudio(App.state);
    }

    const capturePlayer = $("capture-player");
    if (capturePlayer) {
      attachMediaElement(capturePlayer);
      capturePlayer.play().catch(() => {});
    }
    toast("Som ativado");
  }

  function startNeonLoop() {
    const data = new Uint8Array(128);
    let phase = 0;
    let last = 0;
    let smooth = 0;

    function frame(time) {
      if (!last) last = time;
      const dt = Math.min(0.12, (time - last) / 1000);
      last = time;

      let beat = 0;
      let hue = 340;

      const activeAudio =
        App.analyser &&
        App.state &&
        App.state.item &&
        ["mp3", "radio", "link"].includes(App.state.item.type) &&
        App.state.playing;

      if (activeAudio) {
        try {
          App.analyser.getByteFrequencyData(data);
          let bass = 0;
          let high = 0;
          for (let i = 1; i < 10; i++) bass += data[i];
          for (let i = 40; i < 90; i++) high += data[i];
          bass /= 9 * 255;
          high /= 50 * 255;
          beat = clamp(bass * 1.9, 0, 1);
          hue = 330 + high * 70;
        } catch (_) {}
      } else {
        const bpm = Number(App.bpm) || 128;
        phase += (dt * bpm) / 60;
        const pulse = Math.pow(Math.max(0, Math.sin(phase * Math.PI * 2)), 8);
        const active = App.state && App.state.playing ? 1 : 0.36;
        beat = pulse * active;
        hue = 330 + Math.sin(phase * Math.PI * 2) * 45;
      }

      smooth += (beat - smooth) * 0.25;
      App.beat = smooth;
      document.documentElement.style.setProperty("--beat", smooth.toFixed(3));
      document.documentElement.style.setProperty("--neon-hue", String(Math.round(hue)));

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  // ================================================================
  // CAPTURA DE ÁUDIO DO PC (WebRTC)
  // ================================================================

  function updateCaptureHint() {
    if (App.capture.broadcaster) {
      const text = $("live-text");
      if (text) text.textContent = "você está transmitindo o áudio do PC";
    }
  }

  async function startCapture() {
    if (!App.socket || !App.room) {
      toast("Entre em uma sala primeiro.");
      return { ok: false, error: "sem sala" };
    }
    if (App.capture.broadcaster) return { ok: true, already: true };

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      toast("Seu navegador não suporta captura de tela/áudio.");
      return { ok: false, error: "getDisplayMedia indisponível" };
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 2,
          sampleRate: 48000
        }
      });

      const audioTracks = stream.getAudioTracks();
      if (!audioTracks.length) {
        stream.getTracks().forEach((track) => track.stop());
        toast("Marque 'Compartilhar áudio do computador' na janela de captura.", 5000);
        return { ok: false, error: "sem faixa de áudio" };
      }

      // vídeo não é transmitido; só o áudio importa
      stream.getVideoTracks().forEach((track) => {
        track.stop();
        stream.removeTrack(track);
      });

      App.capture.stream = stream;
      App.capture.broadcaster = true;
      App.socket.emit("capture:start", { room: App.room });

      audioTracks[0].addEventListener("ended", () => {
        stopCapture(true);
      });

      toast("🔴 Transmitindo o áudio do PC para a sala");
      return { ok: true, stream };
    } catch (err) {
      if (err && err.name !== "NotAllowedError") toast(`Captura falhou: ${err.message}`, 5000);
      return { ok: false, error: err.message };
    }
  }

  function stopCapture(notify) {
    if (App.capture.stream) {
      App.capture.stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (_) {}
      });
      App.capture.stream = null;
    }

    for (const pc of App.capture.pcs.values()) {
      try {
        pc.close();
      } catch (_) {}
    }
    App.capture.pcs.clear();

    const was = App.capture.broadcaster;
    App.capture.broadcaster = false;

    if (was && notify !== false && App.socket && App.room) {
      App.socket.emit("capture:stop", { room: App.room });
    }

    if (was) toast("Transmissão encerrada");
  }

  function capturePeerConfig() {
    return {
      iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }]
    };
  }

  async function sendCaptureOffer(to) {
    if (!App.capture.broadcaster || !App.capture.stream || !App.socket) return;
    if (!to) return;

    let pc = App.capture.pcs.get(to);
    if (!pc) {
      pc = new RTCPeerConnection(capturePeerConfig());
      App.capture.pcs.set(to, pc);

      for (const track of App.capture.stream.getAudioTracks()) pc.addTrack(track, App.capture.stream);

      pc.onicecandidate = (event) => {
        if (event.candidate && App.socket) {
          App.socket.emit("webrtc:ice", {
            room: App.room,
            to,
            candidate: event.candidate
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (["failed", "closed", "disconnected"].includes(pc.connectionState)) {
          try {
            pc.close();
          } catch (_) {}
          App.capture.pcs.delete(to);
        }
      };
    }

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      App.socket.emit("webrtc:offer", {
        room: App.room,
        to,
        sdp: pc.localDescription
      });
    } catch (err) {
      console.warn("WebRTC offer:", err);
      toast(`Falha ao enviar áudio: ${err.message}`);
    }
  }

  function createListenerPeer(from) {
    if (App.capture.listenerPc) {
      try {
        App.capture.listenerPc.close();
      } catch (_) {}
    }

    const pc = new RTCPeerConnection(capturePeerConfig());
    App.capture.listenerPc = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate && App.socket) {
        App.socket.emit("webrtc:ice", {
          room: App.room,
          to: from,
          candidate: event.candidate
        });
      }
    };

    pc.ontrack = (event) => {
      const player = $("capture-player");
      if (!player) return;
      player.srcObject = event.streams[0];
      attachMediaElement(player);
      player.play().catch(() => showUnlock(true));
      toast("🔊 Áudio do PC conectado");
    };

    return pc;
  }

  function requestCaptureStream() {
    if (!App.socket || !App.room) return;
    if (App.capture.broadcaster) return;
    if (App.capture.listenerActive) return;
    App.capture.listenerActive = true;
    App.socket.emit("webrtc:request", { room: App.room });
    setTimeout(() => {
      App.capture.listenerActive = false;
    }, 8000);
  }

  function stopListeningCapture() {
    if (App.capture.listenerPc) {
      try {
        App.capture.listenerPc.close();
      } catch (_) {}
      App.capture.listenerPc = null;
    }
    App.capture.listenerActive = false;
    const player = $("capture-player");
    if (player) player.srcObject = null;
  }

  // ================================================================
  // CHAT / USERS
  // ================================================================

  function addChatMessage(message) {
    const box = $("chat-messages");
    if (!box || !message) return;

    const div = document.createElement("div");
    div.className = "chat-message" + (message.isSystem ? " system" : "");
    div.style.setProperty("--user-color", message.color || "var(--accent)");

    if (message.isSystem) {
      div.textContent = `${message.emoji || "🤖"} ${message.message || ""}`;
    } else {
      const user = document.createElement("div");
      user.className = "chat-user";
      user.style.color = message.color || "var(--accent)";
      user.textContent = `${message.emoji || "💬"} ${message.username || "?"}`;
      const text = document.createElement("div");
      text.textContent = message.message || "";
      div.appendChild(user);
      div.appendChild(text);
    }

    box.appendChild(div);
    while (box.children.length > 200) box.removeChild(box.firstChild);
  }

  function sendChat() {
    const input = $("chat-input");
    const emoji = $("chat-emoji");
    const message = input.value.trim();
    if (!message || !App.socket || !App.room) return;

    App.socket.emit("chatMessage", {
      room: App.room,
      message,
      emoji: emoji.value || "💬"
    });
    input.value = "";
    emoji.value = "💬";
  }

  function renderUsers(users) {
    const list = $("users-list");
    const count = $("users-count");
    if (!list) return;
    list.innerHTML = "";

    if (count) count.textContent = String(users.length);
    if (!users.length) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Ninguém ainda";
      list.appendChild(empty);
      return;
    }

    for (const user of users) {
      const badge = document.createElement("div");
      badge.className = "user-badge";
      badge.style.borderColor = user.color || "var(--border)";

      const dot = document.createElement("span");
      dot.className = "user-badge-dot";
      dot.style.background = user.color || "var(--accent)";

      const name = document.createElement("span");
      name.textContent = user.username;
      name.style.color = user.color || "var(--text)";

      badge.appendChild(dot);
      badge.appendChild(name);
      if (user.connections > 1) {
        const extra = document.createElement("small");
        extra.textContent = ` ×${user.connections}`;
        badge.appendChild(extra);
      }
      list.appendChild(badge);
    }
  }

  // ================================================================
  // ADIÇÃO DE MÍDIA
  // ================================================================

  function addMedia(input, title) {
    const value = String(input || ($("url") && $("url").value) || "").trim();
    if (!value) {
      setHint("add-result", "Cole um link, ID ou caminho de MP3.", true);
      return false;
    }
    if (!App.socket || !App.room) {
      toast("Entre em uma sala primeiro.");
      return false;
    }
    setHint("add-result", "Enviando para a fila...");
    App.socket.emit("add", { room: App.room, input: value, title });
    return true;
  }

  // ================================================================
  // EVENTOS DE UI
  // ================================================================

  function bindUI() {
    $("join").addEventListener("click", enterFromForm);
    $("username").addEventListener("keydown", (event) => {
      if (event.key === "Enter") enterFromForm();
    });
    $("room").addEventListener("keydown", (event) => {
      if (event.key === "Enter") enterFromForm();
    });
    $("refresh-rooms").addEventListener("click", refreshRooms);
    $("create-room-form").addEventListener("submit", (event) => {
      event.preventDefault();
      createRoom($("new-room-name").value);
    });

    $("leave-room").addEventListener("click", leaveRoom);
    $("theme-select").addEventListener("change", (event) => pickTheme(event.target.value));
    $("join-theme").addEventListener("change", (event) => {
      App.theme = event.target.value;
      applyTheme(App.theme, true);
    });

    $("neon-toggle").addEventListener("click", () => {
      const off = document.body.classList.toggle("neon-off");
      localStorage.setItem("resen.neonOff", off ? "1" : "0");
      toast(off ? "Neon desligado" : "Neon ligado");
    });

    $("play").addEventListener("click", () => App.socket && App.socket.emit("play", { room: App.room }));
    $("pause").addEventListener("click", () => App.socket && App.socket.emit("pause", { room: App.room }));
    $("next").addEventListener("click", () => App.socket && App.socket.emit("next", { room: App.room }));
    $("prev").addEventListener("click", () => App.socket && App.socket.emit("prev", { room: App.room }));
    $("unlock-btn").addEventListener("click", unlockAudio);

    $("add").addEventListener("click", () => addMedia());
    $("url").addEventListener("keydown", (event) => {
      if (event.key === "Enter") addMedia();
    });

    $("chat-send").addEventListener("click", sendChat);
    $("chat-input").addEventListener("keydown", (event) => {
      if (event.key === "Enter") sendChat();
    });
    $("chat-emoji").addEventListener("keydown", (event) => {
      if (event.key === "Enter") sendChat();
    });

    for (const id of ["eq-bass", "eq-mid", "eq-treble"]) {
      $(id).addEventListener("input", () => {
        initAudioGraph();
        applyEqValues();
      });
    }

    const progress = $("progress");
    progress.addEventListener("input", () => {
      App.flags.draggingProgress = true;
      const state = App.state;
      if (!state) return;
      const duration = Number(state.duration) || 0;
      const position = duration ? (Number(progress.value) / 100) * duration : 0;
      $("time-current").textContent = formatTime(position);
    });
    progress.addEventListener("change", () => {
      App.flags.draggingProgress = false;
      const state = App.state;
      if (!state || !App.socket) return;
      const duration = Number(state.duration) || 0;
      const position = duration ? (Number(progress.value) / 100) * duration : 0;
      App.socket.emit("seek", { room: App.room, position });
    });

    const audio = $("mp3-player");
    audio.addEventListener("ended", () => {
      const item = App.state && App.state.item;
      if (item && item.uid && App.socket) App.socket.emit("ended", { room: App.room, uid: item.uid });
    });
    audio.addEventListener("loadedmetadata", () => {
      const item = App.state && App.state.item;
      if (!item || !item.uid || !App.socket) return;
      const duration = Number(audio.duration);
      if (!Number.isFinite(duration) || duration <= 0) return;
      const key = `${item.uid}:${Math.round(duration)}`;
      if (App.audio.lastDurationUid === key) return;
      App.audio.lastDurationUid = key;
      App.socket.emit("media:duration", { room: App.room, uid: item.uid, duration });
    });
    audio.addEventListener("play", () => {
      if (App.audioCtx) App.audioCtx.resume().catch(() => {});
    });

    document.addEventListener(
      "click",
      () => {
        if (!App.flags.unlocked) {
          App.flags.unlocked = true;
          initAudioGraph();
        }
      },
      { once: true }
    );

    if (localStorage.getItem("resen.neonOff") === "1") document.body.classList.add("neon-off");

    window.addEventListener("beforeunload", () => {
      if (App.capture.broadcaster) {
        try {
          if (App.socket) App.socket.emit("capture:stop", { room: App.room });
        } catch (_) {}
      }
    });

    window.addEventListener("error", (event) => {
      if (!App.socket || !App.socket.connected) return;
      App.socket.emit("ninfa:clientLog", {
        logs: [
          {
            level: "error",
            args: [event.message],
            time: new Date().toISOString(),
            stack: event.error && event.error.stack ? event.error.stack : `${event.filename}:${event.lineno}:${event.colno}`
          }
        ],
        source: "window.onerror",
        room: App.room
      });
    });

    window.addEventListener("unhandledrejection", (event) => {
      if (!App.socket || !App.socket.connected) return;
      const reason = event.reason;
      App.socket.emit("ninfa:clientLog", {
        logs: [
          {
            level: "error",
            args: [reason && reason.message ? reason.message : String(reason)],
            time: new Date().toISOString(),
            stack: reason && reason.stack ? reason.stack : ""
          }
        ],
        source: "unhandledrejection",
        room: App.room
      });
    });
  }

  // ================================================================
  // API DE ADDONS
  // ================================================================

  App.registerAddonRoot = function (id, root) {
    App.addonRoots.set(id, root);
    const mount = App.addonMounts.get(id) || App.clientAddons.get(id);
    if (typeof mount === "function" && !root.dataset.mounted) {
      root.dataset.mounted = "1";
      try {
        mount(root, App);
      } catch (err) {
        console.error(`Addon client ${id}:`, err);
        const error = document.createElement("div");
        error.className = "hint";
        error.style.color = "var(--danger)";
        error.textContent = `Erro ao montar addon: ${err.message}`;
        root.appendChild(error);
      }
    }
  };

  App.registerClientAddon = function (id, mount) {
    App.clientAddons.set(id, mount);
    const root = App.addonRoots.get(id);
    if (root && typeof mount === "function") {
      if (!root.dataset.mounted) {
        root.dataset.mounted = "1";
        try {
          mount(root, App);
        } catch (err) {
          console.error(`Addon client ${id}:`, err);
        }
      }
    }
  };

  App.toast = toast;
  App.setTheme = pickTheme;
  App.applyTheme = applyTheme;
  App.addMedia = addMedia;
  App.joinRoom = joinRoom;
  App.startCapture = startCapture;
  App.stopCapture = stopCapture;
  App.requestCaptureStream = requestCaptureStream;
  App.attachMediaElement = attachMediaElement;
  App.iconForType = typeLabel;
  App.formatTime = formatTime;

  // ================================================================
  // BOOT
  // ================================================================

  async function boot() {
    bindUI();

    const savedUser = localStorage.getItem("resen.user");
    if (savedUser) $("username").value = savedUser;

    try {
      App.config = await fetchJSON("/api/config");
      if (App.config.motto) $("app-motto").textContent = App.config.motto;
      if (!localStorage.getItem("resen.user") && App.config.defaultRoom) {
        $("room").value = App.config.defaultRoom;
      }
      if (App.config.defaultTheme && !App.userPickedTheme) App.theme = App.config.defaultTheme;
    } catch (_) {
      App.config = { defaultRoom: "party", defaultTheme: "default" };
    }

    await loadThemes();
    await refreshRooms();

    if (App.rooms.length && !$("room").value) {
      $("room").value = App.config.defaultRoom || App.rooms[0].name;
    }

    startNeonLoop();
    startProgressLoop();

    if (App.config.openAccess) {
      setHint("join-hint", "Acesso aberto: entre com seu nome e escolha a sala.");
    } else {
      setHint("join-hint", "O administrador aprova a entrada no console do servidor.");
    }

    window.ResenApp = App;
    window.dispatchEvent(new Event("resen:ready"));
  }

  window.ResenApp = App;
  window.addEventListener("spotify-iframe-api-ready", () => {});
  window.onSpotifyIframeApiReady = (api) => {
    window.SpotifyIframeApi = api;
    App.spotify.api = api;
  };

  boot();
})();
