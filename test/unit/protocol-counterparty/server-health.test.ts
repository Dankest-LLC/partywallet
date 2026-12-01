import { describe, expect, it } from "vitest";

import { createServerHealth } from "../../../packages/protocol-counterparty/src/serverHealth";

describe("createServerHealth", () => {
  const servers = ["primary", "secondary", "tertiary"] as const;

  it("keeps caller order when no servers are cooling down", () => {
    const health = createServerHealth();

    expect(health.order(servers)).toEqual(servers);
  });

  it("moves one cooling server behind healthy servers", () => {
    const health = createServerHealth();
    health.markFailed("secondary");

    expect(health.order(servers)).toEqual(["primary", "tertiary", "secondary"]);
  });

  it("keeps caller order when all servers are cooling down", () => {
    const health = createServerHealth();
    servers.forEach((server) => health.markFailed(server));

    expect(health.order(servers)).toEqual(servers);
  });

  it("ends a cooldown early when a server succeeds", () => {
    const health = createServerHealth();
    health.markFailed("primary");
    expect(health.order(servers)).toEqual(["secondary", "tertiary", "primary"]);

    health.markOk("primary");

    expect(health.order(servers)).toEqual(servers);
  });

  it("restores a failed server to its configured place after the cooldown", () => {
    let currentTime = 1_000;
    const health = createServerHealth({ cooldownMs: 500, now: () => currentTime });
    health.markFailed("secondary");

    currentTime = 1_499;
    expect(health.order(servers)).toEqual(["primary", "tertiary", "secondary"]);

    currentTime = 1_500;
    expect(health.order(servers)).toEqual(servers);
  });

  it("does not add a failed server absent from the caller's list", () => {
    const health = createServerHealth();
    health.markFailed("other");

    expect(health.order(servers)).toEqual(servers);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid cooldown %s",
    (cooldownMs) => {
      expect(() => createServerHealth({ cooldownMs })).toThrow(TypeError);
    },
  );
});
