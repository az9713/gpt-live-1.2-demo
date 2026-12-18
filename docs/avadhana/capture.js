// Average each 1/24000 s window, retaining partial samples across worklet calls.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Int16Array(480);
    this.n = 0;
    this.used = 0;
    this.sum = 0;
  }
  process(inputs) {
    const x = inputs[0][0];
    for (let i = 0; i < (x?.length || 128); i++) {
      let left = 24000;
      while (left > 0) {
        const portion = Math.min(left, sampleRate - this.used);
        this.sum += (x?.[i] || 0) * portion;
        this.used += portion;
        left -= portion;
        if (this.used === sampleRate) {
          this.buf[this.n++] =
            Math.max(-1, Math.min(1, this.sum / sampleRate)) * 32767;
          this.used = 0;
          this.sum = 0;
          if (this.n === 480) {
            this.port.postMessage(this.buf.buffer, [this.buf.buffer]);
            this.buf = new Int16Array(480);
            this.n = 0;
          }
        }
      }
    }
    return true;
  }
}
registerProcessor("capture", Capture);
