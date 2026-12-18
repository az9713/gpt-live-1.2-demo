// The browser connects only to the local server. Nothing is recorded to disk.
export class Live {
  constructor(notify) {
    this.notify = notify;
    this.queue = [];
    this.at = 0;
    this.closed = false;
    this.finished = false;
  }
  async start(level, coach) {
    try {
      // Keep the device's native rate. The worklet emits 24 kHz even with 44.1/48 kHz iPhone audio.
      this.ctx = new AudioContext({ latencyHint: "interactive" });
      await this.ctx.resume();
      await this.ctx.audioWorklet.addModule("./capture.js");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (this.closed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      if (this.ctx.state !== "running") await this.ctx.resume();
      const node = new AudioWorkletNode(this.ctx, "capture");
      this.ctx.createMediaStreamSource(stream).connect(node);
      node.connect(this.ctx.destination);
      const transport = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = (this.ws = new WebSocket(
        transport + "//" + location.host + "/live",
      ));
      ws.binaryType = "arraybuffer";
      ws.onopen = () => {
        if (this.closed) {
          ws.close();
          return;
        }
        ws.send(JSON.stringify({ level, coach }));
      };
      ws.onmessage = ({ data }) => {
        if (data instanceof ArrayBuffer) {
          if (!this.closed) this.play(data);
          return;
        }
        const ev = JSON.parse(data);
        if (ev.kind === "ready") {
          this.ready = true;
          this.started = performance.now();
        }
        if (ev.kind === "end") {
          this.finished = true;
          this.release();
        }
        if (!this.closed || ev.kind === "end" || ev.kind === "problem")
          this.notify(ev);
      };
      ws.onclose = () => {
        this.release();
        if (!this.finished)
          this.notify({
            kind: "lost",
            message:
              "Voice disconnected. Final usage is unconfirmed. Continue for free.",
          });
      };
      node.port.onmessage = (e) => {
        if (
          !this.closed &&
          this.ready &&
          ws.readyState === 1 &&
          ws.bufferedAmount < 96000
        )
          ws.send(e.data);
      };
      stream.getAudioTracks()[0].onended = () => this.close();
    } catch (err) {
      if (!this.closed)
        this.notify({
          kind: "problem",
          message:
            err.name === "NotAllowedError"
              ? "Microphone access was declined. Allow it in the browser or play for free."
              : "Could not start your microphone. Try Safari on iPhone or a current desktop browser with microphone access.",
        });
      this.close();
    }
  }
  play(data) {
    const ctx = this.ctx,
      pcm = new Int16Array(data);
    if (!pcm.length || ctx.state === "closed") return;
    const buff = ctx.createBuffer(1, pcm.length, 24000);
    const out = buff.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
    const src = ctx.createBufferSource();
    src.buffer = buff;
    src.connect(ctx.destination);
    this.at = Math.max(ctx.currentTime + 0.015, this.at);
    src.start(this.at);
    this.at += buff.duration;
    this.queue.push(src);
    src.onended = () => {
      const i = this.queue.indexOf(src);
      if (i >= 0) this.queue.splice(i, 1);
    };
  }
  send(text, kind = "card") {
    if (this.ws?.readyState !== 1 || !this.ready || this.closed) return;
    for (const s of this.queue) s.stop();
    this.queue = [];
    this.at = 0;
    this.ws.send(JSON.stringify({ kind, text }));
  }
  mute(on) {
    this.stream?.getAudioTracks().forEach((t) => (t.enabled = !on));
  }
  release() {
    this.closed = true;
    this.ready = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.ctx && this.ctx.state !== "closed")
      this.ctx.close().catch(() => {});
  }
  close() {
    if (this.closed) return;
    this.release();
    if (this.ws?.readyState === 1)
      this.ws.send(JSON.stringify({ kind: "stop" }));
    else this.ws?.close();
  }
}
