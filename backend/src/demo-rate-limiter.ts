const windowMs = 60_000;
const limits = {session: {source: 8, total: 40}, request: {source: 120, total: 480}};
type Scope = keyof typeof limits;

export class DemoRateLimiter {
  private windowEnd = 0;
  private readonly sources = new Map<string, number>();
  private totals = {session: 0, request: 0};

  take(scope: Scope, peer: string, now = Date.now()): number {
    if (now >= this.windowEnd) {
      this.windowEnd = now + windowMs;
      this.sources.clear();
      this.totals = {session: 0, request: 0};
    }
    const key = scope + ':' + peer;
    const count = this.sources.get(key) ?? 0;
    if (this.totals[scope] >= limits[scope].total || count >= limits[scope].source) {
      return Math.max(1, Math.ceil((this.windowEnd - now) / 1000));
    }
    this.sources.set(key, count + 1);
    this.totals[scope]++;
    return 0;
  }
}

export const demoRateLimiter = new DemoRateLimiter();
