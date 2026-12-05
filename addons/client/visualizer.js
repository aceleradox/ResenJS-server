// addons/client/visualizer.js — barras de áudio e batida para o neon
(function () {
  window.ResenApp.registerClientAddon("visualizer", (root, App) => {
    function make(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    }

    const canvas = make("canvas", "canvas-bars");
    canvas.width = 600;
    canvas.height = 96;
    root.appendChild(canvas);
    const info = make("div", "addon-kv");
    info.appendChild(make("span", null, "Batida"));
    const beatValue = make("b", null, "0%");
    info.appendChild(beatValue);
    root.appendChild(info);

    const ctx = canvas.getContext("2d");
    const data = new Uint8Array(128);

    function resize() {
      const ratio = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    window.addEventListener("resize", resize);
    resize();

    function draw() {
      const width = canvas.clientWidth || 600;
      const height = canvas.clientHeight || 96;
      ctx.clearRect(0, 0, width, height);

      let values;
      const analyser = App.analyser;
      const active =
        analyser &&
        App.state &&
        App.state.playing &&
        App.state.item &&
        ["mp3", "radio", "link"].includes(App.state.item.type);

      if (active) {
        analyser.getByteFrequencyData(data);
        values = Array.from(data.slice(0, 64));
      } else {
        values = Array.from({ length: 64 }, (_, i) => {
          const wave = Math.abs(Math.sin((i / 64) * Math.PI * 2 + App.beat * 9));
          return Math.round(App.beat * 255 * (0.35 + wave * 0.65));
        });
      }

      const barWidth = width / values.length;
      for (let i = 0; i < values.length; i++) {
        const value = values[i] / 255;
        const barHeight = Math.max(2, value * height);
        const hue = 320 + (i / values.length) * 90;
        ctx.fillStyle = `hsl(${hue} 100% ${52 + value * 18}%)`;
        ctx.fillRect(i * barWidth + 1, height - barHeight, Math.max(1, barWidth - 2), barHeight);
      }

      beatValue.textContent = `${Math.round(App.beat * 100)}%`;
      requestAnimationFrame(draw);
    }

    requestAnimationFrame(draw);
  });
})();
