// Geeft doorlopend microfoongeluid door aan de zwevingsmeter. Er wordt niets opgeslagen.
class Recorder extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const x = inputs[0][0];
    if (x) { this.b.set(x, this.n); this.n += x.length; if (this.n >= 2048) { this.port.postMessage(this.b.slice()); this.n = 0; } }
    return true;
  }
}
registerProcessor('recorder', Recorder);
