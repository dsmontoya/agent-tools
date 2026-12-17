import { describe, it, expect, beforeEach, afterEach } from "vitest";
import yaml from "js-yaml";
import { join } from "node:path";
import {
  listCapabilities,
  slugify,
  sectionsIn,
  priorityIn,
  rulesIn,
  sameHeading,
  compareSections,
  sourceRef,
  splitRef,
  toYaml,
  parseArgs,
} from "../list-capabilities.ts";
import { makeTempRoot, cleanupTempRoot, writeFixtureFile } from "./helpers.ts";

const BUNDLE = [
  "name: prd",
  "version: 1.0.0",
  "artifacts:",
  "  prd:",
  "    template: prd.md",
  "    storage: per_instance",
  '    path_pattern: "{slug}.md"',
  "    roles:",
  '      problem: "2. Product Overview"',
  '      users: "5. Target Users"',
  '      success: "3.2 OKR"',
  '      capability: "6. Product Capabilities"',
].join("\n");

const EXPENSES = `# Expenses

## 1. Context

### 1.1 Background

Context prose that is numbered but is not a capability.

## 6. Product Capabilities

### 6.1 Employee Capabilities

#### 6.1.1 Expense Submission

An employee submits an expense.

**Rules:**

- A submitted expense carries an amount and a category
- A term under three characters does not search

**Priority:** High

#### 6.1.10 Saved Searches

Saving a search for later.

**Priority**: Low

## 7. Functional Requirements

### 7.1 Not a capability
`;

const ACCOUNTS = `# Accounts

## 6. Product Capabilities

### 6.2 Roles

Who may do what.

**Rules:**

- The default role is Employee

**Priority:** high
`;

describe("listCapabilities", () => {
  let root: string;
  let bundle: string;

  beforeEach(() => {
    root = makeTempRoot("capabilities-corpus-");
    bundle = makeTempRoot("capabilities-bundle-");
    writeFixtureFile(bundle, "config.yaml", BUNDLE);
    writeFixtureFile(root, "expenses.md", EXPENSES);
    writeFixtureFile(root, "accounts.md", ACCOUNTS);
  });
  afterEach(() => {
    cleanupTempRoot(root);
    cleanupTempRoot(bundle);
  });

  it("throws when the corpus root does not exist", () => {
    expect(() => listCapabilities({ corpusRoot: join(root, "nope") })).toThrowError(
      /does not exist/i,
    );
  });

  it("extracts only the sections under the capability role", () => {
    const result = listCapabilities({ corpusRoot: root, bundleDir: bundle });

    expect(result.mode).toBe("bundle");
    expect(result.capabilities.map((c) => c.source)).toEqual([
      "accounts.md#6.2",
      "expenses.md#6.1.1",
      "expenses.md#6.1.10",
    ]);
  });

  it("identifies a capability by one composite source, not a pair", () => {
    const [, discovery] = listCapabilities({ corpusRoot: root, bundleDir: bundle }).capabilities;
    expect(discovery).toEqual({
      id: "expense-submission",
      source: "expenses.md#6.1.1",
      title: "Expense Submission",
      priority: "high",
      candidate_scenarios: [
        "A submitted expense carries an amount and a category",
        "A term under three characters does not search",
      ],
    });
  });

  it("records no verdict anywhere — the journey file states that", () => {
    const result = listCapabilities({ corpusRoot: root, bundleDir: bundle });
    for (const capability of result.capabilities) {
      expect(capability).not.toHaveProperty("journey");
      expect(capability).not.toHaveProperty("needs_journey");
      expect(capability).not.toHaveProperty("reason");
    }
  });

  it("falls back to every numbered heading with no bundle, and says so", () => {
    const result = listCapabilities({ corpusRoot: root });
    expect(result.mode).toBe("numbered");
    // Context sections are numbered too — which is exactly why the fallback is
    // noisier, and why the mode is reported.
    expect(result.capabilities.map((c) => c.source)).toContain("expenses.md#1.1");
  });

  it("returns nothing for a file whose capability section is absent", () => {
    expect(
      sectionsIn("## 2. Overview\n\n### 2.1 Thing\n", "x.md", "6. Product Capabilities"),
    ).toEqual([]);
  });

  it("skips the changes directory", () => {
    writeFixtureFile(root, "changes/draft/intent.md", EXPENSES);
    const result = listCapabilities({ corpusRoot: root, bundleDir: bundle });
    expect(result.capabilities.some((c) => c.source.startsWith("changes/"))).toBe(false);
  });

  it("orders sections numerically, not as strings", () => {
    const sections = listCapabilities({ corpusRoot: root, bundleDir: bundle })
      .capabilities.filter((c) => c.source.startsWith("expenses.md"))
      .map((c) => splitRef(c.source).section);
    expect(sections).toEqual(["6.1.1", "6.1.10"]);
  });
});

describe("priority", () => {
  it("reads the colon-inside-bold spelling", () => {
    expect(priorityIn(["**Priority:** High"])).toBe("high");
  });

  it("reads the colon-outside-bold spelling the builtin template uses", () => {
    expect(priorityIn(["**Priority**: Medium"])).toBe("medium");
  });

  it("is null when the section states none", () => {
    expect(priorityIn(["Some prose.", "- a rule"])).toBeNull();
  });
});

describe("candidate scenarios", () => {
  it("collects the bullets under a rules block", () => {
    expect(rulesIn(["**Rules:**", "", "- First rule", "- Second rule"])).toEqual([
      "First rule",
      "Second rule",
    ]);
  });

  it("is empty when the section states no rules", () => {
    expect(rulesIn(["Just prose.", "", "**Priority:** High"])).toEqual([]);
  });

  it("stops at the next bold block rather than swallowing it", () => {
    expect(rulesIn(["**Rules:**", "- Only this", "", "**Priority:** High", "- not a rule"])).toEqual(
      ["Only this"],
    );
  });
});

describe("fenced code", () => {
  it("does not end the capability window at a #-comment inside a code block", () => {
    const content = [
      "## 6. Product Capabilities",
      "",
      "### 6.1 Order Export",
      "",
      "```bash",
      "# export last month's orders",
      "shop export --since 2026-11-01",
      "```",
      "",
      "### 6.2 Refunds",
      "",
      "**Priority:** High",
    ].join("\n");
    expect(
      sectionsIn(content, "shop.md", "6. Product Capabilities").map((c) => c.source),
    ).toEqual(["shop.md#6.1", "shop.md#6.2"]);
  });
});

describe("removal detection", () => {
  let root: string;
  let bundle: string;
  beforeEach(() => {
    root = makeTempRoot("capabilities-corpus-");
    bundle = makeTempRoot("capabilities-bundle-");
    writeFixtureFile(bundle, "config.yaml", BUNDLE);
    writeFixtureFile(root, "expenses.md", EXPENSES);
  });
  afterEach(() => {
    cleanupTempRoot(root);
    cleanupTempRoot(bundle);
  });

  it("reports a capability the corpus no longer holds rather than dropping it", () => {
    const prior = join(root, "..", "stale.yaml");
    writeFixtureFile(
      root,
      "../stale.yaml",
      yaml.dump({
        capabilities: [{ source: "expenses.md#6.9.9", title: "Removed" }],
      }),
    );

    const result = listCapabilities({ corpusRoot: root, bundleDir: bundle, mergeFile: prior });
    expect(result.removed).toEqual([{ id: "", source: "expenses.md#6.9.9", title: "Removed" }]);
  });

  it("reads a legacy source/section pair so its removals still surface", () => {
    const prior = join(root, "..", "legacy.yaml");
    writeFixtureFile(
      root,
      "../legacy.yaml",
      yaml.dump({
        capabilities: [{ source: "expenses.md", section: "6.9.9", title: "Removed" }],
      }),
    );

    const result = listCapabilities({ corpusRoot: root, bundleDir: bundle, mergeFile: prior });
    expect(result.removed).toEqual([{ id: "", source: "expenses.md#6.9.9", title: "Removed" }]);
  });

  it("reports nothing removed when the corpus still holds everything", () => {
    const prior = join(root, "..", "current.yaml");
    writeFixtureFile(
      root,
      "../current.yaml",
      yaml.dump({
        capabilities: [{ source: "expenses.md#6.1.1", title: "Expense Submission" }],
      }),
    );

    expect(
      listCapabilities({ corpusRoot: root, bundleDir: bundle, mergeFile: prior }).removed,
    ).toEqual([]);
  });

  it("rejects a merge file that is not YAML", () => {
    const broken = join(root, "..", "broken.yaml");
    writeFixtureFile(root, "../broken.yaml", "capabilities: [\n  unclosed");
    expect(() =>
      listCapabilities({ corpusRoot: root, bundleDir: bundle, mergeFile: broken }),
    ).toThrow(/YAML/i);
  });
});

describe("output", () => {
  let root: string;
  let bundle: string;
  beforeEach(() => {
    root = makeTempRoot("capabilities-corpus-");
    bundle = makeTempRoot("capabilities-bundle-");
    writeFixtureFile(bundle, "config.yaml", BUNDLE);
    writeFixtureFile(root, "expenses.md", EXPENSES);
  });
  afterEach(() => {
    cleanupTempRoot(root);
    cleanupTempRoot(bundle);
  });

  it("commits only source and title, keeping the rest on stdout", () => {
    const parsed = yaml.load(toYaml(listCapabilities({ corpusRoot: root, bundleDir: bundle })));
    const rows = (parsed as { capabilities: Record<string, unknown>[] }).capabilities;
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(["id", "source", "title"]);
    }
  });

  it("omits the extraction mode from the committed file", () => {
    const parsed = yaml.load(toYaml(listCapabilities({ corpusRoot: root, bundleDir: bundle })));
    expect(parsed).not.toHaveProperty("mode");
  });

  it("omits the corpus root, an absolute path of the machine that ran it", () => {
    const emitted = toYaml(listCapabilities({ corpusRoot: root, bundleDir: bundle }));
    expect(yaml.load(emitted)).not.toHaveProperty("root");
    expect(emitted).not.toContain(root);
  });

  it("quotes a source so its # is not read as a comment", () => {
    const emitted = toYaml(listCapabilities({ corpusRoot: root, bundleDir: bundle }));
    expect(emitted).toContain('"expenses.md#6.1.1"');
    expect(yaml.load(emitted)).toMatchObject({
      capabilities: [{ source: "expenses.md#6.1.1" }, { source: "expenses.md#6.1.10" }],
    });
  });

  it("says the file is a snapshot rather than a decision", () => {
    expect(toYaml(listCapabilities({ corpusRoot: root, bundleDir: bundle }))).toMatch(
      /snapshot, not a decision/,
    );
  });
});

describe("helpers", () => {
  it("matches a role heading with or without its numbering", () => {
    expect(sameHeading("6. Product Capabilities", "6. Product Capabilities")).toBe(true);
    expect(sameHeading("7. Product Capabilities", "Product Capabilities")).toBe(true);
    expect(sameHeading("6. Product Capabilities", "Target Users")).toBe(false);
  });

  it("sorts sections numerically", () => {
    expect(["6.2.10", "6.2.9", "6.1"].sort(compareSections)).toEqual(["6.1", "6.2.9", "6.2.10"]);
  });

  it("round-trips a composite ref", () => {
    expect(sourceRef("expenses.md", "6.2.1")).toBe("expenses.md#6.2.1");
    expect(splitRef("expenses.md#6.2.1")).toEqual({
      file: "expenses.md",
      section: "6.2.1",
    });
  });

  it("splits on the last hash, so a hash in a filename survives", () => {
    expect(splitRef("a#b.md#6.1")).toEqual({ file: "a#b.md", section: "6.1" });
  });

  it("parses the argument forms", () => {
    expect(parseArgs(["node", "x", "root", "bundle", "--format", "yaml"])).toEqual({
      corpusRoot: "root",
      bundleDir: "bundle",
      format: "yaml",
    });
    expect(() => parseArgs(["node", "x", "root", "--format", "toml"])).toThrowError(/json or yaml/);
  });
});

describe("capability ids", () => {
  let root: string;
  let bundle: string;
  const run = (mergeFile?: string) =>
    listCapabilities({ corpusRoot: root, bundleDir: bundle, mergeFile });
  const priorFile = (name: string, capabilities: unknown[]) => {
    writeFixtureFile(root, "../" + name, yaml.dump({ capabilities }));
    return join(root, "..", name);
  };

  beforeEach(() => {
    root = makeTempRoot("capabilities-ids-");
    bundle = makeTempRoot("capabilities-ids-bundle-");
    writeFixtureFile(bundle, "config.yaml", BUNDLE);
    writeFixtureFile(root, "expenses.md", EXPENSES);
  });
  afterEach(() => {
    cleanupTempRoot(root);
    cleanupTempRoot(bundle);
  });

  it("slugs a title, folding diacritics rather than dropping them", () => {
    expect(slugify("Expense Submission")).toBe("expense-submission");
    expect(slugify("Bulk Import via CSV Upload")).toBe("bulk-import-via-csv-upload");
    expect(slugify("Pokémon Sets")).toBe("pokemon-sets");
    expect(slugify("6.2.1 — Discovery!")).toBe("6-2-1-discovery");
    expect(slugify("???")).toBe("capability");
  });

  it("generates an id from the title", () => {
    expect(run().capabilities.map((c) => c.id)).toEqual(["expense-submission", "saved-searches"]);
  });

  it("suffixes a collision so every id is unique", () => {
    writeFixtureFile(
      root,
      "accounts.md",
      "# Accounts\n\n## 6. Product Capabilities\n\n### 6.1 Expense Submission\n\nAlso submission.\n",
    );
    const ids = run().capabilities.map((c) => c.id);
    expect(ids).toEqual(["expense-submission", "expense-submission-2", "saved-searches"]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps a hand-shortened id through a title rewording", () => {
    const prior = priorFile("short.yaml", [
      { id: "discovery", source: "expenses.md#6.1.1", title: "Something Else Entirely" },
    ]);
    const capability = run(prior).capabilities.find((c) => c.source === "expenses.md#6.1.1");
    expect(capability!.id).toBe("discovery");
  });

  it("keeps an id through a renumbering, by matching on the title", () => {
    const prior = priorFile("renumbered.yaml", [
      { id: "discovery", source: "expenses.md#6.4.4", title: "Expense Submission" },
    ]);
    const result = run(prior);
    expect(result.capabilities.find((c) => c.source === "expenses.md#6.1.1")!.id).toBe(
      "discovery",
    );
    // The section moved; the capability did not, so this is not a removal.
    expect(result.removed).toEqual([]);
  });

  it("never reuses an authored id for a different capability", () => {
    const prior = priorFile("taken.yaml", [
      { id: "saved-searches", source: "expenses.md#6.1.1", title: "Expense Submission" },
    ]);
    const byId = new Map(run(prior).capabilities.map((c) => [c.source, c.id]));
    expect(byId.get("expenses.md#6.1.1")).toBe("saved-searches");
    expect(byId.get("expenses.md#6.1.10")).toBe("saved-searches-2");
  });

  it("generates ids for a snapshot written before ids existed", () => {
    const prior = priorFile("pre-ids.yaml", [
      { source: "expenses.md#6.1.1", title: "Expense Submission" },
    ]);
    const result = run(prior);
    expect(result.capabilities.map((c) => c.id)).toEqual(["expense-submission", "saved-searches"]);
    expect(result.removed).toEqual([]);
  });

  it("emits the id first, so it reads as the row's identity", () => {
    const rows = (yaml.load(toYaml(run())) as { capabilities: Record<string, unknown>[] })
      .capabilities;
    expect(Object.keys(rows[0]!)).toEqual(["id", "source", "title"]);
  });
});
