/** Indexed min frontier for route A*. Equivalent to scanning an insertion-
 * ordered Set: score changes preserve a node's rank while it stays open. */
export class RouteFrontier {
  constructor(nodeCount) {
    this.heap = [];
    this.positions = new Int32Array(nodeCount).fill(-1);
    this.ranks = new Int32Array(nodeCount);
    this.estimates = new Float64Array(nodeCount);
    this.nextRank = 0;
  }

  get size() { return this.heap.length; }

  get bestEstimate() { return this.estimates[this.heap[0]] ?? Infinity; }

  _before(a, b) {
    const aScore = this.estimates[a], bScore = this.estimates[b];
    return aScore < bScore || (aScore === bScore && this.ranks[a] < this.ranks[b]);
  }

  offer(id, estimate) {
    const heap = this.heap;
    let index = this.positions[id];
    if (index === -1) {
      this.ranks[id] = this.nextRank++;
      index = heap.length;
      heap.push(id);
    }
    // The solver offers new nodes or improved costs, which can only move
    // toward the root.
    this.estimates[id] = estimate;
    while (index > 0) {
      const parent = (index - 1) >>> 1;
      const other = heap[parent];
      if (!this._before(id, other)) break;
      heap[index] = other;
      this.positions[other] = index;
      index = parent;
    }
    heap[index] = id;
    this.positions[id] = index;
  }

  pop() {
    const heap = this.heap;
    if (!heap.length) return undefined;
    const best = heap[0];
    const last = heap.pop();
    this.positions[best] = -1;
    if (heap.length === 0) return best;
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      if (left >= heap.length) break;
      const right = left + 1;
      const child = right < heap.length && this._before(heap[right], heap[left]) ? right : left;
      const other = heap[child];
      if (!this._before(other, last)) break;
      heap[index] = other;
      this.positions[other] = index;
      index = child;
    }
    heap[index] = last;
    this.positions[last] = index;
    return best;
  }
}
