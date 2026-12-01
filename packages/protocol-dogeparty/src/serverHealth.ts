export interface ServerHealthOptions {
  readonly cooldownMs?: number;
  readonly now?: () => number;
}

export interface ServerHealth<Server> {
  order(servers: readonly Server[]): Server[];
  markFailed(server: Server): void;
  markOk(server: Server): void;
}

export function createServerHealth<Server>({
  cooldownMs = 60_000,
  now = Date.now,
}: ServerHealthOptions = {}): ServerHealth<Server> {
  const failedAt = new Map<Server, number>();

  return {
    order(servers) {
      const currentTime = now();
      const ready: Server[] = [];
      const cooling: Server[] = [];
      for (const server of servers) {
        const failureTime = failedAt.get(server);
        const target = failureTime !== undefined && currentTime - failureTime < cooldownMs
          ? cooling
          : ready;
        target.push(server);
      }
      return [...ready, ...cooling];
    },
    markFailed(server) {
      failedAt.set(server, now());
    },
    markOk(server) {
      failedAt.delete(server);
    },
  };
}
