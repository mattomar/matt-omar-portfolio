import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

// each title is a list of lines
const TITLES = [
  ["I'M", "MATT OMAR"],
  ["FULL STACK", "DEVELOPER"],
];
const TIME = 0.6; // seconds to glitch in or out
const TEAR = 0.18; // how far the lines slide
const GRAIN = 0.55; // noise inside the letters, 0 to 1
const COLOR = "#efe9dc";
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&/<>";

const hash = (a, b) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function makeGrain() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const data = g.createImageData(256, 256);
  for (let i = 0; i < data.data.length; i += 4) {
    data.data[i + 3] = Math.random() * 255; // black speckles
  }
  g.putImageData(data, 0, 0);
  return c;
}

const TextHero = forwardRef(function TextHero(props, ref) {
  const canvas = useRef();
  const wanted = useRef(-1); // -1 = no title

  useImperativeHandle(ref, () => ({
    show(index) {
      wanted.current = index;
    },
  }));

  useEffect(() => {
    const c = canvas.current;
    const g = c.getContext("2d");
    const source = document.createElement("canvas"); // clean text
    const s = source.getContext("2d");
    const grain = g.createPattern(makeGrain(), "repeat");

    let shown = -1;
    let p = 0; // 0 = gone, 1 = fully in
    let last = performance.now();
    let frame;

    const drawSource = (W, H, dpr, t) => {
      source.width = W;
      source.height = H;
      if (shown < 0) return;
      const lines = TITLES[shown];
      s.font = "100px 'Bebas Neue', sans-serif";
      const widest = Math.max(...lines.map((l) => s.measureText(l).width));
      const size = Math.min(110 * dpr, (100 * W * 0.76) / widest);
      s.font = `${size}px 'Bebas Neue', sans-serif`;
      s.fillStyle = COLOR;
      s.textBaseline = "top";
      s.textAlign = "center";

      const beat = Math.floor(t * 18);
      // now and then one letter breaks while the text is sitting still
      const stray =
        hash(beat >> 2, 3) > 0.7 ? Math.floor(hash(beat >> 2, 5) * 20) : -1;
      let n = 0;

      lines.forEach((line, row) => {
        let x = (W - s.measureText(line).width) / 2;
        [...line].forEach((letter) => {
          const width = s.measureText(letter).width;
          const locked = p >= 1 || p > 0.35 + hash(n, shown) * 0.6;
          const broken = letter !== " " && (!locked || n === stray);
          const char = broken
            ? CHARS[Math.floor(hash(n, beat) * CHARS.length)]
            : letter;
          s.fillText(char, x + width / 2, H * 0.1 + row * size);
          x += width;
          n++;
        });
      });
    };

    const tick = (now) => {
      frame = requestAnimationFrame(tick);
      const step = Math.min((now - last) / 1000, 0.05) / TIME;
      last = now;
      const t = now / 1000;

      // glitch the old title out, then the new one in
      if (shown !== wanted.current) {
        p = Math.max(0, p - step);
        if (p === 0) shown = wanted.current;
      } else if (shown >= 0) {
        p = Math.min(1, p + step);
      }

      const dpr = Math.min(window.devicePixelRatio, 2);
      const W = Math.round(c.clientWidth * dpr);
      const H = Math.round(c.clientHeight * dpr);
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
      drawSource(W, H, dpr, t);

      g.clearRect(0, 0, W, H);
      if (shown < 0 || p === 0 || !W) return;

      const d = 1 - Math.round(p * 8) / 8; // moves in hard steps
      const row = Math.max(2, Math.round(2 * dpr));
      const scan = ((t * 0.28) % 1) * H; // line rolling down

      // the text, drawn one thin line at a time
      for (let y = 0; y < H; y += row) {
        const band = Math.floor(y / (10 * dpr));
        const beat = Math.floor(t * 12);
        if (hash(band, beat) < d * 0.5) continue; // missing lines

        const wave = Math.sin(y * 0.035 + t * 7) * 0.4;
        const jerk = (hash(band, beat + 9) - 0.5) * 1.6;
        const near = Math.max(0, 1 - Math.abs(y - scan) / (18 * dpr));
        const dx = d * W * TEAR * (wave + jerk) + near * 5 * dpr;

        g.globalAlpha = Math.min(1, p * 1.6);
        g.drawImage(source, 0, y, W, row, dx, y, W, row);
      }
      g.globalAlpha = 1;

      // noise and lines, only inside the letters
      g.globalCompositeOperation = "source-atop";
      g.save();
      const ox = Math.random() * 256;
      const oy = Math.random() * 256;
      g.translate(-ox, -oy);
      g.globalAlpha = GRAIN;
      g.fillStyle = grain;
      g.fillRect(ox, oy, W, H);
      g.restore();

      g.fillStyle = "rgba(20, 20, 20, 0.45)";
      for (let y = (t * 14 * dpr) % (4 * dpr); y < H; y += 4 * dpr) {
        g.fillRect(0, y, W, dpr);
      }
      g.fillStyle = "rgba(255, 255, 255, 0.8)";
      g.fillRect(0, scan, W, 2 * dpr);
      g.globalCompositeOperation = "source-over";

      // thin streaks while it's changing
      if (d > 0.02) {
        g.fillStyle = COLOR;
        for (let i = 0; i < 6; i++) {
          const beat = Math.floor(t * 10);
          g.globalAlpha = d * 0.6;
          g.fillRect(
            hash(i, beat) * W * 0.6,
            hash(i + 20, beat) * H,
            hash(i + 40, beat) * W * 0.5,
            dpr,
          );
        }
        g.globalAlpha = 1;
      }
    };

    document.fonts.load("100px 'Bebas Neue'");
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={TITLES.map((lines) => lines.join(" ")).join(", ")}
      style={{
        position: "absolute",
        right: "7vw",
        top: "30%",
        width: "min(42vw, 600px)",
        height: "300px",
        pointerEvents: "none",
      }}
    />
  );
});

export default TextHero;
