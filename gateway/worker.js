import { projects, validateOffer } from "./projects.js";
export { PersonalMeter } from "./meter.js";

const SITE = "https://az9713.github.io";
const baseHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=()",
};
const error = (message, status) =>
  new Response(message, { status, headers: baseHeaders });

export default {
  async fetch(req, env, ctx) {
    try {
      // Only the platform supplies ctx.access. Never trust client identity headers.
      const identity = await ctx.access?.getIdentity();
      if (
        !env.OWNER_EMAIL?.trim() ||
        !identity?.email ||
        identity.email.toLowerCase() !== env.OWNER_EMAIL.trim().toLowerCase()
      )
        return error(
          "Owner sign-in required. Check Cloudflare Access and OWNER_EMAIL.",
          403,
        );
      if (!env.OPENAI_API_KEY?.trim())
        return error("Add the OpenAI secret in your Worker settings.", 503);
      const url = new URL(req.url);
      if (req.method === "GET" && url.pathname === "/") return approvalPage();
      if (req.method !== "POST" || !["/start", "/stop"].includes(url.pathname))
        return error("Unknown request.", 404);
      if (
        req.headers.get("Origin") !== url.origin ||
        req.headers.get("Content-Type") !== "application/json" ||
        req.headers.get("X-Live-Approval") !== "1"
      )
        return error("Use the gateway confirmation window.", 403);
      const size = Number(req.headers.get("Content-Length"));
      if (!size || size > 50000) return error("Invalid request size.", 413);
      let data = {};
      if (url.pathname === "/start") {
        data = validateOffer(await req.json().catch(() => null));
        if (!data) return error("Invalid audio offer.", 400);
      }
      const stub = env.METER.get(env.METER.idFromName("personal"));
      const result = await stub.fetch("https://meter.internal" + url.pathname, {
        method: "POST",
        body: JSON.stringify(data),
      });
      return new Response(result.body, {
        status: result.status,
        headers: { ...baseHeaders, "Content-Type": "application/json" },
      });
    } catch {
      return error(
        "Gateway unavailable. Check Access and your gateway settings.",
        503,
      );
    }
  },
};

export function approvalPage(site = SITE) {
  const nonce = crypto.randomUUID();
  const labels = Object.fromEntries(
    Object.entries(projects).map(([k, p]) => [
      k,
      {
        label: p.label,
        limits: p.limits,
        coaches: p.styles.map((s) => s.split(".")[0]),
      },
    ]),
  );
  return new Response(
    `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Personal GPT-Live gateway</title>
<style nonce="${nonce}">
:root{color-scheme:dark}body{margin:0;background:#071b24;color:#fcf3df;font:17px/1.5 system-ui}
#prompt{overflow-wrap:anywhere}main{max-width:29rem;padding:clamp(22px,6vw,50px);margin:auto}small{letter-spacing:.12em;color:#87ded0}
h1{font:normal 2.4rem/1.06 Georgia,serif;margin:.6em 0}p{color:#c7d8df}button{border:1px solid #40887f;padding:.8em 1em;border-radius:12px;background:#13363c;color:#95ebdf;font:inherit;cursor:pointer;margin:5px 0}
#approve{color:#071b24;background:#ffc679;border-color:transparent}button:disabled{opacity:.5}
hr{margin:25px 0;border:0;border-top:1px solid #33545d}#status{color:#ffce92}strong{color:#fff}
</style>
<main><small>PERSONAL GATEWAY / GPT-LIVE 1.2</small>
<h1 id="title">Gateway ready</h1>
<p id="details">Signed in as the owner. Copy this window’s address into the app. If you came from the app and no round appears, close this tab and open the gateway again.</p>
<section hidden id="round"><details hidden id="practice"><summary>Session instructions</summary><p id="prompt"></p></details><p id="media">Audio only. OpenAI processes your voice. No camera or external tools. The clock includes pauses. Setup can cost 15 seconds even if the call fails.</p>
<p>Approve only a round you just requested from the app at <strong>${site}</strong>.</p>
<button id="approve">Approve paid round</button> <button id="cancel">Cancel</button></section>
<p id="status" role="status"></p>
<hr><p>Finished early? The gateway keeps the slot until the cutoff. You can end the previous call and release its slot now. The daily reservation stays.</p>
<button id="stop">End previous session</button></main>
<script nonce="${nonce}">
const site = ${JSON.stringify(site)}, apps = ${JSON.stringify(labels)};
const el = id => document.getElementById(id);
const parentTab = window.opener;
let offer, busy = false;
function send(payload) { parentTab?.postMessage({channel:"personal-live-v1",...payload},site); }
window.addEventListener("message", e => {
  if (e.origin !== site || e.source !== parentTab || !parentTab || offer ||
      e.data?.channel !== "personal-live-v1" || e.data.type !== "offer") return;
  const input = e.data.offer;
  const p = input && Object.hasOwn(apps,input.project) && apps[input.project];
  if (!p || !Number.isInteger(input.level) || !Number.isInteger(input.coach) ||
      !p.coaches[input.coach] || !p.limits[input.level] ||
      ![60,p.limits[input.level]].includes(input.seconds)) return;
  offer = input;
  el("title").textContent = p.label;
  const video = input.project==="physics";
  if(video) el("media").textContent = "Microphone and simulation video go to OpenAI. No webcam or desktop capture. Setup can cost 15 seconds even if the connection fails.";
  else if(input.project==="academy"){
    if(!offer.brief || typeof offer.brief.prompt !== "string") return;
    el("practice").hidden = false;
    el("prompt").textContent = offer.brief.depth + " · " + offer.brief.eagerness + " eagerness · " + offer.brief.prompt;
  } else el("title").textContent += " · level " + (offer.level+1);
  el("details").textContent = p.coaches[offer.coach] + " · " + offer.seconds +
    " seconds at $" + (video?"0.07":"0.05") + "/min. Estimated $" + (offer.seconds*(video?0.07:0.05)/60).toFixed(3) + " from your OpenAI project.";
  el("round").hidden = false;
});
async function action(start) {
  if (busy || (start && (!offer || parentTab.closed))) return;
  if (!start && !confirm("End the previous GPT-Live session?")) return;
  busy = true;
  for (const b of document.querySelectorAll("button")) b.disabled = true;
  el("status").textContent = start ? "Connecting to OpenAI…" : "Checking the previous call…";
  try {
    const r = await fetch(start ? "/start" : "/stop", {
      method:"POST", redirect:"error", headers:{"Content-Type":"application/json","X-Live-Approval":"1"},
      body:JSON.stringify(start ? offer : {})
    });
    const data = await r.json();
    if (start && r.ok) {
      send({type:"answer", sdp:data.sdp, remaining:data.remaining});
      el("status").textContent = "Return to the app.";
      window.close();
      return;
    }
    el("status").textContent = data.message || "Check gateway settings.";
  } catch {
    el("status").textContent = "Could not confirm the request. Check usage and sign in again.";
  }
  busy = false;
  for (const b of document.querySelectorAll("button")) b.disabled = false;
}
el("approve").onclick = () => action(true);
el("stop").onclick = () => action(false);
el("cancel").onclick = () => {send({type:"cancel"});window.close()};
send({type:"ready"});
</script></html>`,
    {
      headers: {
        ...baseHeaders,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'nonce-" +
          nonce +
          "'; style-src 'nonce-" +
          nonce +
          "'",
      },
    },
  );
}
