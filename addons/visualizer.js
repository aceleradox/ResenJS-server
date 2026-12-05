// addons/visualizer.js — visualizador de áudio e batida para as luzes neon
module.exports = {
  id: "visualizer",
  name: "Visualizer / Neon Beat",
  version: "1.1.0",
  icon: "🌈",
  description: "Barras de áudio no ritmo e análise de graves para as luzes neon e botões.",
  features: ["visualizer", "neon", "beat", "audio"],
  client: "visualizer.js",

  setup(ctx) {
    ctx.app.get("/api/visualizer/info", (req, res) => {
      res.json({
        fftSize: 256,
        style: "bars",
        reaction: {
          neon: true,
          buttons: true,
          fallbackBpm: 128
        }
      });
    });
  }
};
