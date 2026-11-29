import { describe, it, expect, beforeEach, afterEach } from "vitest";
import yaml from "js-yaml";
import { join } from "node:path";
import {
  listJourneys,
  sectionsIn,
  priorityIn,
  rulesIn,
  sameHeading,
  compareSections,
  toYaml,
  parseArgs,
} from "../list-journeys.ts";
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

describe("listJourneys", () => {
  let root: string;
  let bundle: string;

  beforeEach(() => {
    root = makeTempRoot("journeys-corpus-");
    bundle = makeTempRoot("journeys-bundle-");
    writeFixtureFile(bundle, "config.yaml", BUNDLE);
    writeFixtureFile(root, "marketplace.md", MARKETPLACE);
    writeFixtureFile(root, "accounts.md", ACCOUNTS);
  });
  afterEach(() => {
    cleanupTempRoot(root);
    cleanupTempRoot(bundle);
  });

  it("throws when the corpus root does not exist", () => {
    expect(() => listJourneys({ corpusRoot: join(root, "nope") })).toThrowError(/does not exist/i);
  });

  it("extracts only the sections under the capability role", () => {
    const result = listJourneys({ corpusRoot: root, bundleDir: bundle });

    expect(result.mode).toBe("bundle");
    expect(result.capabilities.map((c) => `${c.source} ${c.section}`)).toEqual([
      "accounts.md 6.2",
      "marketplace.md 6.1.1",
      "marketplace.md 6.1.10",
    ]);
  });

  it("carries the source, title, level and line of each capability", () => {
    const [, discovery] = listJourneys({ corpusRoot: root, bundleDir: bundle }).capabilities;
    expect(discovery).toMatchObject({
      source: "marketplace.md",
      section: "6.1.1",
      title: "Card Discovery",
      heading_level: 4,
    });
    expect(discovery!.line).toBeGreaterThan(0);
  });

  it("falls back to every numbered heading with no bundle, and says so", () => {
    const result = listJourneys({ corpusRoot: root });
    expect(result.mode).toBe("numbered");
    // Context sections are numbered too — which is exactly why the fallback
    // is noisier, and why the mode is reported.
    expect(result.capabilities.map((c) => c.section)).toContain("1.1");
  });

  it("returns nothing for a file whose capability section is absent", () => {
    expect(sectionsIn("## 2. Overview\n\n### 2.1 Thing\n", "x.md", "6. Product Capabilities"))
      .toEqual([]);
  });

  it("skips the changes directory", () => {
    writeFixtureFile(root, "changes/draft/intent.md", MARKETPLACE);
    const result = listJourneys({ corpusRoot: root, bundleDir: bundle });
    expect(result.capabilities.some((c) => c.source.startsWith("changes/"))).toBe(false);
  });

  it("orders sections numerically, not as strings", () => {
    const sections = listJourneys({ corpusRoot: root, bundleDir: bundle }).capabilities
      .filter((c) => c.source === "marketplace.md")
      .map((c) => c.section);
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

describe("classification", () => {
  let root: string;
  let bundle: string;
  beforeEach(() => {
    root = makeTempRoot("journeys-corpus-");
    bundle = makeTempRoot("journeys-bundle-");
    writeFixtureFile(bundle, "config.yaml", BUNDLE);
    writeFixtureFile(root, "marketplace.md", MARKETPLACE);
  });
  afterEach(() => {
    cleanupTempRoot(root);
    cleanupTempRoot(bundle);
  });

  it("starts every capability undecided", () => {
    const result = listJourneys({ corpusRoot: root, bundleDir: bundle });
    expect(result.capabilities.every((c) => c.journey === "undecided")).toBe(true);
  });

  it("preserves an authored classification on merge", () => {
    const authored = join(root, "..", "journeys.yaml");
    writeFixtureFile(
      root,
      "../journeys.yaml",
      yaml.dump({
        capabilities: [
          {
            source: "marketplace.md",
            section: "6.1.1",
            title: "Card Discovery",
            journey: "journey",
            reason: null,
          },
          {
            source: "marketplace.md",
            section: "6.1.10",
            title: "Wishlist",
            journey: "pending",
            reason: "ends when the wishlist page ships",
          },
        ],
      }),
    );

    const result = listJourneys({ corpusRoot: root, bundleDir: bundle, mergeFile: authored });
    const bySection = Object.fromEntries(result.capabilities.map((c) => [c.section, c]));

    expect(bySection["6.1.1"]!.journey).toBe("journey");
    expect(bySection["6.1.10"]!.journey).toBe("pending");
    expect(bySection["6.1.10"]!.reason).toBe("ends when the wishlist page ships");
  });

  it("brings a capability the file does not carry in as undecided", () => {
    const authored = join(root, "..", "partial.yaml");
    writeFixtureFile(
      root,
      "../partial.yaml",
      yaml.dump({
        capabilities: [
          { source: "marketplace.md", section: "6.1.1", title: "Card Discovery", journey: "none" },
        ],
      }),
    );

    const result = listJourneys({ corpusRoot: root, bundleDir: bundle, mergeFile: authored });
    const wishlist = result.capabilities.find((c) => c.section === "6.1.10");
    expect(wishlist!.journey).toBe("undecided");
  });

  it("reports a capability the corpus no longer holds rather than dropping it", () => {
    const authored = join(root, "..", "stale.yaml");
    writeFixtureFile(
      root,
      "../stale.yaml",
      yaml.dump({
        capabilities: [
          { source: "marketplace.md", section: "6.9.9", title: "Removed", journey: "journey" },
        ],
      }),
    );

    const result = listJourneys({ corpusRoot: root, bundleDir: bundle, mergeFile: authored });
    expect(result.removed).toEqual([
      { source: "marketplace.md", section: "6.9.9", title: "Removed", journey: "journey" },
    ]);
  });

  it("ignores an unknown classification rather than trusting it", () => {
    const authored = join(root, "..", "bogus.yaml");
    writeFixtureFile(
      root,
      "../bogus.yaml",
      yaml.dump({
        capabilities: [{ source: "marketplace.md", section: "6.1.1", journey: "definitely" }],
      }),
    );

    const result = listJourneys({ corpusRoot: root, bundleDir: bundle, mergeFile: authored });
    expect(result.capabilities.find((c) => c.section === "6.1.1")!.journey).toBe("undecided");
  });

  it("rejects a merge file that is not YAML", () => {
    const broken = join(root, "..", "broken.yaml");
    writeFixtureFile(root, "../broken.yaml", "capabilities: [\n  unclosed");
    expect(() => listJourneys({ corpusRoot: root, bundleDir: bundle, mergeFile: broken })).toThrow(
      /YAML/i,
    );
  });
});

describe("output", () => {
  let root: string;
  let bundle: string;
  beforeEach(() => {
    root = makeTempRoot("journeys-corpus-");
    bundle = makeTempRoot("journeys-bundle-");
    writeFixtureFile(bundle, "config.yaml", BUNDLE);
    writeFixtureFile(root, "marketplace.md", MARKETPLACE);
  });
  afterEach(() => {
    cleanupTempRoot(root);
    cleanupTempRoot(bundle);
  });

  it("emits YAML that parses back to the same data", () => {
    const result = listJourneys({ corpusRoot: root, bundleDir: bundle });
    expect(yaml.load(toYaml(result))).toEqual(JSON.parse(JSON.stringify(result)));
  });

  it("carries a header explaining that the classification is authored", () => {
    expect(toYaml(listJourneys({ corpusRoot: root, bundleDir: bundle }))).toMatch(
      /`journey` is authored, never extracted/,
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

  it("parses the argument forms", () => {
    expect(parseArgs(["node", "x", "root", "bundle", "--format", "yaml"])).toEqual({
      corpusRoot: "root",
      bundleDir: "bundle",
      format: "yaml",
    });
    expect(() => parseArgs(["node", "x", "root", "--format", "toml"])).toThrowError(/json or yaml/);
  });
});
