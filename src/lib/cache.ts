// What a module has worked out and may be asked again: kept per object for
// as long as the object lives, or per text up to a cap. Most caches are one
// of these two; three keep their own, each bounded its own way:
// generate.ts's length models (the least recently used dropped), twists.ts's
// spellings (capped by the spellings, not the words) and fromSentence.ts's
// compression ladders (one batch's rungs, started afresh when full).

/** `f` worked out once per object (a pool, a swap list) and kept for as long as the object lives. */
export function memo<K extends object, V>(f: (key: K) => V): (key: K) => V {
  const cache = new WeakMap<K, V>();
  return (key) => {
    if (!cache.has(key)) cache.set(key, f(key));
    return cache.get(key)!;
  };
}

/**
 * Answers kept by text, `limit` of them at most: a full cache starts afresh,
 * which bounds the memory without tracking when each answer was last used.
 * An answer is never undefined (null stands for "none").
 */
export class Capped<V> extends Map<string, V> {
  private readonly limit: number;

  constructor(limit: number) {
    super();
    this.limit = limit;
  }

  /** The answer kept for the key; made, and kept, when there is none. */
  take(key: string, make: () => V): V {
    let hit = this.get(key);
    if (hit === undefined) {
      hit = make();
      if (this.size >= this.limit) this.clear();
      this.set(key, hit);
    }
    return hit;
  }
}
