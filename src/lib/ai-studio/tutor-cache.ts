// Expiration is absolute. Reading an old quiz must not extend its lifetime.
export class TutorCache<T> {
  private readonly entries = new Map<string, { value: T; expires: number }>();

  constructor(private readonly lifetimeMs: number) {}

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expires > Date.now()) return entry.value;
    this.entries.delete(key);
  }

  set(key: string, value: T) {
    this.entries.delete(key);
    if (this.entries.size >= 500) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, { value, expires: Date.now() + this.lifetimeMs });
  }

  clear() {
    this.entries.clear();
  }
}
