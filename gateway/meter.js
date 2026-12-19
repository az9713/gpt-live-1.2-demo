import { sessionBody, validateOffer } from "./projects.js";
import {
  extensionRequest,
  increment,
  validTicket,
} from "../docs/physics/timing.mjs";

const live = "https://api.openai.com/v1/live/sessions";
const DAY = 86400000;
const DAILY = 6000; // conservative UTC-day allowance in audio-equivalent seconds
const GRACE = 30;
const json = (message, status) => Response.json({ message }, { status });

export async function stopRemote(id, key) {
  // /hangup is SIP-only. WebRTC calls accept session.close on the sideband.
  const res = await fetch(live + "/" + encodeURIComponent(id) + "/attach", {
    headers: { Authorization: "Bearer " + key, Upgrade: "websocket" },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404 || res.status === 410) return true;
  const ws = res.webSocket;
  if (!ws) return false;
  return new Promise((resolve) => {
    let done = false;
    function finish(ok) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {}
      resolve(ok);
    }
    const timer = setTimeout(() => finish(false), 8000);
    ws.addEventListener("close", () => finish(false));
    ws.addEventListener("error", () => finish(false));
    ws.addEventListener("message", ({ data }) => {
      if (typeof data !== "string" || !data.includes("session.closed")) return;
      try {
        if (JSON.parse(data).type === "session.closed") finish(true);
      } catch {}
    });
    ws.accept();
    ws.send(
      JSON.stringify({ type: "session.close", event_id: crypto.randomUUID() }),
    );
  });
}

// One SQLite-backed Durable Object for all projects in this deployment.
// Storage input gates serialize admission. Never hold a gate during network I/O.
export class PersonalMeter {
  constructor(ctx, env) {
    this.db = ctx.storage;
    this.env = env;
  }
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/release") {
      // Loopback only. A late unload request must never close a newer call.
      const ticket = (await req.json().catch(() => null))?.ticket;
      if (!validTicket(ticket)) return json("Invalid call ticket.", 400);
      return (await this.stop(ticket))
        ? json("Call released.", 200)
        : json("Closing call.", 503);
    }
    if (path === "/stop") {
      return (await this.stop())
        ? json("Previous session cleared.", 200)
        : json(
            "Could not confirm closure yet. End voice in the game and retry shortly.",
            503,
          );
    }
    if (path === "/extend") {
      const request = extensionRequest(await req.json());
      if (!request) return json("Invalid extension.", 400);
      return this.extend(request);
    }
    const offer = validateOffer(await req.json());
    if (!offer) return json("Unsupported round or media offer.", 400);
    let state = (await this.db.get("meter")) || {};
    if (offer.project === "physics" && state.call?.ticket) {
      if (offer.previousTicket === state.call.ticket) {
        // Recheck admission after network I/O. No new session until closure is verified.
        if (!(await this.stop(offer.previousTicket)))
          return json(
            "Still closing the last call. Try again in a moment.",
            503,
          );
        state = (await this.db.get("meter")) || {};
      }
      if (state.call?.ticket)
        return Response.json(
          {
            message:
              "Another lab call may still be active. End it and start this call?",
            conflict: state.call.ticket,
          },
          { status: 409 },
        );
    }
    if (state.call)
      return json(
        "One round is already reserved. End it before starting another.",
        409,
      );
    const now = Date.now(),
      day = Math.floor(now / DAY);
    const used = day === state.day ? state.used : 0;
    // Reserve against the audio-equivalent allowance at the full video rate.
    const reserve = Math.ceil(
      ((offer.seconds + GRACE) * (offer.project === "physics" ? 7 : 5)) / 5,
    );
    if (used + reserve > DAILY)
      return json(
        "Daily gateway allowance reached. Resets at midnight UTC.",
        429,
      );
    const call = { deadline: now + offer.seconds * 1000 };
    if (offer.project === "physics") {
      call.ticket = crypto.randomUUID();
      call.seconds = offer.seconds;
    }
    const entry = { day, used: used + reserve, call };
    await this.db.put("meter", entry);
    await this.db.setAlarm(call.deadline);
    try {
      const response = await fetch(live, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(18000),
        headers: {
          Authorization: "Bearer " + this.env.OPENAI_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(sessionBody(offer)),
      });
      if (response.status >= 400 && response.status < 500) {
        await this.db.put("meter", { day, used });
        return json(
          "OpenAI declined the session (" +
            response.status +
            "). Check project access, key and credit.",
          502,
        );
      }
      if (response.status !== 201) throw Error();
      const result = await response.json();
      const id = result.session?.id;
      if (typeof id !== "string" || !id || id === "." || id === "..")
        throw Error();
      call.id = id;
      await this.db.put("meter", entry);
      const sdp = result.transport?.sdp;
      if (typeof sdp !== "string" || !sdp.startsWith("v=0")) throw Error();
      return Response.json({
        sdp,
        remaining: Math.max(0, call.deadline - Date.now()),
        ...(call.ticket ? { ticket: call.ticket, uiContext: true } : {}),
      });
    } catch {
      return json(
        "Session status uncertain. Check OpenAI usage before retrying. The time reservation remains.",
        502,
      );
    }
  }
  async extend({ ticket, seconds }) {
    // Only lab calls have tickets. An absolute target makes retries idempotent.
    const state = await this.db.get("meter");
    const call = state?.call,
      now = Date.now();
    if (
      !call?.id ||
      call.stopping ||
      call.ticket !== ticket ||
      now >= call.deadline
    )
      return json("This call is no longer available to extend.", 409);
    if (seconds !== call.seconds) {
      if (seconds !== call.seconds + increment)
        return json("Invalid time increment.", 409);
      const day = Math.floor(now / DAY);
      const used =
        (state.day === day ? state.used : 0) + Math.ceil((increment * 7) / 5);
      if (used > DAILY)
        return json("Daily allowance reached. Original cutoff remains.", 429);
      call.seconds = seconds;
      call.deadline += increment * 1000;
      await this.db.put("meter", { day, used, call });
    }
    // A stale alarm re-reads the latest stored deadline before closing.
    await this.db.setAlarm(call.deadline);
    return Response.json({
      seconds,
      remaining: Math.max(0, call.deadline - Date.now()),
    });
  }
  closeSession(id) {
    return stopRemote(id, this.env.OPENAI_API_KEY);
  }
  async stop(expectedTicket) {
    const state = await this.db.get("meter");
    const call = state?.call;
    if (
      !call ||
      (expectedTicket !== undefined && call.ticket !== expectedTicket)
    )
      return true;
    if (!call.id && Date.now() < call.deadline) return false;
    if (call.ticket && !call.stopping) {
      call.stopping = true;
      await this.db.put("meter", state);
    }
    if (call.id) {
      try {
        if (!(await this.closeSession(call.id))) return false;
      } catch {
        return false;
      }
    }
    const current = await this.db.get("meter");
    if (
      current.call?.deadline === call.deadline &&
      current.call?.ticket === call.ticket &&
      current.call?.id === call.id
    ) {
      delete current.call;
      await this.db.put("meter", current);
    }
    return true;
  }
  async alarm() {
    const { call } = (await this.db.get("meter")) || {};
    if (!call) return;
    if (Date.now() < call.deadline) return this.db.setAlarm(call.deadline);
    if (!(await this.stop()))
      throw new Error("Closure unconfirmed. Retry alarm.");
  }
}
