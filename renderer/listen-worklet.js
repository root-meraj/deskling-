registerProcessor('blocks', class extends AudioWorkletProcessor {
  constructor({ processorOptions }) { super(); this.block = new Float32Array(processorOptions.size); this.at = 0; }
  process([input]) {
    for (const v of input[0] ?? []) { this.block[this.at++] = v; if (this.at === this.block.length) { this.port.postMessage(this.block.slice()); this.at = 0; } }
    return true;
  }
});
