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
  type Decision,
  type CapabilityRow,
} from "../check-journeys.ts";
import { makeTempRoot, cleanupTempRoot, writeFixtureFile } from "./helpers.ts";

const CAPABILITIES = yaml.dump({
  capabilities: [
    {
      id: "account-registration",
      source: "accounts.md#6.1",
      title: "Account Registration and Authentication",
    },
    { id: "expense-submission", source: "expenses.md#6.2.1", title: "Expense Submission" },
    { id: "saved-searches", source: "expenses.md#6.2.10", title: "Saved Searches" },
  ],
  removed: [],
});

const PERSONAS = `# Personas

## Approver

Approves expenses.

## Employee

Submits expenses.
`;

const journey = (over: Partial<Journey> = {}): Journey => ({
  id: "track-an-expense",
  actors: ["anonymous", "employee"],
  goal: "Submit an expense and see it tracked",
  steps: ["Search for the vendor by part of its name", "Open the expense from a result row"],
  covers: ["expense-submission"],
  ...over,
});

const decision = (over: Partial<Decision> = {}): Decision => ({
  capability: "expense-submission",
  journey: true,
  rationale: "Submitting an expense at all; there is no other way in.",
  ...over,
});

/** The three capabilities of CAPABILITIES, as checkJourneys takes them. */
const CAPS = (): Map<string, CapabilityRow> =>
  new Map([
    [
      "account-registration",
      { source: "accounts.md#6.1", title: "Account Registration and Authentication" },
    ],
    ["expense-submission", { source: "expenses.md#6.2.1", title: "Expense Submission" }],
    ["saved-searches", { source: "expenses.md#6.2.10", title: "Saved Searches" }],
  ]);

describe("reading the files", () => {
  let root: string;
  beforeEach(() => {
    root = makeTempRoot("journeys-");
    writeFixtureFile(root, "capabilities.yaml", CAPABILITIES);
    writeFixtureFile(root, "personas.md", PERSONAS);
  });
  afterEach(() => cleanupTempRoot(root));

  it("keys capabilities by id, carrying the source for reporting", () => {
    const capabilities = readCapabilities(join(root, "capabilities.yaml"));
    expect([...capabilities.keys()]).toEqual([
      "account-registration",
      "expense-submission",
      "saved-searches",
    ]);
    expect(capabilities.get("saved-searches")).toEqual({
      source: "expenses.md#6.2.10",
      title: "Saved Searches",
    });
  });

  it("refuses a snapshot whose rows carry no id, naming the fix", () => {
    writeFixtureFile(
      root,
      "pre-ids.yaml",
      yaml.dump({ capabilities: [{ source: "accounts.md#6.1", title: "Accounts" }] }),
    );
    expect(() => readCapabilities(join(root, "pre-ids.yaml"))).toThrowError(
      /no .?id.?[\s\S]*list-capabilities\.ts/i,
    );
  });

  it("reads the decisions block alongside the journeys", () => {
    writeFixtureFile(
      root,
      "with-decisions.yaml",
      yaml.dump({ journeys: [journey()], decisions: [decision()] }),
    );
    const { journeys, decisions } = readJourneys(join(root, "with-decisions.yaml"));
    expect(journeys).toHaveLength(1);
    expect(decisions).toEqual([decision()]);
  });

  it("throws when a file is missing", () => {
    expect(() => readCapabilities(join(root, "nope.yaml"))).toThrowError(/does not exist/i);
  });

  it("throws when a file is not YAML", () => {
    writeFixtureFile(root, "broken.yaml", "journeys: [\n unclosed");
    expect(() => readJourneys(join(root, "broken.yaml"))).toThrowError(/YAML/i);
  });

  it("reads personas as the top-level headings of personas.md", () => {
    expect([...readPersonas(root)].sort()).toEqual(["approver", "employee"]);
  });

  it("returns no personas where the corpus publishes no personas file", () => {
    expect(readPersonas(join(root, "elsewhere")).size).toBe(0);
  });
});

describe("covers", () => {
  const capabilities = CAPS();
  const personas = new Set(["employee", "approver"]);

  it("passes when every ref resolves", () => {
    const result = checkJourneys([journey()], capabilities, personas);
    expect(result.dangling).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("fails a ref no capability holds", () => {
    const result = checkJourneys([journey({ covers: ["expense-finding"] })], capabilities, personas);
    expect(result.dangling).toEqual([{ id: "track-an-expense", ref: "expense-finding" }]);
    expect(result.ok).toBe(false);
  });

  it("hints at the migration when a ref is a pre-id source string", () => {
    const result = checkJourneys(
      [journey({ covers: ["expenses.md#6.2.1"] })],
      capabilities,
      personas,
    );
    expect(result.dangling[0]!.hint).toMatch(/capability id/);
    expect(result.ok).toBe(false);
  });

  it("treats one capability covered by two journeys as covered, not duplicated", () => {
    const result = checkJourneys(
      [
        journey({ id: "grant-elevated-access", covers: ["account-registration"] }),
        journey({ id: "revoke-elevated-access", covers: ["account-registration"] }),
      ],
      capabilities,
      personas,
      [],
      [decision({ capability: "account-registration" })],
    );
    expect(result.contradictions).toEqual([]);
    expect(result.ok).toBe(true);
  });
});

describe("decisions", () => {
  const capabilities = CAPS();
  const personas = new Set(["employee", "approver"]);
  const check = (decisions: Decision[], journeys: Journey[] = [journey()]) =>
    checkJourneys(journeys, capabilities, personas, [], decisions);

  it("reports a capability nobody has decided about, without failing on it", () => {
    const result = check([decision()]);
    expect(result.undecided).toEqual([
      {
        capability: "account-registration",
        source: "accounts.md#6.1",
        title: "Account Registration and Authentication",
      },
      { capability: "saved-searches", source: "expenses.md#6.2.10", title: "Saved Searches" },
    ]);
    expect(result.ok).toBe(true);
  });

  it("accepts a recorded NO for a capability no journey covers", () => {
    const result = check([
      decision(),
      decision({
        capability: "saved-searches",
        journey: false,
        rationale: "An employee can re-run the search by hand; nothing is blocked.",
      }),
    ]);
    expect(result.contradictions).toEqual([]);
    expect(result.decisions).toBe(2);
    expect(result.ok).toBe(true);
  });

  it("fails a YES that no journey covers", () => {
    const result = check([decision(), decision({ capability: "saved-searches", journey: true })]);
    expect(result.contradictions).toEqual([
      { capability: "saved-searches", decided: true, covered: false },
    ]);
    expect(result.ok).toBe(false);
  });

  it("fails a NO on a capability a journey does cover", () => {
    const result = check([decision({ journey: false })]);
    expect(result.contradictions).toEqual([
      { capability: "expense-submission", decided: false, covered: true },
    ]);
    expect(result.ok).toBe(false);
  });

  it("fails a decision naming no capability", () => {
    const result = check([decision({ capability: "expense-findability" })]);
    expect(result.unknown_capabilities).toEqual(["expense-findability"]);
    expect(result.ok).toBe(false);
  });

  it("fails a capability decided twice", () => {
    const result = check([decision(), decision({ rationale: "Also this." })]);
    expect(result.duplicate_decisions).toEqual(["expense-submission"]);
    expect(result.ok).toBe(false);
  });
});

describe("malformed decisions", () => {
  let root: string;
  beforeEach(() => (root = makeTempRoot("decisions-malformed-")));
  afterEach(() => cleanupTempRoot(root));

  const read = (decisions: unknown[]) => {
    writeFixtureFile(root, "journeys.yaml", yaml.dump({ journeys: [journey()], decisions }));
    return readJourneys(join(root, "journeys.yaml"));
  };

  it("flags a decision with no rationale, which is the whole point of the record", () => {
    const { malformed, decisions } = read([{ capability: "expense-submission", journey: true }]);
    expect(malformed[0]!.problem).toMatch(/no rationale/);
    expect(decisions).toEqual([]);
  });

  it("flags a decision whose journey flag is not a boolean", () => {
    const { malformed } = read([
      { capability: "expense-submission", journey: "yes", rationale: "Because." },
    ]);
    expect(malformed[0]!.problem).toMatch(/true or false/);
  });

  it("flags a decision naming no capability", () => {
    const { malformed } = read([{ journey: false, rationale: "Because." }]);
    expect(malformed[0]!.problem).toMatch(/no capability/);
  });

  it("fails the run on a malformed decision", () => {
    const { journeys, decisions, malformed } = read([{ capability: "expense-submission" }]);
    const result = checkJourneys(journeys, CAPS(), new Set(), malformed, decisions);
    expect(result.ok).toBe(false);
  });
});

describe("actors", () => {
  const capabilities = CAPS();

  it("accepts a corpus persona and the implicit anonymous", () => {
    const result = checkJourneys([journey()], capabilities, new Set(["employee", "approver"]));
    expect(result.unknown_actors).toEqual([]);
    expect(IMPLICIT_ACTORS).toContain("anonymous");
  });

  it("reports an actor no persona names", () => {
    const result = checkJourneys(
      [journey({ actors: ["employee", "contractor"] })],
      capabilities,
      new Set(["employee"]),
    );
    expect(result.unknown_actors).toEqual([{ id: "track-an-expense", actor: "contractor" }]);
  });

  it("does not fail the run on an unknown actor", () => {
    const result = checkJourneys(
      [journey({ actors: ["contractor"] })],
      capabilities,
      new Set(["employee"]),
    );
    expect(result.ok).toBe(true);
  });

  it("skips the check where the corpus publishes no personas", () => {
    const result = checkJourneys([journey({ actors: ["anything"] })], capabilities, new Set());
    expect(result.unknown_actors).toEqual([]);
  });

  it("compares case-insensitively", () => {
    const result = checkJourneys([journey({ actors: ["Employee"] })], capabilities, new Set(["employee"]));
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
    const { malformed } = read([{ id: "x", actors: ["employee"], steps: ["a"], covers: ["y#1"] }]);
    expect(malformed[0]!.problem).toMatch(/no goal/);
  });

  it("flags a journey with no steps", () => {
    const { malformed } = read([
      { id: "x", actors: ["employee"], goal: "g", steps: [], covers: ["y#1"] },
    ]);
    expect(malformed[0]!.problem).toMatch(/no steps/);
  });

  it("flags a journey that covers nothing", () => {
    const { malformed } = read([
      { id: "x", actors: ["employee"], goal: "g", steps: ["a"], covers: [] },
    ]);
    expect(malformed[0]!.problem).toMatch(/covers nothing/);
  });

  it("fails the run on a malformed journey", () => {
    const { journeys, malformed } = read([{ id: "", goal: "g" }]);
    const result = checkJourneys(journeys, new Map(), new Set(), malformed);
    expect(result.ok).toBe(false);
  });

  it("fails on a duplicate id", () => {
    const result = checkJourneys([journey(), journey()], CAPS(), new Set());
    expect(result.duplicate_ids).toEqual(["track-an-expense"]);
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

  it("sorts decisions by capability, with their fields in order", () => {
    const emitted = toYaml(
      [journey()],
      [decision({ capability: "saved-searches", journey: false }), decision()],
    );
    const rows = (yaml.load(emitted) as { decisions: Record<string, unknown>[] }).decisions;
    expect(rows.map((r) => r.capability)).toEqual(["expense-submission", "saved-searches"]);
    expect(Object.keys(rows[0]!)).toEqual(["capability", "journey", "rationale"]);
  });

  it("says in the file why a decision is recorded rather than derived", () => {
    const emitted = toYaml([journey()], [decision()]);
    expect(emitted).toMatch(/journey is still the verdict/i);
    expect(emitted).toMatch(/deliberate NO/);
  });

  it("round-trips journeys and decisions through readJourneys unchanged", () => {
    const root = makeTempRoot("journeys-roundtrip-");
    try {
      writeFixtureFile(root, "journeys.yaml", toYaml([journey()], [decision()]));
      const { journeys, decisions, malformed } = readJourneys(join(root, "journeys.yaml"));
      expect(malformed).toEqual([]);
      expect(journeys).toEqual([journey()]);
      expect(decisions).toEqual([decision()]);
    } finally {
      cleanupTempRoot(root);
    }
  });

  it("names a capability id in covers, never a source ref", () => {
    const emitted = toYaml([journey()], [decision()]);
    expect(emitted).toContain('"expense-submission"');
    expect(emitted).not.toContain("expenses.md#");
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
