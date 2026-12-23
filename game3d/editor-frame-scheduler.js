/** One animation frame for dirty editor work, continuous frames only for
 * active simulations/held controls. A settling preview gets one wakeup
 * without keeping an idle render loop alive. */
export class EditorFrameScheduler {
  constructor({
    step,
    visible = () => !document.hidden,
    now = () => performance.now(),
    requestFrame = fn => requestAnimationFrame(fn),
    cancelFrame = id => cancelAnimationFrame(id),
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = id => clearTimeout(id),
  }) {
    Object.assign(this, { step, visible, now, requestFrame, cancelFrame, setTimer, clearTimer });
    this.frame = this.timer = this.last = null;
    this.running = false;
  }

  request() {
    if (!this.visible() || this.running || this.frame !== null) return;
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
    this.frame = this.requestFrame(this._step);
  }

  _step = now => {
    this.frame = null;
    if (!this.visible()) { this.last = null; return; }
    this.running = true;
    const dt = this.last === null ? 0 : Math.min(.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    let result;
    try { result = this.step(now, dt); }
    finally { this.running = false; }
    if (result?.continuous) {
      this.request();
      return;
    }
    this.last = null;
    if (Number.isFinite(result?.wakeAt) && this.visible()) {
      this.timer = this.setTimer(() => {
        this.timer = null;
        this.request();
      }, Math.max(0, result.wakeAt - this.now()));
    }
  };

  suspend() {
    if (this.frame !== null) this.cancelFrame(this.frame);
    if (this.timer !== null) this.clearTimer(this.timer);
    this.frame = this.timer = this.last = null;
  }
}
