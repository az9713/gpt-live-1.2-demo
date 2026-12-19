import { Trial, modes, rad, ratio, dt, clamp } from "./physics.mjs";
import { instrument } from "./rig.mjs";
import { partner } from "./vision.mjs";
const $ = (id) => document.getElementById(id);
const glyph = {
  play: "M6 4L19 12L6 20Z",
  pause: "M8 5v14m8-14v14",
  reset: "M3 4v6h6M3 10a9 9 0 1 1 2 8",
  step: "M4 5l10 7L4 19ZM19 5v14",
  left: "M21 12H3m7-7-7 7 7 7",
  right: "M3 12h18m-7-7 7 7-7 7",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  sliders: "M3 7h5m4 0h9M8 4v6m-5 7h12m0-3v6m4-3h2",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1 -6 0a3 3 0 1 1 6 0",
  code: "M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16",
  wave: "M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4",
  pin: "M9 3h6l1 8 3 3v1H5v-1l3-3ZM12 15v7",
  down: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  x: "M6 6l12 12M6 18 18 6",
};
const icon = (name) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  glyph[name] +
  '"/></svg>';
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
const rig = $("rig"),
  draw = instrument(rig);
let mode = 0,
  config,
  trial,
  pin,
  graph = 0,
  run = false,
  blind = false,
  geometry,
  drag = false,
  press = 0,
  release = 0,
  clock = 0,
  last = 0,
  timeout,
  dirty = true;
function toast(msg) {
  $("toast").textContent = msg;
  clearTimeout(timeout);
  timeout = setTimeout(() => ($("toast").textContent = ""), 3800);
}
function modal(title, content) {
  if (run) toggle(false);
  $("title").textContent = title;
  $("body").innerHTML = content;
  if (!$("modal").open) $("modal").showModal();
  $("modal").scrollTop = 0;
}
let sheet = null;
function fourFrames() {
  if (sheet) {
    sheet = null;
    dirty = true;
    return;
  }
  if (trial.history.length < 4) return;
  toggle(false);
  const temp = document.createElement("canvas"),
    paint = instrument(temp);
  sheet = document.createElement("canvas");
  sheet.width = 1200;
  sheet.height = 650;
  const c = sheet.getContext("2d"),
    h = trial.history,
    n = h.length - 1;
  c.fillStyle = "#395067";
  c.fillRect(0, 0, 1200, 650);
  [
    0,
    Math.min(Math.round(n / 3), 36),
    Math.min(Math.round((n * 2) / 3), 102),
    n,
  ].forEach((i, j) => {
    const x = (j % 2) * 600,
      y = Math.floor(j / 2) * 325;
    paint({ ...h[i], p: config }, true);
    c.drawImage(temp, x + 1, y + 1, 598, 323);
    c.fillStyle = "#c9eaff";
    c.font = "bold 20px Consolas,monospace";
    c.fillText(j + 1 + "  " + h[i].t.toFixed(2) + " s", x + 26, y + 40);
  });
  dirty = true;
  ai.analyze();
}
function paintView() {
  if (sheet) rig.getContext("2d").drawImage(sheet, 0, 0);
  else geometry = draw(trial, blind);
}
const ai = partner({
  modal,
  // Only the listed UI controls. Never send trial data or slider values.
  controls: () => ({
    mode: ["Balance", "Delay", "Kapitza"][mode],
    view: sheet ? "four-frame comparison" : blind ? "blind test" : "rig",
    playback: $("play").textContent.trim(),
    speed: $("speed").value + "×",
    speeds: Array.from($("speed").options, (o) => o.value + "×").join(", "),
    graph: graph ? "Phase space" : "Time series",
    step: !$("step").disabled,
    frames: !$("sheet").disabled,
    recorded: !!trial.tick,
    pinned: !!pin,
    drag: !run && !trial.tick && !sheet,
    sliders: Array.from(
      $("fields").querySelectorAll('input[type="range"]'),
      (el) => defs[el.id][0],
    ).join(", "),
    controller: mode === 0 ? (config.auto ? "Auto balance" : "Manual") : "",
    mobile: matchMedia("(max-width: 850px)").matches,
  }),
  toast,
  icon,
  pose,
  mode: () => mode,
  blind: () => blind,
  sheet: () => !!sheet,
});
$("speed").addEventListener("change", () => {
  ai.sync();
  toast("Playback " + $("speed").value + "× · physics unchanged");
});
function pose(deg) {
  load(0);
  config.angle = deg;
  blind = true;
  controls();
  reset();
}
function load(n) {
  if ($("recording")) ai.action("leaveSample");
  mode = n;
  blind = false;
  config = { ...modes[mode] };
  pin = null;
  document
    .querySelectorAll('[data-go="mode"]')
    .forEach((b) =>
      b.setAttribute("aria-pressed", Number(b.dataset.id) === mode),
    );
  $("question").textContent = config.question;
  $("tip").textContent = config.tip;
  $("pushes").hidden = mode === 2;
  $("criteria").hidden = mode !== 2;
  $("xName").textContent = mode === 2 ? "Pivot height" : "Cart position";
  $("fName").textContent = mode === 2 ? "Drive ratio" : "Net input";
  controls();
  reset();
}
const defs = {
  angle: ["Initial tilt", -30, 30, 1, (v) => v + "°"],
  length: ["Rod length", 0.5, 1.1, 0.05, (v) => v.toFixed(2) + " m"],
  delay: ["Sensor delay", 0, 220, 5, (v) => v + " ms"],
  force: ["Push force", 1, 20, 0.5, (v) => v.toFixed(1) + " N"],
  frequency: ["Drive rate", 3, 25, 0.5, (v) => v.toFixed(1) + " Hz"],
  amplitude: ["Amplitude", 0, 0.08, 0.001, (v) => Math.round(v * 1000) + " mm"],
};
function controls() {
  let fields =
    mode === 2
      ? ["angle", "length", "frequency", "amplitude"]
      : mode === 1
        ? ["angle", "delay", "length", "force"]
        : ["angle", "length", "force"];
  $("fields").innerHTML =
    (mode === 0
      ? '<div class="pills"><button data-go="feedback" aria-pressed="' +
        config.auto +
        '">Auto balance</button><button data-go="manual" aria-pressed="' +
        !config.auto +
        '">Manual</button></div>'
      : "") +
    fields
      .map((id) => {
        const [title, min, max, step] = defs[id];
        return (
          '<label><span class="row">' +
          title +
          '<output id="' +
          id +
          'Value"></output></span><input aria-label="' +
          title +
          '" id="' +
          id +
          '" type="range" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '"></label>'
        );
      })
      .join("");
  fields.forEach((id) => {
    updateField(id);
    $(id).oninput = (e) => {
      config[id] = Number(e.target.value);
      updateField(id);
      if (id === "force") trial.p.force = config.force;
      else reset();
    };
  });
}
function updateField(id) {
  const [, min, max, , fmt] = defs[id];
  $(id).value = config[id];
  $(id).style.setProperty(
    "--v",
    (100 * (config[id] - min)) / (max - min) + "%",
  );
  $(id + "Value").textContent = fmt(config[id]);
}
function reset() {
  sheet = null;
  $("firstFrame").hidden = true;
  trial = new Trial(config);
  release = 0;
  stopPush();
  clock = 0;
  toggle(false);
  $("blind").setAttribute("aria-pressed", blind);
  $("criteria").textContent = "Γ = " + ratio(config).toFixed(2);
}
function toggle(on) {
  if (on) sheet = null;
  run = on;
  last = performance.now();
  dirty = true;
  if (!run) stopPush();
  $("play").innerHTML =
    icon(run ? "pause" : "play") +
    (run ? "Pause" : trial.stop ? "Retry" : "Run");
  $("step").disabled = run || !!trial.stop;
  $("status").textContent =
    (run ? "Running" : trial.stop || (trial.tick ? "Paused" : "Ready")) +
    (blind ? " · Blind" : "");
  $("status").style.color = run
    ? "var(--mint)"
    : trial.stop && trial.t < 10
      ? "var(--fire)"
      : "var(--ice)";
}
function play() {
  if (trial.stop) reset();
  toggle(!run);
}
function push(s) {
  if (mode === 2 || trial.stop || $("modal").open) return;
  if (!run) toggle(true);
  press = s;
  release = trial.t + 0.085;
  document
    .querySelectorAll("[data-push]")
    .forEach((b) => b.classList.toggle("held", +b.dataset.push === s));
}
function stopPush() {
  if (press) {
    release = Math.max(release, trial.t);
    lastPress = press;
  }
  press = 0;
  document
    .querySelectorAll("[data-push]")
    .forEach((b) => b.classList.remove("held"));
}
let lastPress = 0;
function advance(n) {
  for (let i = 0; i < n && !trial.stop; i++)
    trial.step((press || (trial.t < release ? lastPress : 0)) * config.force);
  if (trial.stop || !run) toggle(false);
  dirty = true;
}
function render() {
  paintView();
  // First 1/60 s of simulated time, independent of monitor or playback speed.
  // This result stays outside the video and the coach's control updates.
  const first = trial.history[2];
  if (blind && first && $("firstFrame").hidden) {
    const mm = (first.z[0] - trial.history[0].z[0]) * 1000;
    $("firstResult").textContent =
      "First 1/60 s · " +
      (Math.abs(mm) < 0.005
        ? "No measurable cart motion."
        : "Cart moved " +
          Math.abs(mm).toFixed(2) +
          " mm " +
          (mm < 0 ? "left" : "right") +
          ".") +
      " Did the prediction match?";
    $("firstFrame").hidden = false;
  }
  $("sheet").disabled = trial.history.length < 4;
  const sheetTitle = sheet ? "Back to rig" : "4 frames";
  if ($("sheet").textContent !== sheetTitle)
    $("sheet").textContent = sheetTitle;
  const [x, , q, w] = trial.z;
  $("theta").textContent = (q / rad).toFixed(1) + "°";
  $("omega").textContent = (w / rad).toFixed(1) + "°/s";
  $("pos").textContent =
    (mode === 2 ? trial.y : x).toFixed(blind && trial.tick === 20 ? 5 : 3) +
    " m";
  $("netForce").textContent =
    mode === 2 ? ratio(config).toFixed(2) : trial.F.toFixed(1) + " N";
  $("pin").disabled = !pin && !trial.tick;
  $("csv").disabled = !trial.tick;
  chart();
  dirty = false;
}
function animate(now) {
  if (run) {
    clock +=
      Math.min(0.1, Math.max(0, (now - last) / 1000)) *
      Number($("speed").value);
    const n = Math.floor(clock / dt);
    clock -= n * dt;
    if (n) advance(n);
  }
  last = now;
  if (dirty) render();
  requestAnimationFrame(animate);
}
// Paused poses also need fresh frames after a remote viewer joins.
setInterval(() => {
  if (ai.sending() && !run) paintView();
}, 150);
new ResizeObserver(() => (dirty = true)).observe($("chart"));
function chart() {
  const el = $("chart"),
    c = el.getContext("2d"),
    w = el.clientWidth,
    h = Math.max(118, Math.round(w * 0.18)),
    d = Math.min(2, devicePixelRatio);
  if (!w) return;
  if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) {
    el.style.height = h + "px";
    el.width = Math.round(w * d);
    el.height = Math.round(h * d);
  }
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h);
  const a = trial.history,
    b = pin?.data || [],
    all = a.concat(b);
  const peak = (f, min) => Math.max(min, ...all.map((r) => Math.abs(f(r))));
  const angle = (r) => r.z[2] / rad,
    velocity = (r) => r.z[3] / rad;
  const angleScale = Math.ceil(peak(angle, 20) / 10) * 10;
  const top = graph ? Math.ceil(peak(velocity, 40) / 20) * 20 : angleScale;
  const end = graph ? angleScale : Math.max(2, Math.ceil(peak((r) => r.t, 2)));
  const x = (v) => 42 + (w - 60) * (graph ? (v + end) / (2 * end) : v / end);
  const y = (v) => 10 + (h - 35) * (0.5 - (0.5 * v) / top);
  c.lineWidth = 1;
  c.font = "11px Consolas, monospace";
  c.fillStyle = "#91a8bb";
  function segment(x1, y1, x2, y2, col) {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.strokeStyle = col;
    c.stroke();
  }
  for (let i = 0; i <= 4; i++) {
    const v = (i / 4) * (graph ? end * 2 : end) - (graph ? end : 0),
      u = top - (i / 2) * top;
    segment(42, y(u), w - 18, y(u), i === 2 ? "#486072" : "#203342");
    segment(x(v), 10, x(v), h - 25, "#243849");
    c.textAlign = "center";
    c.fillText(+v.toFixed(2) + (graph ? "°" : "s"), x(v), h - 7);
    if (i % 2 === 0) {
      c.textAlign = "right";
      c.fillText(u + (graph ? "" : "°"), 36, y(u) + 4);
    }
  }
  function plot(arr, color, dash = []) {
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.setLineDash(dash);
    for (const r of arr)
      c.lineTo(x(graph ? angle(r) : r.t), y(graph ? velocity(r) : angle(r)));
    c.stroke();
    c.setLineDash([]);
    const r = arr.at(-1);
    if (r) {
      c.beginPath();
      c.arc(
        x(graph ? angle(r) : r.t),
        y(graph ? velocity(r) : angle(r)),
        3.5,
        0,
        7,
      );
      c.fillStyle = color;
      c.fill();
    }
  }
  plot(b, "#70cded", [5, 4]);
  plot(a, "#ff9b56");
  $("legend").textContent =
    (graph ? "Angular velocity (°/s) vs tilt (°)" : "Tilt (°) vs time (s)") +
    (pin
      ? " · Dashed blue = " + pin.label
      : " · Pin a run to compare a second trial.");
  $("pin").innerHTML = icon("pin") + (pin ? "Unpin" : "Pin run");
  document
    .querySelectorAll('[data-go="graph"]')
    .forEach((b) =>
      b.setAttribute("aria-pressed", Number(b.dataset.id) === graph),
    );
}
function pinRun() {
  if (!pin) {
    const label =
      mode === 2
        ? config.frequency +
          " Hz, " +
          Math.round(config.amplitude * 1000) +
          " mm"
        : config.auto
          ? "auto, " + config.delay + " ms"
          : "manual";
    pin = {
      data: trial.history.slice(),
      label: label + ", " + config.angle + "°, " + config.length + " m",
    };
    toast("Pinned. Change a setting or reset and run again.");
  } else pin = null;
  dirty = true;
}
function csv() {
  const rows = trial.history.map((r) =>
    [r.t, ...r.z, r.y, r.F].map((x) => x.toFixed(7)).join(","),
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      ["t_s,x_m,v_m_s,theta_rad,omega_rad_s,pivot_y_m,F_N\n" + rows.join("\n")],
      { type: "text/csv" },
    ),
  );
  a.download = "pendulum-" + (mode + 1) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function guide() {
  modal(
    "Three ways to balance",
    '<h3>01 · Move under the bob</h3><p>Drag the orange mass or adjust the starting tilt, then run. The cyan arrow shows cart force. Try Manual and use ← or → to catch the pole. Hold it for 10 simulated seconds. A tilt of 65° or a cart position of ±1.35 m ends the trial.</p><h3>02 · Delay the feedback</h3><p>Run at 0 ms, pin the trace, then try 120 ms. Look for the loop spiraling outward in phase space. Pinning preserves only the run up to that moment. Choose 4 frames to freeze a sequence for visual comparison.</p><h3>03 · Shake the pivot</h3><p>With the cart locked, the pivot travels vertically. At high frequency and small amplitude, upright stabilization is predicted for Γ = (2πfa)² / (2gL) greater than 1. This is an approximation. Compare 8 and 16 Hz at 0.1× speed.</p><p>Space runs or pauses. R resets. The step button advances 1/60 s. Adjusting the geometry, delay or drive resets the trial. Choose a speed beneath the rig, from 0.1× to 1.5×. Force and playback speed can change while running. Playback changes how quickly you watch the same physics.</p><p><a href="https://github.com/az9713/gpt-live-1.2-demo/tree/main/projects/physics" target="_blank" rel="noopener">Physics, numerical tests and API guide ↗</a></p>',
  );
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-go]");
  if (!b) return;
  const op = b.dataset.go;
  switch (op) {
    case "mode":
      load(Number(b.dataset.id));
      break;
    case "graph":
      graph = Number(b.dataset.id);
      dirty = true;
      break;
    case "play":
      play();
      break;
    case "sheet":
      fourFrames();
      break;
    case "step":
      sheet = null;
      advance(20);
      break;
    case "reset":
      reset();
      break;
    case "defaults":
      load(mode);
      break;
    case "feedback":
    case "manual":
      config.auto = op === "feedback";
      controls();
      reset();
      break;
    case "pin":
      pinRun();
      break;
    case "csv":
      csv();
      break;
    case "close":
      $("modal").close();
      break;
    case "zoom":
      document.querySelector(".scope").classList.toggle("expanded");
      break;
    case "guide":
      guide();
      break;
    case "newPose":
    case "blind":
      sheet = null;
      $("firstFrame").hidden = true;
      if (blind && op === "blind") {
        blind = false;
        $("blind").setAttribute("aria-pressed", "false");
        toggle(run);
      } else {
        pose(
          (Math.random() < 0.5 ? -1 : 1) *
            (12 + Math.floor(Math.random() * 16)),
        );
        if (ai.sending())
          toast("New blind pose · GPT-Live is checking the rig.");
        ai.challenge();
      }
      break;
    default:
      ai.action(op);
  }
});
function tilt(e) {
  const rect = rig.getBoundingClientRect(),
    k = Math.min(rect.width / 1200, rect.height / 650);
  const x = (e.clientX - rect.left - rect.width / 2) / k + 600,
    y = (e.clientY - rect.top - rect.height / 2) / k + 325;
  if (!drag && Math.hypot(x - geometry.x, y - geometry.y) > 70) return false;
  config.angle = clamp(
    Math.round(Math.atan2(x - geometry.px, geometry.py - y) / rad),
    -30,
    30,
  );
  updateField("angle");
  reset();
  return true;
}
rig.onpointerdown = (e) => {
  if (!sheet && !run && !trial.tick && geometry && tilt(e)) {
    drag = true;
    rig.setPointerCapture(e.pointerId);
  }
};
rig.onpointermove = (e) => {
  if (drag) tilt(e);
};
rig.onlostpointercapture = () => (drag = false);
document.querySelectorAll("[data-push]").forEach((b) => {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    push(+b.dataset.push);
  };
  b.onlostpointercapture = stopPush;
  b.onclick = (e) => {
    if (!e.detail) {
      push(+b.dataset.push);
      stopPush();
    }
  };
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape")
    document.querySelector(".scope").classList.remove("expanded");
  if (
    $("modal").open ||
    $("addTime").open ||
    e.target.matches("select,input,textarea,audio") ||
    e.metaKey ||
    e.altKey ||
    e.ctrlKey
  )
    return;
  if (!["ArrowRight", "ArrowLeft", " ", "r", "R"].includes(e.key)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (e.key === " ") play();
  else if (e.key.toLowerCase() === "r") reset();
  else push(e.key === "ArrowRight" ? 1 : -1);
});
document.addEventListener("keyup", (e) => {
  if (e.key.startsWith("Arrow")) stopPush();
});
window.addEventListener("blur", stopPush);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) toggle(false);
});
load(0);
render();
requestAnimationFrame(animate);
