class PCM extends AudioWorkletProcessor {
    constructor() {
        super();
        this.frame = new Int16Array(1600);
        this.index = 0;
        this.port.onmessage = () => {
            if (this.index) this.port.postMessage(this.frame.slice(0, this.index));
            this.port.postMessage(null);
        };
    }
    process(inputs) {
        for (const value of inputs[0][0] || []) {
            this.frame[this.index++] = Math.max(-32768, Math.min(32767, value * 32768));
            if (this.index === this.frame.length) {
                this.port.postMessage(this.frame);
                this.index = 0;
            }
        }
        return true;
    }
}
registerProcessor('zmeet-pcm', PCM);
