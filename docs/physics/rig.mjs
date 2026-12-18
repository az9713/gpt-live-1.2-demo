import { rad, clamp } from "./physics.mjs";

const W = 1200,
  H = 650,
  CX = 600,
  PY = 477,
  blue = "#5ce1ff",
  orange = "#ff934b";
export function instrument(canvas) {
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d", { alpha: false });
  const { sin, cos, PI } = Math;
  function grad(x, y, X, Y, ...colors) {
    const g = c.createLinearGradient(x, y, X, Y);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  }
  function glow(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function box(x, y, w, h, col, round = 0, stroke) {
    c.beginPath();
    c.roundRect(x, y, w, h, round);
    c.fillStyle = col;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 1;
      c.stroke();
    }
  }
  function disc(x, y, r, fill, stroke, width = 1) {
    c.beginPath();
    c.arc(x, y, r, 0, PI * 2);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  function line(x, y, xx, yy, col, width = 1, dash = []) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(xx, yy);
    c.strokeStyle = col;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.stroke();
    c.setLineDash([]);
  }
  function text(str, x, y, color, size = 16, align = "center") {
    c.textAlign = align;
    c.textBaseline = "middle";
    c.font = "500 " + size + "px Consolas, monospace";
    c.fillStyle = color;
    c.fillText(str, x, y);
  }
  function arc(x, y, r, start, end, col, width = 1) {
    c.beginPath();
    c.arc(x, y, r, start - PI / 2, end - PI / 2);
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }
  function steel(x, y, d) {
    return grad(
      x - d,
      y - d,
      x + d,
      y + d,
      "#f2fdff",
      "#66829a",
      "#172431",
      "#435968",
      "#15202d",
      "#7b92a5",
    );
  }
  function screw(x, y, r) {
    disc(x, y, r + 2, "#060b12", "#526983");
    disc(x, y, r, steel(x, y, r));
    line(
      x - r * 0.62,
      y + r * 0.54,
      x + r * 0.62,
      y - r * 0.54,
      "#081420",
      r * 0.4,
    );
  }
  function background() {
    box(
      0,
      0,
      W,
      H,
      grad(0, 0, 0, H, "#08121e", "#102335", "#112738", "#061019"),
    );
    glow(615, 297, 530, "#25698a35");
    for (let x = 0; x <= W; x += 30)
      line(x, 0, x, 510, x % 120 === 0 ? "#94bce014" : "#94bce008");
    for (let y = 0; y <= 510; y += 30)
      line(0, y, W, y, y % 120 === 0 ? "#94bce014" : "#94bce008");
    for (let x = 0; x <= W; x += 60)
      for (let y = 0; y < 510; y += 60) disc(x, y, 1, "#94bce032");
    box(0, 497, W, 153, grad(0, 497, 0, H, "#19374b", "#0c1b29", "#070e16"));
    for (let i = -23; i <= 23; i++)
      line(CX + 40 * i, 497, CX + 115 * i, H, "#5d8ba933");
    for (let y of [502, 510, 520, 538, 565, 604, 649])
      line(0, y, W, y, "#6eaccc30");
    for (const x of [18, 1182])
      for (const y of [18, 632]) {
        line(x, y, x + (x < 600 ? 17 : -17), y, "#91c3dc77", 2);
        line(x, y, x, y + (y < 300 ? 17 : -17), "#91c3dc77", 2);
      }
  }
  background();
  const base = document.createElement("canvas");
  base.width = W;
  base.height = H;
  base.getContext("2d").drawImage(canvas, 0, 0);
  function rail(scale) {
    line(0, 559, W, 559, "#060c11", 33);
    box(
      0,
      529,
      W,
      34,
      grad(
        0,
        529,
        0,
        563,
        "#92a7b7",
        "#1a3046",
        "#405368",
        "#0e151d",
        "#061018",
        "#455a6b",
        "#0b1a24",
      ),
    );
    for (let x = 10; x < W; x += 51) {
      box(x, 543, 22, 4, "#060f1a", 2);
      line(x, 548, x + 22, 548, "#637887");
    }
    box(
      0,
      520,
      W,
      14,
      grad(
        0,
        520,
        0,
        534,
        "#415469",
        "#a0b4c1",
        "#f4fafc",
        "#70899e",
        "#1b2d3d",
        "#283645",
        "#07111a",
      ),
    );
    for (const sign of [-1, 1]) {
      const x = CX + sign * 1.35 * scale;
      line(x, 493, x, 602, "#ffad6488", 2, [4, 5]);
      if (x >= 0 && x <= W)
        for (let j = 0; j < 4; j++)
          line(x + sign * j * 9, 536, x + sign * (j * 9 + 6), 529, orange, 4);
    }
    for (let j = -40; j <= 40; j++) {
      const x = CX + j * 0.05 * scale;
      if (x < 23 || x > 1177) continue;
      line(
        x,
        573,
        x,
        573 + (j % 10 === 0 ? 16 : 7),
        j % 10 === 0 ? "#92acbf" : "#536c7e",
        1.3,
      );
      if (j % 10 === 0)
        text(
          (j > 0 ? "+" : "") + (j * 0.05).toFixed(1),
          x,
          606,
          j === 0 ? blue : "#95aec3",
          16,
        );
    }
    text("x / m", CX, 633, "#7c9eb3", 15);
  }
  function cart(x, y, f, drive) {
    c.save();
    c.translate(x, y);
    if (drive) {
      box(
        -46,
        -42,
        92,
        90,
        grad(
          -46,
          0,
          46,
          0,
          "#112433",
          "#52677a",
          "#06101a",
          "#52677a",
          "#152437",
        ),
        9,
        "#829bad",
      );
      box(-33, -38, 66, 78, "#050f15", 6);
      for (let i = -3; i <= 3; i++) box(-29, i * 10, 58, 4, "#405768", 2);
      box(-96, 27, 192, 19, "#1f3040", 4, "#617d90");
    }
    for (let s of [-1, 1]) {
      for (const i of [43, 85]) {
        const X = i * s;
        disc(X, 29, 17, "#050a0f", "#394956", 2);
        disc(X, 29, 12, steel(X, 29, 9));
        disc(X, 29, 8, "#071320");
        screw(X, 29, 4);
      }
    }
    box(
      -113,
      -19,
      226,
      49,
      grad(
        0,
        -20,
        0,
        31,
        "#9fb7ca",
        "#344d64",
        "#1c3043",
        "#0d1c29",
        "#040e15",
      ),
      8,
      "#7390a6",
    );
    box(
      -108,
      -14,
      216,
      36,
      grad(0, -15, 0, 21, "#344b5c", "#162738", "#172635"),
      5,
      "#0a1522",
    );
    for (let s of [-1, 1]) {
      const X = s < 0 ? -96 : 36;
      box(X, -7, 60, 21, "#0b1621", 3, "#536372");
      for (let j = 0; j < 7; j++)
        line(X + 6 + j * 7, 10, X + 10 + j * 7, -3, "#33475b", 3);
      line(X + 4, -12, X + 56, -12, blue, 2.3);
      screw(s * 102, 3, 3);
      glow(s * 63, -11, 37, "#2edfff26");
    }
    box(-24, -20, 48, 42, "#07121d", 5);
    disc(0, 0, 32, "#09131e", "#121d24", 2);
    disc(0, 0, 28, steel(0, 0, 22));
    disc(0, 0, 23, "#0c1c26", "#9ec1d2");
    disc(0, 0, 18, null, blue, 2);
    glow(0, 0, 26, "#4fcaff66");
    disc(0, 0, 12, steel(0, 0, 11));
    disc(0, 0, 6, "#101922");
    if (Math.abs(f) > 0.45) {
      const sign = Math.sign(f),
        tail = sign * 123,
        head = tail + sign * (30 + Math.min(122, Math.abs(f) * 5));
      line(tail, 0, head, 0, blue, 6);
      line(head, 0, head - sign * 13, -10, blue, 5);
      line(head, 0, head - sign * 13, 10, blue, 5);
    }
    c.restore();
  }
  function pole(x, y, q, l) {
    c.save();
    c.translate(x, y);
    c.rotate(q);
    box(-10, -l, 20, l, "#051420", 5);
    box(
      -8,
      -l,
      16,
      l,
      grad(
        -8,
        0,
        8,
        0,
        "#3f536d",
        "#95adbe",
        "#f7fcfc",
        "#b6d2df",
        "#526f89",
        "#202d3a",
      ),
      4,
    );
    line(-5, -l, -5, -14, "#defaff", 1.4);
    for (const y of [-l + 29, -44]) {
      box(
        -13,
        y,
        26,
        21,
        grad(
          -13,
          0,
          13,
          0,
          "#112131",
          "#748d9a",
          "#d0e2eb",
          "#46576d",
          "#0e1c2b",
        ),
        3,
      );
      line(-13, y + 4, 13, y + 4, "#031120", 2);
      line(-13, y + 16, 13, y + 16, "#031120", 2);
    }
    c.translate(0, -l);
    glow(0, 0, 86, "#ff843045");
    disc(0, 2, 41, "#04101b");
    disc(0, 0, 40, steel(0, 0, 29));
    disc(0, 0, 37, "#492319");
    const g = c.createRadialGradient(-13, -19, 1, 1, 2, 40);
    [
      "#fff9d5",
      "#ffcf81",
      "#ff9d40",
      "#ff7820",
      "#c14814",
      "#632113",
      "#ff9c51",
    ].forEach((s, i) => g.addColorStop(i / 6, s));
    disc(0, 0, 35.5, g, "#ffc38b", 1);
    arc(0, 0, 31, -1.32, -0.12, "#fff4c582", 2);
    disc(-12, -19, 4, "#fff9dcab");
    c.restore();
  }
  return function draw(state, blind = false) {
    const { z, p, t, y, F } = state;
    const [pos, , q] = z;
    const scale = Math.min(
      405,
      348 / p.length,
      548 / (Math.max(Math.abs(pos), Math.abs(pos + p.length * sin(q))) + 0.08),
    );
    const X = CX + scale * pos,
      Y = PY - scale * y,
      L = p.length * scale,
      bx = X + sin(q) * L,
      by = Y - cos(q) * L;
    c.drawImage(base, 0, 0);
    rail(scale);
    // The angle dial stays tied to the pivot. Labels disappear during a blind test.
    const R = Math.min(372, L + 56);
    arc(X, Y, R, -65 * rad, 65 * rad, "#6091af68", 1.5);
    for (let n = -65; n <= 65; n++) {
      const a = n * rad,
        tick = n % 15 === 0 ? 17 : n % 5 === 0 ? 10 : 5;
      line(
        X + R * sin(a),
        Y - R * cos(a),
        X + (R - tick) * sin(a),
        Y - (R - tick) * cos(a),
        n % 5 === 0 ? "#87afc8bd" : "#5783a755",
        n % 5 === 0 ? 1.8 : 1,
      );
      if (n % 15 === 0 && !blind)
        text(
          (n > 0 ? "+" : "") + n + "°",
          X + (R + 24) * sin(a),
          Y - (R + 24) * cos(a),
          n === 0 ? "#cde9fc" : "#789db8",
          16,
        );
    }
    line(X, Y, X, Y - R + 15, "#ade4fa99", 2, [7, 7]);
    if (!blind) {
      c.beginPath();
      c.moveTo(X, Y);
      c.arc(X, Y, L * 0.64, Math.min(q, 0) - PI / 2, Math.max(q, 0) - PI / 2);
      c.closePath();
      c.fillStyle = "#52d1ff16";
      c.fill();
      arc(X, Y, L * 0.64, Math.min(0, q), Math.max(0, q), blue, 3);
      if (Math.abs(q) > 6 * rad)
        text(
          "θ",
          X + sin(q / 2) * (L * 0.64 - 18),
          Y - cos(q / 2) * (L * 0.64 - 18),
          blue,
          22,
        );
      const trail = state.history;
      for (
        let i = Math.max(0, trail.length - 180);
        i < trail.length - 2;
        i += 3
      ) {
        const { z, y } = trail[i];
        const alpha = 1 - (trail.length - i) / 181;
        disc(
          CX + scale * z[0] + L * sin(z[2]),
          PY - scale * y - L * cos(z[2]),
          1 + alpha * 2,
          "rgba(255,158,74," + alpha * 0.8 + ")",
        );
      }
    }
    if (p.frequency) {
      cart(X, PY, 0, true);
      box(X - 14, Y - 5, 28, PY + 40 - Y, steel(X, Y, 11), 4);
      pole(X, Y, q, L);
      disc(X, Y, 23, steel(X, Y, 16));
      disc(X, Y, 16, "#0d2333", blue, 2);
      screw(X, Y, 8);
    } else {
      pole(X, Y, q, L);
      cart(X, Y, blind ? 0 : F, false);
    }
    if (!blind) {
      text("θ  /  deg", 35, 43, "#8aabbd", 18, "left");
      text(
        (q > 0 ? "+" : "") + (q / rad).toFixed(1) + "°",
        33,
        82,
        orange,
        32,
        "left",
      );
      text("t  /  s", 1164, 43, "#8aabbd", 18, "right");
      text(t.toFixed(2), 1166, 82, "#cbe5f5", 32, "right");
    }
    return { x: bx, y: by, px: X, py: Y, scale };
  };
}
