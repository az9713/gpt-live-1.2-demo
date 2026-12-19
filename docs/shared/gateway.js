// Pages never handles an API key or an Access cookie. A separate, owner-only
// Worker window exchanges the WebRTC offer for an answer after confirmation.
const channel = "personal-live-v1";
const pref = "personal-live/gateway/v1";

export function gatewayOrigin(raw) {
  const value = raw.trim().toLowerCase();
  if (
    !/^https:\/\/[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev\/?$/.test(
      value,
    )
  )
    return "";
  return new URL(value).origin;
}
export function remembered() {
  try {
    return gatewayOrigin(localStorage.getItem(pref) || "");
  } catch {
    return "";
  }
}
export function remember(origin) {
  try {
    if (origin && gatewayOrigin(origin))
      localStorage.setItem(pref, gatewayOrigin(origin));
    else localStorage.removeItem(pref);
  } catch {}
}

export class GatewayLive {
  constructor(notify, options) {
    this.notify = notify;
    this.options = options;
    this.local =
      options.local &&
      location.origin ===
        (options.project === "physics"
          ? "http://127.0.0.1:8803"
          : "http://127.0.0.1:8802");
    this.origin = this.local ? location.origin : gatewayOrigin(options.origin);
    this.receive = (e) => this.message(e);
  }

  async start(level, coach) {
    try {
      if (!this.origin) throw Error();
      this.preparing = true;
      this.audio = document.createElement("audio");
      this.audio.autoplay = true;
      this.audio.setAttribute("playsinline", "");
      const pc = (this.pc = new RTCPeerConnection());
      pc.ontrack = (e) => {
        if (this.closed) return;
        this.audio.srcObject = e.streams[0] || new MediaStream([e.track]);
        this.play();
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed")
          this.fail("Connection lost. Check OpenAI usage.");
      };
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true },
        video: false,
      });
      if (this.closed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.track = stream.getAudioTracks()[0];
      this.track.enabled = false;
      this.track.onended = () => this.fail("Microphone disconnected.");
      pc.addTrack(this.track, stream);
      if (this.options.project === "physics") {
        const canvas = this.options.canvas;
        if (!(canvas instanceof HTMLCanvasElement) || !canvas.captureStream)
          return this.fail(
            "Canvas sharing needs a browser with captureStream support.",
          );
        const tx = pc.addTransceiver("video", { direction: "sendonly" });
        const codecs = RTCRtpSender.getCapabilities("video")?.codecs.filter(
          (c) => c.mimeType.toLowerCase() === "video/h264",
        );
        if (!codecs?.length)
          return this.fail(
            "H.264 video is unavailable. Try a current Safari, Edge or Chrome browser.",
          );
        tx.setCodecPreferences(codecs);
        this.videoSender = tx.sender;
      }
      const dc = (this.dc = pc.createDataChannel("oai-events"));
      dc.onmessage = (e) => this.event(e.data);
      dc.onclose = () => {
        if (!this.closed)
          this.fail("Live connection closed. Check OpenAI usage.");
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (pc.iceGatheringState !== "complete") {
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 3500);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === "complete") {
              clearTimeout(timer);
              resolve();
            }
          };
        });
      }
      if (this.closed) return;
      this.offer = {
        project: this.options.project,
        level,
        coach,
        seconds: this.options.seconds,
        sdp: pc.localDescription.sdp,
        ...(this.options.project === "physics" && this.options.previousTicket
          ? { previousTicket: this.options.previousTicket }
          : {}),
        ...(this.options.brief ? { brief: this.options.brief } : {}),
      };
      window.addEventListener("message", this.receive);
      this.timeout = setTimeout(
        () => this.fail("Approval expired. Start again."),
        180000,
      );
      this.notify({ kind: "prepared" });
    } catch (error) {
      this.fail(
        error.name === "NotAllowedError"
          ? "Microphone permission declined. Try free play."
          : "Could not prepare WebRTC and your microphone. Use a current browser over HTTPS.",
      );
    }
  }

  open() {
    if (this.closed || !this.offer || this.popup) return;
    this.popup = window.open(
      this.origin + (this.local ? "/approve" : "/"),
      "_blank",
      "popup,width=500,height=720",
    );
    if (!this.popup)
      return this.fail("Allow pop-ups for this page and try again.");
    this.watch = setInterval(() => {
      if (this.popup?.closed && !document.hidden) {
        clearInterval(this.watch);
        this.cancelTimer = setTimeout(
          () =>
            this.fail(
              "Approval window closed. If you signed in, open it again.",
            ),
          900,
        );
      }
    }, 400);
    this.notify({ kind: "approving" });
  }

  detach() {
    window.removeEventListener("message", this.receive);
    clearInterval(this.watch);
    clearTimeout(this.cancelTimer);
    clearTimeout(this.timeout);
    this.popup?.close();
    this.popup = null;
    this.offer = null;
  }

  releaseLab(ticket = this.ticket) {
    if (
      !this.local ||
      this.options.project !== "physics" ||
      !ticket ||
      this.released
    )
      return;
    this.released = true;
    // Best effort on unload. The next approved offer can retry with this ticket.
    return fetch("/release", {
      method: "POST",
      redirect: "error",
      keepalive: true,
      headers: { "Content-Type": "application/json", "X-Live-Approval": "1" },
      body: JSON.stringify({ ticket }),
    }).catch(() => null);
  }

  // Only the loopback lab shares an origin with its approval endpoint.
  // The public app always uses the separate owner-authenticated window.
  async approveLocalLab() {
    if (
      !this.local ||
      this.options.project !== "physics" ||
      this.closed ||
      !this.offer ||
      this.submitting ||
      document.hidden
    )
      return;
    this.submitting = true;
    this.preparing = false;
    clearTimeout(this.timeout);
    this.notify({ kind: "approving" });
    try {
      const response = await fetch("/start", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json", "X-Live-Approval": "1" },
        body: JSON.stringify(this.offer),
        signal: AbortSignal.timeout(50000),
      });
      if (!response.ok) {
        if (this.closed) return;
        if (response.status === 409) {
          const { conflict } = await response.json();
          if (this.closed) return;
          if (
            typeof conflict === "string" &&
            /^[0-9a-f-]{36}$/.test(conflict)
          ) {
            this.offer.previousTicket = conflict;
            this.preparing = true;
            this.submitting = false;
            this.timeout = setTimeout(
              () => this.fail("Approval expired. Start again."),
              90000,
            );
            this.notify({ kind: "conflict" });
            return;
          }
        }
        const reason = {
          409: "Another call is in progress. Try again once it ends.",
          503: "Could not confirm the last call ended. Try again in a moment.",
          429: "Daily lab allowance reached. Try again after midnight UTC.",
          400: "The lab rejected the media offer. Check H.264 support in Chrome or Edge.",
          403: "Local approval failed. Reopen the lab at 127.0.0.1:8803.",
        }[response.status];
        return this.fail(
          reason ||
            "The gateway could not start a session. Check OpenAI usage before retrying.",
        );
      }
      const answer = await response.json();
      if (this.closed) this.releaseLab(answer.ticket);
      else this.acceptAnswer(answer);
    } catch {
      this.fail(
        "Could not confirm the local request. Check OpenAI usage before retrying.",
      );
    }
  }

  async message(e) {
    if (
      !this.popup ||
      e.source !== this.popup ||
      e.origin !== this.origin ||
      e.data?.channel !== channel ||
      this.closed
    )
      return;
    if (e.data.type === "ready") {
      this.popup.postMessage(
        { channel, type: "offer", offer: this.offer },
        this.origin,
      );
      return;
    }
    if (e.data.type === "cancel") return this.fail("Approval cancelled.");
    if (e.data.type !== "answer") return;
    return this.acceptAnswer(e.data);
  }

  setCutoff(remaining) {
    clearTimeout(this.cutoff);
    this.deadline = performance.now() + remaining;
    this.cutoff = setTimeout(() => {
      this.limitReached = true;
      this.close();
    }, remaining);
  }

  async acceptAnswer({ sdp, remaining, ticket, uiContext }) {
    this.detach();
    this.preparing = false;
    if (
      typeof sdp !== "string" ||
      !Number.isFinite(remaining) ||
      remaining <= 0
    )
      return this.fail("Session expired. Check usage.");
    this.started =
      performance.now() - Math.max(0, this.options.seconds * 1000 - remaining);
    if (this.options.project === "physics") {
      this.ticket = ticket;
      this.uiContext = uiContext === true;
    }
    this.setCutoff(Math.min(remaining, this.options.seconds * 1000));
    this.timeout = setTimeout(
      () => this.fail("No live connection. Check your network and API usage."),
      20000,
    );
    this.notify({ kind: "approved" });
    try {
      if (this.videoSender && !/^m=video [1-9]/m.test(sdp))
        return this.fail("Video was declined. Check your project and network.");
      await this.pc.setRemoteDescription({ type: "answer", sdp });
      if (this.videoSender && !this.closed) {
        this.videoTrack = this.options.canvas
          .captureStream(15)
          .getVideoTracks()[0];
        this.videoTrack.onended = () => this.fail("Canvas video ended.");
        await this.videoSender.replaceTrack(this.videoTrack);
      }
    } catch {
      this.fail("WebRTC rejected the connection. Check API usage.");
    }
  }

  play() {
    this.audio.play().catch(() => {
      if (!this.closed) this.notify({ kind: "playback" });
    });
  }
  event(raw) {
    let e;
    try {
      e = JSON.parse(raw);
    } catch {
      return;
    }
    if (typeof e?.type !== "string") return;
    this.options.trace?.(
      e.type,
      "in",
      e.type === "session.usage.updated" ? e.usage?.seconds : undefined,
    );
    if (e.type === "session.closed") return this.finish(e.usage?.seconds);
    if (this.closed) return;
    if (e.type === "error")
      return this.fail("OpenAI reported a session error. Check your usage.");
    if (e.type === "session.started" && !this.ready) {
      clearTimeout(this.timeout);
      this.ready = true;
      this.mute(document.hidden);
      this.notify({ kind: "ready", duration: this.options.seconds });
    }
    if (!this.ready || typeof e.delta !== "string") return;
    if (e.type === "session.input_transcript.delta")
      this.notify({ kind: "heard", text: e.delta });
    if (e.type === "session.output_transcript.delta")
      this.notify({ kind: "caption", text: e.delta });
  }
  instruct(content, contextOnly = false) {
    if (!this.ready || this.closed || this.dc.readyState !== "open")
      return false;
    const type =
      contextOnly && this.uiContext
        ? "session.thinking.append"
        : "session.instructions.append";
    this.dc.send(
      JSON.stringify({
        type,
        event_id: crypto.randomUUID(),
        delegation_id: null,
        content,
      }),
    );
    this.options.trace?.(type, "out");
    return true;
  }
  send(text, kind = "card") {
    if (!this.ready || this.closed || this.dc.readyState !== "open") return;
    const cue =
      kind === "review"
        ? "REVIEW. Speak briefly now using these checks. "
        : "CARD. Speak this new cue once now and wait. ";
    this.dc.send(
      JSON.stringify({
        type: "session.instructions.append",
        event_id: crypto.randomUUID(),
        delegation_id: null,
        content:
          cue + "<say>" + text.slice(0, 680).replace(/[<>]/g, "") + "</say>",
      }),
    );
  }
  mute(on) {
    if (this.track) this.track.enabled = !on;
  }
  fail(message) {
    if (!this.closed) {
      this.notify({ kind: "problem", message });
      this.close();
    }
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.detach();
    clearTimeout(this.cutoff);
    this.mute(true);
    this.track?.stop();
    this.videoTrack?.stop();
    this.audio?.pause();
    if (this.dc?.readyState === "open") {
      this.finalTimer = setTimeout(() => this.finish(), 10000);
      // Let the loopback server send session.close while both peers can
      // receive session.closed. Fall back to the data channel if needed.
      const release = this.releaseLab();
      if (release) {
        this.options.trace?.("closure.requested", "out");
        const fallback = () => {
          clearTimeout(this.fallbackTimer);
          if (!this.finished) this.closeChannel();
        };
        this.fallbackTimer = setTimeout(fallback, 3000);
        release.then((r) => {
          if (!r?.ok && this.fallbackTimer) fallback();
        });
        return;
      }
      return this.closeChannel();
    }
    this.finish();
  }
  closeChannel() {
    this.fallbackTimer = null;
    try {
      this.options.trace?.("session.close", "out");
      this.dc.send(
        JSON.stringify({
          type: "session.close",
          event_id: crypto.randomUUID(),
        }),
      );
      return;
    } catch {}
    this.finish();
  }
  finish(seconds) {
    if (this.finished) return;
    this.closed = this.finished = true;
    this.releaseLab();
    this.detach();
    clearTimeout(this.cutoff);
    clearTimeout(this.finalTimer);
    clearTimeout(this.fallbackTimer);
    this.track?.stop();
    this.videoTrack?.stop();
    this.pc?.close();
    if (this.audio) {
      this.audio.pause();
      this.audio.srcObject = null;
    }
    if (this.started !== undefined)
      this.notify({
        kind: "end",
        reason: "Voice ended",
        state:
          Number.isFinite(seconds) && seconds >= 0
            ? "confirmed"
            : "unconfirmed",
        seconds,
      });
  }
}
