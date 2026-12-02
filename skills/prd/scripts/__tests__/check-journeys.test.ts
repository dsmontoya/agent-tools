import { describe, it, expect, beforeEach, afterEach } from "vitest";
import yaml from "js-yaml";
import { join } from "node:path";
import {
  checkJourneys,
  readCapabilities,
  readJourneys,
  readPersonas,
  toYaml,
  parseArgs,
  IMPLICIT_ACTORS,
  type Journey,
} from "../check-journeys.ts";
import { makeTempRoot, cleanupTempRoot, writeFixtureFile } from "./helpers.ts";

const CAPABILITIES = yaml.dump({
  root: "docs/product-requirement-documents",
  capabilities: [
    { source: "accounts.md#6.1", title: "Account Registration and Authentication" },
    { source: "marketplace.md#6.2.1", title: "Card Discovery" },
    { source: "marketplace.md#6.2.10", title: "Wishlist" },
  ],
  removed: [],
});

const PERSONAS = `# Personas

## Seller

Sells cards.

## Buyer

Buys cards.
`;

const journey = (over: Partial<Journey> = {}): Journey => ({
  id: "browse-catalog",
  actors: ["anonymous", "buyer"],
  goal: "Find a card and see what it costs",
  steps: ["Search for a card by part of its name", "Open a Card page from a result row"],
  covers: ["marketplace.md#6.2.1"],
  ...over,
});

describe("reading the files", () => {
  let root: string;
  beforeEach(() => {
    root = makeTempRoot("journeys-");
    writeFixtureFile(root, "capabilities.yaml", CAPABILITIES);
    writeFixtureFile(root, "personas.md", PERSONAS);
  });
  afterEach(() => cleanupTempRoot(root));

  it("reads capability refs and titles from the snapshot", () => {
    const capabilities = readCapabilities(join(root, "capabilities.yaml"));
    expect([...capabilities.keys()]).toEqual([
      "accounts.md#6.1",
      "marketplace.md#6.2.1",
      "marketplace.md#6.2.10",
    ]);
    expect(capabilities.get("marketplace.md#6.2.10")).toBe("Wishlist");
  });

  it("throws when a file is missing", () => {
    expect(() => readCapabilities(join(root, "nope.yaml"))).toThrowError(/does not exist/i);
  });

  it("throws when a file is not YAML", () => {
    writeFixtureFile(root, "broken.yaml", "journeys: [\n unclosed");
    expect(() => readJourneys(join(root, "broken.yaml"))).toThrowError(/YAML/i);
  });

  it("reads personas as the top-level headings of personas.md", () => {
    expect([...readPersonas(root)].sort()).toEqual(["buyer", "seller"]);
  });

  it("returns no personas where the corpus publishes no personas file", () => {
    expect(readPersonas(join(root, "elsewhere")).size).toBe(0);
  });
});

describe("covers", () => {
  const capabilities = new Map([
    ["accounts.md#6.1", "Account Registration and Authentication"],
    ["marketplace.md#6.2.1", "Card Discovery"],
    ["marketplace.md#6.2.10", "Wishlist"],
  ]);
  const personas = new Set(["buyer", "seller"]);

  it("passes when every ref resolves", () => {
    const result = checkJourneys([journey()], capabilities, personas);
    expect(result.dangling).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("fails a ref no capability holds", () => {
    const result = checkJourneys(
      [journey({ covers: ["marketplace.md#9.9.9"] })],
      capabilities,
      personas,
    );
    expect(result.dangling).toEqual([{ id: "browse-catalog", ref: "marketplace.md#9.9.9" }]);
    expect(result.ok).toBe(false);
  });

  it("reports an uncovered capability without failing on it", () => {
    const result = checkJourneys([journey()], capabilities, personas);
    expect(result.uncovered.map((c) => c.source)).toEqual([
      "accounts.md#6.1",
      "marketplace.md#6.2.10",
    ]);
    expect(result.ok).toBe(true);
  });

  it("treats one capability covered by two journeys as covered, not duplicated", () => {
    const result = checkJourneys(
      [
        journey({ id: "grant-seller-access", covers: ["accounts.md#6.1"] }),
        journey({ id: "revoke-seller-access", covers: ["accounts.md#6.1"] }),
      ],
      capabilities,
      personas,
    );
    expect(result.uncovered.map((c) => c.source)).not.toContain("accounts.md#6.1");
    expect(result.ok).toBe(true);
  });
});

describe("actors", () => {
  const capabilities = new Map([["marketplace.md#6.2.1", "Card Discovery"]]);

  it("accepts a corpus persona and the implicit anonymous", () => {
    const result = checkJourneys([journey()], capabilities, new Set(["buyer", "seller"]));
    expect(result.unknown_actors).toEqual([]);
    expect(IMPLICIT_ACTORS).toContain("anonymous");
  });

  it("reports an actor no persona names", () => {
    const result = checkJourneys(
      [journey({ actors: ["buyer", "wholesaler"] })],
      capabilities,
      new Set(["buyer"]),
    );
    expect(result.unknown_actors).toEqual([{ id: "browse-catalog", actor: "wholesaler" }]);
  });

  it("does not fail the run on an unknown actor", () => {
    const result = checkJourneys(
      [journey({ actors: ["wholesaler"] })],
      capabilities,
      new Set(["buyer"]),
    );
    expect(result.ok).toBe(true);
  });

  it("skips the check where the corpus publishes no personas", () => {
    const result = checkJourneys([journey({ actors: ["anything"] })], capabilities, new Set());
    expect(result.unknown_actors).toEqual([]);
  });

  it("compares case-insensitively", () => {
    const result = checkJourneys([journey({ actors: ["Buyer"] })], capabilities, new Set(["buyer"]));
    expect(result.unknown_actors).toEqual([]);
  });
});

describe("malformed journeys", () => {
  let root: string;
  beforeEach(() => (root = makeTempRoot("journeys-malformed-")));
  afterEach(() => cleanupTempRoot(root));

  const read = (journeys: unknown[]) => {
    writeFixtureFile(root, "journeys.yaml", yaml.dump({ journeys }));
    return readJourneys(join(root, "journeys.yaml"));
  };

  it("flags a journey with no goal, because the goal is the test title", () => {
    const { malformed } = read([{ id: "x", actors: ["buyer"], steps: ["a"], covers: ["y#1"] }]);
    expect(malformed[0]!.problem).toMatch(/no goal/);
  });

  it("flags a journey with no steps", () => {
    const { malformed } = read([
      { id: "x", actors: ["buyer"], goal: "g", steps: [], covers: ["y#1"] },
    ]);
    expect(malformed[0]!.problem).toMatch(/no steps/);
  });

  it("flags a journey that covers nothing", () => {
    const { malformed } = read([
      { id: "x", actors: ["buyer"], goal: "g", steps: ["a"], covers: [] },
    ]);
    expect(malformed[0]!.problem).toMatch(/covers nothing/);
  });

  it("fails the run on a malformed journey", () => {
    const { journeys, malformed } = read([{ id: "", goal: "g" }]);
    const result = checkJourneys(journeys, new Map(), new Set(), malformed);
    expect(result.ok).toBe(false);
  });

  it("fails on a duplicate id", () => {
    const result = checkJourneys(
      [journey(), journey()],
      new Map([["marketplace.md#6.2.1", "Card Discovery"]]),
      new Set(),
    );
    expect(result.duplicate_ids).toEqual(["browse-catalog"]);
    expect(result.ok).toBe(false);
  });

  it("reads an empty file as no journeys rather than throwing", () => {
    writeFixtureFile(root, "empty.yaml", "journeys:\n");
    expect(readJourneys(join(root, "empty.yaml")).journeys).toEqual([]);
  });
});

describe("output", () => {
  it("emits the five fields in a stable order, sorted by id", () => {
    const emitted = toYaml([journey({ id: "zebra" }), journey({ id: "alpha" })]);
    const rows = (yaml.load(emitted) as { journeys: Record<string, unknown>[] }).journeys;
    expect(rows.map((r) => r.id)).toEqual(["alpha", "zebra"]);
    expect(Object.keys(rows[0]!)).toEqual(["id", "actors", "goal", "steps", "covers"]);
  });

  it("carries no verdict field, because the journey is the verdict", () => {
    expect(toYaml([journey()])).toMatch(/the journey IS the verdict/);
  });

  it("round-trips through readJourneys unchanged", () => {
    const root = makeTempRoot("journeys-roundtrip-");
    try {
      writeFixtureFile(root, "journeys.yaml", toYaml([journey()]));
      const { journeys, malformed } = readJourneys(join(root, "journeys.yaml"));
      expect(malformed).toEqual([]);
      expect(journeys).toEqual([journey()]);
    } finally {
      cleanupTempRoot(root);
    }
  });

  it("quotes a covers ref so its # is not read as a comment", () => {
    expect(toYaml([journey()])).toContain('"marketplace.md#6.2.1"');
  });

  it("parses the argument forms", () => {
    expect(parseArgs(["node", "x", "j.yaml", "c.yaml", "corpus", "--format", "yaml"])).toEqual({
      journeysFile: "j.yaml",
      capabilitiesFile: "c.yaml",
      corpusRoot: "corpus",
      format: "yaml",
    });
    expect(() => parseArgs(["node", "x", "j.yaml", "--format", "toml"])).toThrowError(
      /json or yaml/,
    );
  });
});
