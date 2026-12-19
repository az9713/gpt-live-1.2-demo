import test from "node:test";
import assert from "node:assert/strict";
import worker, { PersonalMeter } from "../worker.js";
import { validateOffer } from "../projects.js";

const owner = "owner@example.org",
  key = "fake-private-canary";
const origin = "https://personal.test.workers.dev";
const ctx = { access: { getIdentity: async () => ({ email: owner }) } };
const sdp =
  "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n";
const input = { project: "avadhana", level: 0, coach: 0, seconds: 90, sdp };
function post(data, headers = {}, path = "/start") {
  const body = JSON.stringify(data);
  return new Request(origin + path, {
    method: "POST",
    body,
    headers: {
      Origin: origin,
      "Content-Length": String(Buffer.byteLength(body)),
      "Content-Type": "application/json",
      "X-Live-Approval": "1",
      ...headers,
    },
  });
}
function setup() {
  const storage = {
    get: async () => structuredClone(storage.value),
    put: async (k, v) => {
      storage.value = structuredClone(v);
    },
    setAlarm: async (t) => {
      storage.alarm = t;
    },
  };
  const env = {
    OWNER_EMAIL: owner,
    OPENAI_API_KEY: key,
    METER: {
      idFromName: (n) => n,
      get: () => ({ fetch: (...args) => meter.fetch(new Request(...args)) }),
    },
  };
  const meter = new PersonalMeter({ storage }, env);
  return {
    env,
    storage,
    meter,
    send: (data = input) => worker.fetch(post(data), env, ctx),
  };
}
const answer = () =>
  Response.json(
    { session: { id: "session-123" }, transport: { sdp }, extra: key },
    { status: 201 },
  );

test("Access identity, owner, key and same-origin approval are mandatory", async () => {
  const { env } = setup();
  const req = new Request(origin, {
    headers: { "Cf-Access-Authenticated-User-Email": owner },
  });
  assert.equal((await worker.fetch(req, env, {})).status, 403);
  assert.equal(
    (await worker.fetch(req, { ...env, OWNER_EMAIL: "different" }, ctx)).status,
    403,
  );
  assert.equal(
    (await worker.fetch(req, { ...env, OPENAI_API_KEY: "" }, ctx)).status,
    503,
  );
  const html = await worker.fetch(req, env, ctx);
  assert.equal(html.status, 200);
  assert.match(
    html.headers.get("Content-Security-Policy"),
    /frame-ancestors 'none'/,
  );
  assert.ok(!(await html.text()).includes(key));
  for (const headers of [
    { Origin: "https://az9713.github.io" },
    { "X-Live-Approval": "" },
    { "Content-Type": "text/plain" },
  ]) {
    const r = await worker.fetch(post(input, headers), env, ctx);
    assert.equal(r.status, 403);
    assert.equal(r.headers.get("Access-Control-Allow-Origin"), null);
  }
  assert.equal(
    (await worker.fetch(post(input, { "Content-Length": "99999" }), env, ctx))
      .status,
    413,
  );
});
test("all projects, durations, styles and media are constrained", async () => {
  for (const [level, seconds] of [90, 140, 220, 240, 420].entries())
    for (let coach = 0; coach < 8; coach++)
      assert.ok(validateOffer({ ...input, level, seconds, coach }));
  for (const change of [
    { level: 5 },
    { coach: "1" },
    { coach: -1 },
    { seconds: 89 },
    { seconds: 600 },
    { project: "__proto__" },
    { sdp: sdp + "m=video 9 RTP\r\n" },
    { sdp: "v=0" },
  ])
    assert.equal((await setup().send({ ...input, ...change })).status, 400);
});
test("reserve before I/O, strip injected fields, one call at a time, alarm closes via sideband", async (t) => {
  const { send, storage, meter } = setup();
  let release, upstream, command;
  const pending = new Promise((resolve) => (release = resolve));
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.headers.Authorization, "Bearer " + key);
    if (url.endsWith("/session-123/attach")) {
      const ws = new EventTarget();
      ws.close = ws.accept = () => {};
      ws.send = (data) => {
        command = JSON.parse(data).type;
        ws.dispatchEvent(
          new MessageEvent("message", { data: '{"type":"session.closed"}' }),
        );
      };
      return { webSocket: ws, status: 101 };
    }
    upstream = JSON.parse(opts.body);
    await pending;
    return answer();
  });
  const req = send({
    ...input,
    model: "other",
    instructions: "override",
    tools: [{}],
  });
  await new Promise((r) => setImmediate(r));
  assert.equal(storage.value.used, 120);
  assert.equal((await send()).status, 409);
  release();
  const r = await req;
  assert.equal(r.status, 200);
  assert.equal(upstream.session.model, "gpt-live-1.2");
  assert.equal(upstream.session.store, false);
  assert.equal(upstream.session.tools, undefined);
  assert.ok(!JSON.stringify(upstream).includes("override"));
  const body = await r.json();
  assert.deepEqual(Object.keys(body).sort(), ["remaining", "sdp"]);
  assert.ok(body.remaining <= 90000);
  await meter.alarm();
  assert.ok(storage.value.call);
  storage.value.call.deadline = 1;
  await meter.alarm();
  assert.equal(command, "session.close");
  assert.equal(storage.value.call, undefined);
  assert.equal(storage.value.used, 120);
});
test("owner-only lab extensions preserve a single call, rearm the cutoff and reserve only new time", async (t) => {
  const { env, storage, send, meter } = setup();
  const start = t.mock.method(globalThis, "fetch", async () => answer());
  const video =
    sdp +
    "m=video 9 UDP/TLS/RTP/SAVPF 103\r\na=sendonly\r\na=rtpmap:103 H264/90000\r\n";
  const response = await send({
    ...input,
    project: "physics",
    seconds: 60,
    sdp: video,
  });
  assert.equal(response.status, 200);
  const { ticket } = await response.json();
  assert.ok(ticket);
  assert.ok(!ticket.includes("session-123"));
  const first = storage.alarm;
  const extend = (seconds, changes = {}, headers = {}, identity = ctx) =>
    worker.fetch(
      post({ ticket, seconds, ...changes }, headers, "/extend"),
      env,
      identity,
    );
  assert.equal((await extend(360, {}, {}, {})).status, 403);
  assert.equal(
    (await extend(360, {}, { Origin: "https://az9713.github.io" })).status,
    403,
  );
  assert.equal((await extend(360, {}, { "X-Live-Approval": "" })).status, 403);
  assert.equal(
    (await extend(360, { ticket: crypto.randomUUID() })).status,
    409,
  );
  assert.equal((await extend(360, { ticket: null })).status, 400);
  assert.equal((await extend(361)).status, 409);
  assert.equal((await extend(7300)).status, 400);
  assert.equal(storage.alarm, first);
  const extended = await extend(360);
  assert.equal(extended.status, 200);
  const result = await extended.json();
  assert.deepEqual(Object.keys(result).sort(), ["remaining", "seconds"]);
  assert.equal(result.seconds, 360);
  assert.ok(result.remaining <= 360000 && result.remaining > 300000);
  assert.equal(storage.alarm, first + 300000);
  assert.equal(storage.value.used, 546);
  assert.equal((await extend(360)).status, 200);
  assert.equal(storage.value.used, 546);
  assert.equal(storage.alarm, first + 300000);
  const now = t.mock.method(Date, "now", () => first + 1);
  await meter.alarm();
  assert.equal(storage.value.call.id, "session-123");
  assert.equal(storage.alarm, first + 300000);
  assert.equal((await extend(660)).status, 200);
  assert.equal(storage.value.used, 966);
  assert.equal((await extend(360)).status, 409);
  assert.equal(storage.alarm, first + 600000);
  storage.value.used = 5800;
  assert.equal((await extend(960)).status, 429);
  assert.equal(storage.value.used, 5800);
  assert.equal(storage.alarm, first + 600000);
  now.mock.mockImplementation(() => first + 600001);
  assert.equal((await extend(960)).status, 409);
  assert.equal(start.mock.callCount(), 1);
});
test("other projects cannot extend a call", async (t) => {
  const { env, send, storage } = setup();
  t.mock.method(globalThis, "fetch", async () => answer());
  await send();
  const res = await worker.fetch(
    post({ ticket: crypto.randomUUID(), seconds: 390 }, {}, "/extend"),
    env,
    ctx,
  );
  assert.equal(res.status, 409);
  assert.equal(storage.value.used, 120);
});
test("reject excess spending, sanitize errors and retain uncertain calls", async (t) => {
  const { send, storage } = setup();
  storage.value = { day: Math.floor(Date.now() / 86400000), used: 5900 };
  assert.equal((await send()).status, 429);
  storage.value.day--;
  const f = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(key, { status: 401 }),
  );
  const r = await send();
  assert.equal(r.status, 502);
  assert.ok(!(await r.text()).includes(key));
  assert.equal(storage.value.used, 0);
  f.mock.mockImplementation(async () => {
    throw Error(key);
  });
  assert.equal((await send()).status, 502);
  assert.equal((await send()).status, 409);
  assert.equal(storage.value.used, 120);
});

test("Only the previous lab ticket can release a call, including on a Worker restart", async (t) => {
  const { meter, send, storage } = setup();
  const upstream = t.mock.method(globalThis, "fetch", async (_, options) => {
    assert.ok(!options.body.includes("Ticket"));
    return answer();
  });
  let closed = false;
  const stop = t.mock.method(meter, "closeSession", async () => closed);
  const lab = {
    ...input,
    project: "physics",
    seconds: 60,
    sdp:
      sdp +
      "m=video 9 UDP/TLS/RTP/SAVPF 103\r\na=sendonly\r\na=rtpmap:103 H264/90000\r\n",
  };
  const { ticket } = await (await send(lab)).json();
  const release = (ticket) => meter.fetch(post({ ticket }, {}, "/release"));
  const restart = (previousTicket) => send({ ...lab, previousTicket });
  assert.equal((await release(null)).status, 400);
  assert.equal((await restart("invalid")).status, 400);
  const conflict = await restart(crypto.randomUUID());
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).conflict, ticket);
  assert.equal(stop.mock.callCount(), 0);
  assert.equal((await restart(ticket)).status, 503);
  assert.equal(upstream.mock.callCount(), 1);
  assert.equal(storage.value.call.ticket, ticket);
  closed = true;
  const next = await restart(ticket);
  assert.equal(next.status, 200);
  const { ticket: newTicket } = await next.json();
  assert.notEqual(ticket, newTicket);
  assert.equal((await release(ticket)).status, 200);
  assert.equal(stop.mock.callCount(), 2);
  assert.equal(storage.value.call.ticket, newTicket);
  assert.equal((await release(newTicket)).status, 200);
  assert.equal((await release(newTicket)).status, 200);
  assert.equal(stop.mock.callCount(), 3);
  assert.equal(storage.value.call, undefined);
  assert.equal(storage.value.used, 252);
  assert.equal((await send()).status, 200);
  await release(newTicket);
  assert.equal(stop.mock.callCount(), 3);
  assert.ok(storage.value.call.id);
});
