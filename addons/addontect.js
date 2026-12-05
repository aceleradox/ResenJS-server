// addons/addontect.js — detector/lista de addons, clients e skins
const fs = require("fs");
const path = require("path");

function listFiles(dir, filter) {
  try {
    return fs
      .readdirSync(dir)
      .filter(filter)
      .sort()
      .map((file) => {
        const stat = fs.statSync(path.join(dir, file));
        return { file, size: stat.size, modifiedAt: stat.mtime.toISOString() };
      });
  } catch (_) {
    return [];
  }
}

module.exports = {
  id: "addontect",
  name: "Addon Detect",
  version: "1.1.0",
  icon: "🛰️",
  description: "Detecta addons carregados, arquivos no disco, clients e skins disponíveis.",
  features: ["detect", "lista", "addons", "diagnóstico"],
  client: "addontect.js",

  setup(ctx) {
    function detect() {
      const serverFiles = listFiles(ctx.paths.addonsDir, (file) => file.endsWith(".js"));
      const clientFiles = listFiles(ctx.paths.addonsClientDir, (file) => file.endsWith(".js"));
      const skinDir = path.join(ctx.paths.publicDir, "skin");
      const skins = listFiles(skinDir, (file) => file.endsWith(".css"));
      const loaded = ctx.getAddons();

      const detected = serverFiles.map((entry) => {
        const found = loaded.find((addon) => addon.file === entry.file);
        return {
          file: entry.file,
          id: found ? found.id : null,
          name: found ? found.name : entry.file.replace(/\.js$/, ""),
          loaded: Boolean(found),
          status: found ? found.status : "not-loaded",
          error: found ? found.error : null,
          client: found && found.client ? found.client : null,
          features: found && found.features ? found.features : [],
          size: entry.size,
          modifiedAt: entry.modifiedAt
        };
      });

      return {
        scannedAt: new Date().toISOString(),
        addonsDir: ctx.paths.addonsDir,
        summary: {
          serverFiles: serverFiles.length,
          loaded: loaded.length,
          ok: loaded.filter((addon) => addon.status === "ok").length,
          errors: loaded.filter((addon) => addon.status === "error").length,
          clientFiles: clientFiles.length,
          skins: skins.length
        },
        detected,
        clientFiles,
        skins,
        loadErrors: ctx.getAddonErrors()
      };
    }

    ctx.app.get("/api/addons/detect", (req, res) => res.json(detect()));
    ctx.app.get("/api/addons/detect/refresh", (req, res) => res.json(detect()));
  }
};
