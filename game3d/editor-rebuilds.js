// Only derived scenery goes through this queue. Authored data, history
// and drafts are updated synchronously for every gesture.
export class EditorRebuilds {
  constructor(jobs, busy, {schedule = setTimeout, cancel = clearTimeout, now = () => performance.now()} = {}) {
    this.jobs = jobs;
    this.busy = busy;
    this.schedule = (run, delay) => schedule(run, delay);
    this.cancel = id => cancel(id);
    this.now = now;
    this.pending = new Map();
  }

  request(name, value = true) {
    this.pending.set(name, { value });
    this.postpone();
  }

  postpone(delay = 1200) {
    if (!this.pending.size) return;
    this.cancel(this.timer);
    this.timer = this.schedule(() => {
      if (this.busy()) return this.postpone();
      // Yield between layers so a new gesture can interrupt the batch.
      for (const name of Object.keys(this.jobs)) {
        if (!this.pending.has(name)) continue;
        if (!this.flush(name, this.now() + 8)) return this.postpone(0);
        break;
      }
      this.postpone(32);
    }, delay);
  }

  flush(name, deadline = Infinity) {
    const job = this.pending.get(name);
    if (!job) return true;
    job.steps ??= this.jobs[name](job.value);
    if (job.steps?.next) {
      while (!job.steps.next().done) {
        if (this.now() >= deadline) return false;
      }
    }
    this.pending.delete(name);
    return true;
  }

  reset() {
    this.cancel(this.timer);
    this.pending.clear();
  }
}

// Authored islands may still have generated parked vehicles. These have
// their own reconciler. Arbitrary generated lots still require full replay.
export function canReplayEditorShape(before, after, defaults) {
  return Boolean(before?.authoredOnly && after?.authoredOnly &&
    defaults.every(rec => rec.category === "car" && rec.id.startsWith("parked-car-")));
}
