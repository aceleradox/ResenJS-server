// addons/themes.js — catálogo de skins em /skin
const THEMES = [
  { id: "default", name: "Standard (padrão)", file: null, colors: ["#ff1e44", "#ff6b00"] },
  { id: "baile-funk", name: "Baile Funk", file: "/skin/baile-funk.css", colors: ["#ffe600", "#00e676", "#ff2d55"] },
  { id: "frevo", name: "Frevo", file: "/skin/frevo.css", colors: ["#ff3b30", "#ffcc00", "#00c2ff"] },
  { id: "desande-automotivo", name: "Desande Automotivo", file: "/skin/desande-automotivo.css", colors: ["#39ff14", "#00e5ff", "#ff00ff"] },
  { id: "ritmo-dos-fluxo", name: "Ritmo dos Fluxo", file: "/skin/ritmo-dos-fluxo.css", colors: ["#ff2bd6", "#7c4dff", "#00e5ff"] },
  { id: "baile-noturno", name: "Baile Noturno", file: "/skin/baile-noturno.css", colors: ["#ff2e88", "#8a5cff", "#00d4ff"] },
  { id: "festa-de-15-anos", name: "Festa de 15 Anos", file: "/skin/festa-de-15-anos.css", colors: ["#ff5fa2", "#ffc857", "#b388ff"] }
];

module.exports = {
  id: "themes",
  name: "Skins / Temas",
  version: "1.0.0",
  icon: "🎨",
  description: "Skins em CSS: baile funk, frevo, desande automotivo, ritmo dos fluxo, baile noturno e festa de 15 anos.",
  features: ["skin", "tema", "css", "neon"],
  client: "themes.js",

  setup(ctx) {
    ctx.app.get("/api/themes", (req, res) => res.json({ themes: THEMES, skinDir: "/skin" }));

    ctx.app.get("/api/themes/:id", (req, res) => {
      const theme = THEMES.find((item) => item.id === req.params.id);
      if (!theme) return res.status(404).json({ error: "Skin não encontrada" });
      res.json(theme);
    });
  }
};

module.exports.THEMES = THEMES;
