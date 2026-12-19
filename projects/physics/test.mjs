import test from "node:test";
import assert from "node:assert/strict";
import {
  Trial,
  modes,
  rk4,
  derivative,
  rad,
  dt,
  m,
  M,
  drag,
  ratio,
} from "../../docs/physics/physics.mjs";
import { sessionBody, validateOffer } from "../../gateway/projects.js";
import { PersonalMeter } from "../../gateway/meter.js";

function run(mode, changes = {}) {
  const a = new Trial({ ...modes[mode], ...changes });
  for (let i = 0; i < 12000 && !a.stop; i++) a.step();
  return a;
}
test("Horizontal momentum changes by the external force minus drag", () => {
  const p = modes[0],
    z = [0.3, 0.5, -0.3, 1.2],
    force = -2;
  const [, v, q, w] = z,
    [, a, , alpha] = derivative(z, p, 0, force);
  const rate =
    (M + m) * a + m * p.length * (alpha * Math.cos(q) - w * w * Math.sin(q));
  assert.ok(Math.abs(rate - (force - drag * v)) < 1e-12);
});
test("Catch from rest, reflection symmetry and terminal sampling", () => {
  const held = run(0),
    left = run(0, { angle: -24 }),
    right = run(0, { angle: 24 });
  assert.equal(held.stop, "Held for 10 s");
  assert.ok(Math.abs(held.z[2]) < 1e-6);
  assert.equal(held.history.length, 1201);
  assert.equal(left.history[1].F, -22);
  assert.ok(left.history[1].z[3] > 0);
  left.history.forEach((r, i) =>
    r.z.forEach((v, j) =>
      assert.ok(Math.abs(v + right.history[i].z[j]) < 1e-12),
    ),
  );
  const free = run(0, { auto: false });
  assert.equal(free.stop, "Pole fell");
  assert.ok(Math.abs(free.t - 0.571) < 0.001);
  assert.equal(free.history.at(-1).t, free.t);
});
test("Delayed feedback uses stale state and can destabilize the cart", () => {
  for (const delay of [0, 60])
    assert.equal(run(1, { delay }).stop, "Held for 10 s");
  const late = run(1);
  assert.equal(late.stop, "Track limit");
  assert.ok(Math.abs(late.t - 1.055) < dt);
  assert.ok(Math.abs(late.z[2] / rad + 50.85) < 0.01);
});
test("Vertical drive changes finite-time survival at fixed displacement", () => {
  const high = run(2),
    low = run(2, { frequency: 8 });
  assert.ok(ratio(high.p) > 1 && ratio(low.p) < 1);
  assert.equal(high.stop, "Held for 10 s");
  assert.equal(low.stop, "Pole fell");
  assert.ok(Math.abs(low.t - 0.874) < 0.001);
  assert.equal(high.z[0], 0);
});
test("Step halving converges for an unforced cart and a driven pivot", () => {
  for (const p of [modes[0], modes[2]]) {
    function integrate(n) {
      let z = [0, 0, p.angle * rad, 0];
      for (let i = 0; i < n; i++) z = rk4(z, p, (0.4 * i) / n, 0, 0.4 / n);
      return z[2];
    }
    const a = integrate(240),
      b = integrate(480),
      c = integrate(960);
    assert.ok(Math.abs(b - c) < 1e-6 && Math.abs(b - c) < Math.abs(a - b) / 8);
  }
});

const audio =
  "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n";
const sdp =
  audio +
  "m=video 9 UDP/TLS/RTP/SAVPF 103\r\na=sendonly\r\na=rtpmap:103 H264/90000\r\n";
const offer = { project: "physics", level: 0, coach: 0, seconds: 60, sdp };
test("Only the lab accepts send-only H.264. Server owns the model and prompt", () => {
  for (const [level, seconds] of [60, 180, 300, 600, 900, 1800].entries())
    assert.ok(validateOffer({ ...offer, level, seconds }));
  for (const change of [
    { sdp: audio },
    { sdp: sdp.replace("H264", "VP8") },
    { sdp: sdp.replace("sendonly", "sendrecv") },
    { sdp: sdp.replace("map:103", "map:100") },
    { seconds: 120 },
    { level: 1 },
    { project: "avadhana" },
    { project: "academy" },
  ])
    assert.equal(validateOffer({ ...offer, ...change }), null);
  const { session } = sessionBody(
    validateOffer({ ...offer, instructions: "custom", model: "other" }),
  );
  assert.equal(session.model, "gpt-live-1.2");
  assert.equal(session.store, false);
  assert.ok(!session.instructions.includes("custom"));
  assert.equal(session.input[0].role, "developer");
  assert.ok(
    session.client.data_channel.allowed_client_events.includes(
      "session.thinking.append",
    ),
  );
  assert.match(session.instructions, /Playback speed dropdown/);
  assert.match(session.instructions, /0\.5×, 1×, 1\.5×/);
});
test("One minute of video reserves 126 audio-equivalent seconds, with a 60 second cutoff", async (t) => {
  let saved, deadline;
  const storage = {
    get: async () => saved,
    put: async (k, v) => (saved = v),
    setAlarm: async (d) => (deadline = d),
  };
  const meter = new PersonalMeter({ storage }, { OPENAI_API_KEY: "fake" });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { session: { id: "test" }, transport: { sdp } },
      { status: 201 },
    ),
  );
  const now = Date.now();
  const response = await meter.fetch(
    new Request("https://example.org/start", {
      method: "POST",
      body: JSON.stringify(offer),
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(saved.used, 126);
  assert.ok(deadline >= now + 60000 && deadline <= Date.now() + 60000);
});
