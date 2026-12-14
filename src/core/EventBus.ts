type Listener<T> = (payload: T) => void;
type Args<T> = [T] extends [void] ? [] : [payload: T];

/** Typed, synchronous publish/subscribe. */
export class EventBus<Events> {
  private readonly listeners = new Map<keyof Events, Set<Listener<never>>>();

  on<K extends keyof Events>(type: K, listener: Listener<Events[K]>): () => void {
    let set = this.listeners.get(type);
    if (!set) this.listeners.set(type, (set = new Set()));
    set.add(listener as Listener<never>);
    return () => void set.delete(listener as Listener<never>);
  }

  emit<K extends keyof Events>(type: K, ...args: Args<Events[K]>): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const listener of set) (listener as Listener<unknown>)(args[0]);
  }
}
