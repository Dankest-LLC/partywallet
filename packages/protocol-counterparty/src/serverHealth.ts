export interface ServerHealth {
  order(servers: readonly string[]): string[];
  markFailed(server: string): void;
  markOk(server: string): void;
}

export interface ServerHealthOptions {
  cooldownMs?: number;
  now?: () => number;
}

export function createServerHealth({
  cooldownMs = 60_000,
  now = Date.now,
}: ServerHealthOptions = {}): ServerHealth {
  if (!Number.isInteger(cooldownMs) || cooldownMs <= 0) {
    throw new TypeError("cooldownMs must be a positive integer");
  }

  const failedAt = new Map<string, number>();

  function isCoolingDown(server: string, currentTime: number): boolean {
    const failureTime = failedAt.get(server);
    if (failureTime === undefined) return false;

    if (currentTime - failureTime >= cooldownMs) {
      failedAt.delete(server);
      return false;
    }

    return true;
  }

  return {
    order(servers) {
      const currentTime = now();
      const available: string[] = [];
      const coolingDown: string[] = [];

      for (const server of servers) {
        (isCoolingDown(server, currentTime) ? coolingDown : available).push(server);
      }

      return [...available, ...coolingDown];
    },

    markFailed(server) {
      failedAt.set(server, now());
    },

    markOk(server) {
      failedAt.delete(server);
    },
  };
}
