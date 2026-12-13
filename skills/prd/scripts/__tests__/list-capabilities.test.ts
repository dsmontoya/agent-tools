import { describe, it, expect, beforeEach, afterEach } from "vitest";
import yaml from "js-yaml";
import { join } from "node:path";
import {
  listCapabilities,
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

const MARKETPLACE = `# Marketplace

## 1. Context

### 1.1 Background

Context prose that is numbered but is not a capability.

## 6. Product Capabilities

### 6.1 Buyer Capabilities

#### 6.1.1 Card Discovery

A buyer searches for a card.

**Rules:**

- A search returns matching Cards
- A term under three characters does not search

**Priority:** High

#### 6.1.10 Wishlist

Saving a card for later.

**Priority**: Low

## 7. Functional Requirements

### 7.1 Not a capability
`;

const ACCOUNTS = `# Accounts

## 6. Product Capabilities

### 6.2 Roles

Who may do what.

**Rules:**

- The default role is Buyer

**Priority:** high
`;

describe("listCapabilities", () => {
  let root: string;
  let bundle: string;

  beforeEach(() => {
    root = makeTempRoot("capabilities-corpus-");
    bundle = makeTempRoot("capabilities-bundle-");
    writeFixtureFile(bundle, "config.yaml", BUNDLE);
    writeFixtureFile(root, "marketplace.md", MARKETPLACE);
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
      "marketplace.md#6.1.1",
      "marketplace.md#6.1.10",
    ]);
  });

  it("identifies a capability by one composite source, not a pair", () => {
    const [, discovery] = listCapabilities({ corpusRoot: root, bundleDir: bundle }).capabilities;
    expect(discovery).toEqual({
      source: "marketplace.md#6.1.1",
      title: "Card Discovery",
      priority: "high",
      candidate_scenarios: [
        "A search returns matching Cards",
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
    expect(result.capabilities.map((c) => c.source)).toContain("marketplace.md#1.1");
  });

  it("returns nothing for a file whose capability section is absent", () => {
    expect(
      sectionsIn("## 2. Overview\n\n### 2.1 Thing\n", "x.md", "6. Product Capabilities"),
    ).toEqual([]);
  });

  it("skips the changes directory", () => {
    writeFixtureFile(root, "changes/draft/intent.md", MARKETPLACE);
    const result = listCapabilities({ corpusRoot: root, bundleDir: bundle });
    expect(result.capabilities.some((c) => c.source.startsWith("changes/"))).toBe(false);
  });

  it("orders sections numerically, not as strings", () => {
    const sections = listCapabilities({ corpusRoot: root, bundleDir: bundle })
      .capabilities.filter((c) => c.source.startsWith("marketplace.md"))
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
    writeFixtureFile(root, "marketplace.md", MARKETPLACE);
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
        capabilities: [{ source: "marketplace.md#6.9.9", title: "Removed" }],
      }),
    );

    const result = listCapabilities({ corpusRoot: root, bundleDir: bundle, mergeFile: prior });
    expect(result.removed).toEqual([{ source: "marketplace.md#6.9.9", title: "Removed" }]);
  });

  it("reads a legacy source/section pair so its removals still surface", () => {
    const prior = join(root, "..", "legacy.yaml");
    writeFixtureFile(
      root,
      "../legacy.yaml",
      yaml.dump({
        capabilities: [{ source: "marketplace.md", section: "6.9.9", title: "Removed" }],
      }),
    );

    const result = listCapabilities({ corpusRoot: root, bundleDir: bundle, mergeFile: prior });
    expect(result.removed).toEqual([{ source: "marketplace.md#6.9.9", title: "Removed" }]);
  });

  it("reports nothing removed when the corpus still holds everything", () => {
    const prior = join(root, "..", "current.yaml");
    writeFixtureFile(
      root,
      "../current.yaml",
      yaml.dump({
        capabilities: [{ source: "marketplace.md#6.1.1", title: "Card Discovery" }],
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
    writeFixtureFile(root, "marketplace.md", MARKETPLACE);
  });
  afterEach(() => {
    cleanupTempRoot(root);
    cleanupTempRoot(bundle);
  });

  it("commits only source and title, keeping the rest on stdout", () => {
    const parsed = yaml.load(toYaml(listCapabilities({ corpusRoot: root, bundleDir: bundle })));
    const rows = (parsed as { capabilities: Record<string, unknown>[] }).capabilities;
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(["source", "title"]);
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
    expect(emitted).toContain('"marketplace.md#6.1.1"');
    expect(yaml.load(emitted)).toMatchObject({
      capabilities: [{ source: "marketplace.md#6.1.1" }, { source: "marketplace.md#6.1.10" }],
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
    expect(sourceRef("marketplace.md", "6.2.1")).toBe("marketplace.md#6.2.1");
    expect(splitRef("marketplace.md#6.2.1")).toEqual({
      file: "marketplace.md",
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
