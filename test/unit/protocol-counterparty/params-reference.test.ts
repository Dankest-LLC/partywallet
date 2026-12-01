import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { COMPOSE_ACTIONS } from "@partywallet/protocol-api";
import { describe, expect, it } from "vitest";

const reportPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../packages/protocol-counterparty/docs/compose-params.md",
);
const report = readFileSync(reportPath, "utf8");
const actionSections = [
  ...report.matchAll(
    /^## Action: `([a-z]+)`\n\n([\s\S]*?)(?=^## |(?![\s\S]))/gm,
  ),
];

describe("Counterparty v11.4.0 compose parameter reference", () => {
  it("has exactly one parameter table for every runtime compose action", () => {
    const documentedActions = actionSections.map((match) => match[1]);

    expect(new Set(documentedActions)).toEqual(new Set(COMPOSE_ACTIONS));
    for (const action of COMPOSE_ACTIONS) {
      const sections = actionSections.filter((match) => match[1] === action);

      expect(sections, `${action} should have one section`).toHaveLength(1);
      expect(sections[0]?.[2]).toContain(
        "| Parameter | Requirement | Type and default | Meaning | Source |",
      );
      expect(sections[0]?.[2]).toMatch(
        /\| `[^`]+` \| (?:Required|Optional|Unavailable)/,
      );
      expect(sections[0]?.[2]).toMatch(
        /counterpartycore\/lib\/api\/(?:routes|compose|composer)\.py#L/,
      );
    }
  });
});
