// SI units. Theta is clockwise from upright. The pole has a massless rod and point bob.
export const dt = 1 / 1200,
  g = 9.81,
  M = 0.8,
  m = 0.16,
  drag = 0.14,
  damping = 0.06,
  rail = 1.35;
export const rad = Math.PI / 180,
  limit = 65 * rad;
export const modes = [
  {
    name: "Catch the pole",
    question: "Which way should the cart move first?",
    tip: "Run with feedback, then try Manual. Move the cart under the falling bob with the arrow keys or the push buttons.",
    angle: 16,
    length: 0.8,
    force: 9,
    auto: true,
    delay: 0,
    amplitude: 0,
    frequency: 0,
  },
  {
    name: "Delayed feedback",
    question: "Can a late correction make things worse?",
    tip: "Compare a 0 ms run with 120 ms. Watch for growing swings after the cart overshoots.",
    angle: 8,
    length: 0.8,
    force: 8,
    auto: true,
    delay: 120,
    amplitude: 0,
    frequency: 0,
  },
  {
    name: "Kapitza drive",
    question: "Can shaking the pivot stabilize the pole?",
    tip: "Run at 16 Hz, then try 8 Hz. The same tilt can survive rapid shaking and fall under slower shaking.",
    angle: 12,
    length: 0.8,
    amplitude: 0.05,
    frequency: 16,
    auto: false,
    force: 0,
    delay: 0,
  },
];
export const clamp = (x, l, h) => Math.max(l, Math.min(h, x));
export function ratio(p) {
  return (2 * Math.PI * p.frequency * p.amplitude) ** 2 / (2 * g * p.length);
}
export function derivative([x, v, q, w], p, t, force) {
  const s = Math.sin(q),
    c = Math.cos(q),
    l = p.length;
  if (p.frequency) {
    const W = 2 * Math.PI * p.frequency;
    return [
      0,
      0,
      w,
      ((g - p.amplitude * W * W * Math.cos(W * t)) * s) / l - damping * w,
    ];
  }
  const a =
    (force - drag * v + m * s * (l * w * w - g * c) + m * damping * l * w * c) /
    (M + m * s * s);
  return [v, a, w, (g * s - a * c) / l - damping * w];
}
const shift = (z, k, h) => z.map((v, i) => v + h * k[i]);
export function rk4(z, p, t, F, h = dt) {
  const a = derivative(z, p, t, F),
    b = derivative(shift(z, a, h / 2), p, t + h / 2, F),
    c = derivative(shift(z, b, h / 2), p, t + h / 2, F),
    d = derivative(shift(z, c, h), p, t + h, F);
  return z.map((v, i) => v + (h * (a[i] + 2 * b[i] + 2 * c[i] + d[i])) / 6);
}
// Invert the cart dynamics, then place the poles of the upright linearization
// at -2, -2, -5, -5. The sensor delay acts on all four state variables.
export function control([x, v, q, w], l) {
  const kx = (100 * l) / g,
    kv = ((140 + damping * kx) * l) / g;
  const kq = g + l * (69 + damping * kv + kx),
    kw = l * (14 - damping + kv);
  const a = kx * x + kv * v + kq * q + kw * w,
    s = Math.sin(q),
    c = Math.cos(q);
  return clamp(
    (M + m * s * s) * a +
      drag * v -
      m * s * (l * w * w - g * c) -
      m * damping * l * w * c,
    -22,
    22,
  );
}
export class Trial {
  constructor(p) {
    this.p = { ...p };
    this.z = [0, 0, p.angle * rad, 0];
    this.tick = 0;
    this.lag = Math.round(p.delay / 1000 / dt);
    this.memory = Array(this.lag + 1).fill(this.z);
    this.history = [];
    this.F = 0;
    this.stop = "";
    this.sample();
  }
  get t() {
    return this.tick * dt;
  }
  get y() {
    return this.p.amplitude * Math.cos(2 * Math.PI * this.p.frequency * this.t);
  }
  sample() {
    this.history.push({ t: this.t, z: this.z, F: this.F, y: this.y });
  }
  step(push = 0) {
    if (this.stop) return;
    const past = this.memory[(this.tick + 1) % this.memory.length];
    this.F = (this.p.auto ? control(past, this.p.length) : 0) + push;
    this.z = rk4(this.z, this.p, this.t, this.F);
    this.tick++;
    this.memory[this.tick % this.memory.length] = this.z;
    if (Math.abs(this.z[2]) >= limit) this.stop = "Pole fell";
    else if (Math.abs(this.z[0]) >= rail) this.stop = "Track limit";
    else if (this.t >= 10) this.stop = "Held for 10 s";
    if (this.tick % 10 === 0 || this.stop) this.sample();
  }
}
