const glyphs = {
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  undo: "M3 4v6h6M3 10a9 9 0 1 1 2 8",
  bookmark: "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z",
  mic: "M9 6a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8",
  x: "m6 6 12 12M6 18 18 6",
  plus: "M5 12h14M12 5v14",
  list: "M4 6h16M4 12h16M4 18h16",
  copy: "M8 8h13v13H8zM4 15H3V3h12v1",
  play: "M6 3v18l15-9z",
  spark:
    "m10 3 2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4zM19 2v5m-2.5-2.5h5",
  cap: "m2 9 10-5 10 5-10 5zM6 11v5q6 5 12 0v-5m4-2v7",
  debate: "M14 13H8l-5 4V4h13v6m-6 6v2h7l4 3V10h-2",
  masks:
    "M3 4q5 2 11 0v6q0 7-5.5 9Q3 17 3 10zM6 9h1m3 0h1m-4 4q2 2 3 0M17 7h4v6q0 6-5 8l-3-2",
  atom: "M13 12a1 1 0 1 0-2 0 1 1 0 1 0 2 0M3 4C8-1 26 15 21 20S-2 9 3 4Zm0 16C-2 15 16-1 21 4S8 25 3 20Z",
  paper: "M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4",
  board: "M2 4h20v13H2zm10 13v4m-4 0h8M7 9l4 4m0-4-4 4m7-3h4",
  peace: "M3 10h18v10H3zM7 10V4h10v6M3 14h18m-9-1v3",
  music:
    "M9 17V6l11-3v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M20 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0",
  quill: "M3 21 15 9M6 18l1-7 8-8h6v6l-5 5h-4l1 2-3 2z",
  ear: "M5 11a7 7 0 1 1 12 5q-2 1-2 3a3 3 0 0 1-6 0M9 11a3 3 0 1 1 5 2l-2 2",
  map: "m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16",
  globe:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2q-9 10 0 20 9-10 0-20",
};
export const symbols =
  "cap debate masks spark atom paper board mic quill peace globe book music spark map quill ear mic globe book".split(
    " ",
  );
export const icon = (k) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  glyphs[k] +
  '"/></svg>';
export function artwork(canvas) {
  const c = canvas.getContext("2d");
  if (!c) return;
  let w = 0,
    h = 0,
    t = 0,
    energy = 0,
    raf,
    last = 0;
  const still = matchMedia("(prefers-reduced-motion:reduce)");
  const tau = 2 * Math.PI;
  function draw() {
    const { cos, sin } = Math;
    c.clearRect(0, 0, w, h);
    const r = Math.min(w * 0.4, h * 0.445);
    c.save();
    c.translate(w * 0.51, h * 0.5);
    const glow = c.createRadialGradient(0, 0, 1, 0, 0, r * 1.38);
    glow.addColorStop(0, "#ff683322");
    glow.addColorStop(1, "#fe783000");
    c.fillStyle = glow;
    c.fillRect(-w, -h, 2 * w, 2 * h);
    c.fillStyle = "#9f8e803d";
    for (let x = -Math.floor(w / 36); x <= w / 36; x++)
      for (let y = -Math.floor(h / 36); y <= h / 36; y++)
        c.fillRect(x * 16, y * 16, 1, 1);
    c.lineWidth = 0.8;
    c.strokeStyle = "#ffb08f45";
    for (const x of [-1.35, 1.35]) {
      c.beginPath();
      c.moveTo(x * r - 4, 0);
      c.lineTo(x * r + 4, 0);
      c.moveTo(x * r, -4);
      c.lineTo(x * r, 4);
      c.stroke();
    }
    c.rotate(-0.27);
    c.scale(1.16, 1);
    const grad = c.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, "#f87844");
    grad.addColorStop(0.32, "#ffb686");
    grad.addColorStop(0.57, "#f87953");
    grad.addColorStop(0.86, "#ffd6a0");
    grad.addColorStop(1, "#e87045");
    c.strokeStyle = grad;
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 92; i++) {
      const a = (i * tau) / 92;
      c.globalAlpha = 0.3 + 0.25 * cos(a - 0.5);
      c.lineWidth = 0.8;
      c.beginPath();
      for (let j = 0; j <= 132; j++) {
        const b = (j * tau) / 132;
        const v =
          0.68 +
          0.29 * cos(a + 2 * b + t) +
          0.07 * sin(3 * b - t) +
          energy * 0.1;
        const x = r * (v * cos(b) + 0.105 * sin(2 * b + t) + 0.09 * cos(a));
        const y =
          r *
          (v * 0.83 * sin(b) +
            0.16 * sin(2 * b + a) +
            0.09 * sin(3 * b - t) +
            0.12 * cos(a + b));
        c.lineTo(x, y);
      }
      c.closePath();
      c.stroke();
    }
    c.restore();
  }
  function frame(now) {
    if (document.hidden || still.matches) {
      raf = null;
      return;
    }
    if (now - last > 62) {
      t += 0.018 + energy * 0.05;
      energy *= 0.94;
      last = now;
      draw();
    }
    raf = requestAnimationFrame(frame);
  }
  function size() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const d = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * d;
    canvas.height = h * d;
    c.setTransform(d, 0, 0, d, 0, 0);
    draw();
    if (!raf) raf = requestAnimationFrame(frame);
  }
  new ResizeObserver(size).observe(canvas);
  document.addEventListener("visibilitychange", size);
  still.addEventListener("change", size);
  return () => {
    energy = 0.9;
  };
}
