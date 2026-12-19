// Optional loopback runner. Only the dedicated browser route can request a call.
import http from "node:http";
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";
import { approvalPage } from "../../gateway/worker.js";
import { PersonalMeter } from "../../gateway/meter.js";

const dir = fileURLToPath(new URL(".", import.meta.url));
const physics = process.argv.includes("--physics");
const project = physics ? "physics" : "academy";
const port = physics ? 8803 : 8802;
const host = "127.0.0.1:" + port;
const origin = "http://" + host;
const keyPath =
  process.argv.slice(2).find((p) => p !== "--physics") ||
  (physics
    ? fileURLToPath(new URL("../physics/.env", import.meta.url))
    : dir + ".env");
const key = existsSync(keyPath)
  ? parseEnv(readFileSync(keyPath, "utf8")).OPENAI_API_KEY?.trim()
  : "";
const meterPath = physics
  ? fileURLToPath(new URL("../physics/usage.local", import.meta.url))
  : dir + "usage.local";
let operation = Promise.resolve(),
  alarm;
function exclusive(fn) {
  const next = operation.then(fn);
  operation = next.catch(() => {});
  return next;
}
const storage = {
  get: async () =>
    existsSync(meterPath)
      ? JSON.parse(readFileSync(meterPath, "utf8"))
      : undefined,
  put: async (_, value) => {
    writeFileSync(meterPath + ".tmp", JSON.stringify(value), { mode: 0o600 });
    renameSync(meterPath + ".tmp", meterPath);
  },
  setAlarm: async (t) => {
    clearTimeout(alarm);
    alarm = setTimeout(
      () =>
        exclusive(() => meter.alarm()).catch(() =>
          storage.setAlarm(Date.now() + 30000),
        ),
      Math.max(0, t - Date.now()),
    );
  },
};
class LoopbackMeter extends PersonalMeter {
  closeSession(id) {
    return new Promise((resolve) => {
      const ws = new WebSocket(
        "wss://api.openai.com/v1/live/sessions/" +
          encodeURIComponent(id) +
          "/attach",
        { headers: { Authorization: "Bearer " + key }, handshakeTimeout: 8000 },
      );
      const timeout = setTimeout(() => finish(false), 12000);
      function finish(ok) {
        clearTimeout(timeout);
        resolve(ok);
        ws.terminate();
      }
      ws.on("open", () =>
        ws.send(
          JSON.stringify({
            type: "session.close",
            event_id: crypto.randomUUID(),
          }),
        ),
      );
      ws.on("message", (raw) => {
        try {
          if (JSON.parse(raw).type === "session.closed") finish(true);
        } catch {}
      });
      ws.on("unexpected-response", (_, r) => {
        r.resume();
        finish([404, 410].includes(r.statusCode));
      });
      ws.on("error", () => {
        clearTimeout(timeout);
        resolve(false);
      });
      ws.on("close", () => {
        clearTimeout(timeout);
        resolve(false);
      });
    });
  }
}
const meter = new LoopbackMeter({ storage }, { OPENAI_API_KEY: key });
const assets = new Set(
  physics
    ? [
        "/physics/index.html",
        "/physics/mark.svg",
        "/physics/app.js",
        "/physics/style.css",
        "/physics/rig.mjs",
        "/physics/physics.mjs",
        "/physics/vision.mjs",
        "/physics/timing.mjs",
        "/physics/extend.mjs",
        "/physics/example.mp3",
        "/shared/gateway.js",
      ]
    : [
        "/academy/index.html",
        "/academy/app.js",
        "/academy/style.css",
        "/academy/roles.mjs",
        "/academy/session.mjs",
        "/academy/visual.mjs",
        "/academy/sample.mp3",
        "/academy/sample.json",
        "/academy/mark.svg",
        "/shared/gateway.js",
      ],
);
const mime = {
  html: "text/html; charset=utf-8",
  css: "text/css",
  js: "text/javascript",
  mjs: "text/javascript",
  mp3: "audio/mpeg",
  json: "application/json",
  svg: "image/svg+xml",
};
const server = http.createServer(async (req, res) => {
  const send = (status, data, type = "text/plain") => {
    res.writeHead(status, { "Content-Type": type });
    res.end(data);
  };
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; media-src 'self' blob:",
  );
  try {
    if (
      req.headers.host !== host ||
      req.headers.forwarded ||
      req.headers["x-forwarded-for"]
    )
      return send(403, "Loopback only");
    const path = req.url;
    if (req.method === "GET") {
      if (path === "/") {
        res.writeHead(302, { Location: "/" + project + "/" });
        return res.end();
      }
      if (path === "/approve") {
        if (!key)
          return send(503, "Configure the local server key and restart.");
        const page = approvalPage(origin);
        for (const [k, v] of page.headers) res.setHeader(k, v);
        return send(200, await page.text(), "text/html; charset=utf-8");
      }
      const asset =
        path === "/" + project + "/" ? "/" + project + "/index.html" : path;
      if (!assets.has(asset)) return send(404, "Unknown asset");
      let data = readFileSync(new URL("../../docs" + asset, import.meta.url));
      if (asset.endsWith(".html"))
        data = data
          .toString()
          .replace(
            'data-runner="cloud"',
            'data-runner="' + (key ? "local" : "offline") + '"',
          );
      return send(200, data, mime[asset.split(".").pop()]);
    }
    if (
      !key ||
      req.method !== "POST" ||
      !(
        ["/start", "/stop"].includes(path) ||
        (physics && ["/extend", "/release"].includes(path))
      ) ||
      req.headers.origin !== origin ||
      req.headers["x-live-approval"] !== "1" ||
      req.headers["content-type"] !== "application/json"
    )
      return send(403, "Owner approval required");
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 50000) return send(413, "Too large");
    }
    if (path === "/start" && JSON.parse(body).project !== project)
      return send(400, "Unknown project");
    const reply = await exclusive(() =>
      meter.fetch(new Request(origin + path, { method: "POST", body })),
    );
    return send(reply.status, await reply.text(), "application/json");
  } catch {
    return send(503, "Request unavailable");
  }
});
server.listen(port, "127.0.0.1", async () => {
  console.log(
    "Studio at " +
      origin +
      "/" +
      project +
      "/ · " +
      (key ? "local approval" : "sample only"),
  );
  const previous = await storage.get();
  if (previous?.call && key) await storage.setAlarm(previous.call.deadline);
});
