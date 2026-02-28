// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — MinHeap (Priority Queue)
// Binary min-heap for time-dependent Dijkstra in CGR router.
// ═══════════════════════════════════════════════════════════════

/**
 * Generic binary min-heap.
 * Compares elements by a key function (defaults to first element for tuples).
 */
export class MinHeap<T> {
  private heap: T[] = [];
  private keyFn: (item: T) => number;

  constructor(keyFn?: (item: T) => number) {
    this.keyFn = keyFn ?? ((item: T) => (item as unknown as [number, ...unknown[]])[0]);
  }

  get size(): number {
    return this.heap.length;
  }

  isEmpty(): boolean {
    return this.heap.length === 0;
  }

  push(item: T): void {
    this.heap.push(item);
    this.bubbleUp(this.heap.length - 1);
  }

  pop(): T | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  peek(): T | undefined {
    return this.heap[0];
  }

  private bubbleUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keyFn(this.heap[i]) < this.keyFn(this.heap[parent])) {
        [this.heap[i], this.heap[parent]] = [this.heap[parent], this.heap[i]];
        i = parent;
      } else {
        break;
      }
    }
  }

  private sinkDown(i: number): void {
    const n = this.heap.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;

      if (left < n && this.keyFn(this.heap[left]) < this.keyFn(this.heap[smallest])) {
        smallest = left;
      }
      if (right < n && this.keyFn(this.heap[right]) < this.keyFn(this.heap[smallest])) {
        smallest = right;
      }

      if (smallest !== i) {
        [this.heap[i], this.heap[smallest]] = [this.heap[smallest], this.heap[i]];
        i = smallest;
      } else {
        break;
      }
    }
  }
}
