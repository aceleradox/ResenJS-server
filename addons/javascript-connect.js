// addons/javascript-connect.js — conecte outro site ao ResenJS por JavaScript
module.exports = {
  id: "javascript-connect",
  name: "ResenJS JavaScript Connect",
  version: "1.0.0",
  icon: "🧩",
  description: "SDK em JavaScript para outro site entrar na sala, tocar mídia, mandar chat e seguir a jam.",
  features: ["javascript", "sdk", "outro site", "embed", "api"],
  client: "javascript-connect.js",

  setup(ctx) {
    function info() {
      const base = `http://localhost:${Number(process.env.PORT) || Number(ctx.config.port) || 3000}`;
      return {
        sdk: "/js-connect.js",
        demo: "/connect.html",
        socketPath: "/socket.io",
        api: {
          rooms: "/api/rooms",
          addons: "/api/addons",
          partymap: "/api/partymap",
          config: "/api/config"
        },
        example: `<!doctype html>
<html>
<body>
  <script src="${base}/js-connect.js"></script>
  <script>
    const resen = new ResenConnect({
      server: "${base}",
      room: "party",
      user: "Site Externo"
    });

    resen.on("state", (state) => {
      console.log("Tocando agora:", state.item && state.item.title);
    });

    resen.connect();
    // resen.add("https://www.youtube.com/watch?v=ID");
    // resen.chat("Salve!");
  </script>
</body>
</html>`
      };
    }

    ctx.app.get("/api/connect/info", (req, res) => {
      res.json(Object.assign(info(), { rooms: ctx.listRooms() }));
    });

    ctx.app.get("/api/connect/snippet", (req, res) => {
      res.type("text/plain").send(info().example);
    });
  }
};
