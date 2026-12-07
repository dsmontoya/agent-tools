#!/usr/bin/env tsx
// list-capabilities.ts
//
// Extracts the numbered capability sections of a PRD corpus into a snapshot an
// end-to-end suite can be checked against: where each capability is written and
// what it is called.
//
// It decides nothing, and it no longer carries a place to record a decision.
// Whether a capability deserves browser coverage is stated by authoring a
// journey for it in `journeys.yaml` (see the `prd-journeys` skill) — recording
// the same judgment here as a verdict would say it twice, and a field whose only
// states are "agrees with the journey file" or "disagrees with it" is noise with
// a validation step attached.
//
// Which headings are capabilities comes from the bundle, not from a guess:
// `config.yaml` maps the `capability` role to a section header, and the numbered
// headings nested under it are the capabilities. Without a bundle — a legacy
// corpus, a missing config — it falls back to every numbered heading and says
// which mode it ran in, because the corpus least likely to have a bundle is the
// one most likely to have never been triaged.
//
// `<root>/changes/` is skipped — that's proposal scaffolding, not corpus, the
// same exclusion `list-corpus.ts` makes.
//
// TWO OUTPUTS, ON PURPOSE. `--format json` is the run output and carries
// everything a person wants while reviewing: the priority the PRD assigned, the
// rules bullets a scenario is usually drafted from, and the extraction mode.
// `--format yaml` is the committed artifact and carries only `source` and
// `title`. Priority invites conflating importance with coverage, which the PRD
// already answers separately; rules bullets in the file would be a lossy second
// copy of the corpus, free to drift from it; a line number churns a committed
// file on every edit above it; and the corpus root resolves to an absolute path,
// which is a property of the machine that ran the extraction rather than of the
// corpus, and differs for every contributor.
//
// Usage:
//   npx tsx list-capabilities.ts <corpus-root> [bundle-dir] [--format json|yaml] [--merge <file>]
//
// Output (data):
//   { root, mode,
//     capabilities: [ { source, title, priority, candidate_scenarios } ],
//     removed: [ { source, title } ] }
//
// `source` is a composite: `expenses.md#6.2.1`. One field, because it is one
// identity, and it is the string a journey's `covers` list points at. It is
// always emitted quoted — unquoted, `#` opens a YAML comment and the section
// number is silently lost.
//
// Errors:
//   missing_root   — corpus-root does not exist
//   bundle_invalid — the bundle directory holds no readable config
//   usage          — arguments missing or malformed
//   merge_invalid  — the file passed to --merge could not be read as YAML

import { resolve, join, relative, sep, posix } from "node:path";
import { readdirSync } from "node:fs";
import yaml from "js-yaml";
import { emit, failWith, isMain } from "./lib/cli.ts";
import { dirExists, fileExists, readTextFile } from "./lib/fs.ts";
import { loadBundleConfig } from "./lib/bundle.ts";
import { extractHeadings } from "./lib/markdown.ts";

/** A heading like `6.2.1 Expense Submission` — the number is the stable key. */
const NUMBERED_HEADING = /^(\d+(?:\.\d+)+)\.?\s+(.+)$/;
const PRIORITY_LINE = /^\*\*Priority:?\*\*:?\s*(.+?)\s*$/;
const RULES_LINE = /^\*\*Rules:?\*\*:?\s*$/;
const BULLET = /^[-*]\s+(.+?)\s*$/;
const BOLD_BLOCK = /^\*\*[^*]+\*\*:?/;

export interface Capability {
  /**
   * A stable, unique handle — `expense-submission`. What a journey's `covers`
   * names, and the reason it is not `source`: a section gets renumbered, and
   * every reference to it should not have to move.
   *
   * Generated from the title on first sight, then frozen — `--merge` carries
   * an existing id forward, matching on source first and title second, so a
   * reworded title and a renumbered section each keep it. It may be shortened
   * by hand and will be preserved as written. This is the one authored field
   * in the file, and why `--merge` stopped being optional.
   */
  id: string;
  /** `file.md#section`, e.g. `expenses.md#6.2.1`. */
  source: string;
  title: string;
  /**
   * As the PRD states it, lower-cased; null where the section states none.
   *
   * Run output only. Priority decides whether a thing gets built and when;
   * whether a user can work around it is a different question, and carrying
   * priority into the committed file invites answering one with the other.
   */
  priority: string | null;
  /**
   * The PRD's own sentences about observable behavior.
   *
   * Candidates, not scenarios: a rules bullet is often a constraint
   * ("quantity cannot exceed available stock") where a journey is a path.
   * Run output only, for the same reason — the corpus already holds them.
   */
  candidate_scenarios: string[];
}

/** A capability a merged file still carries that the corpus no longer holds. */
export interface RemovedCapability {
  /** Empty where the merged file predates ids. */
  id: string;
  source: string;
  title: string;
}

export interface ListCapabilitiesOptions {
  corpusRoot: string;
  /** The template bundle, which declares which section holds capabilities. */
  bundleDir?: string;
  /** A previous snapshot, so a vanished capability is reported not dropped. */
  mergeFile?: string;
}

/**
 * How capabilities were located.
 *
 * `bundle` means the `capability` role resolved and only sections under it were
 * read. `numbered` means every numbered heading was taken, which is the honest
 * fallback and also a noisier one — a reader should know which it got.
 */
export type ExtractionMode = "bundle" | "numbered";

export interface ListCapabilitiesResult {
  root: string;
  mode: ExtractionMode;
  capabilities: Capability[];
  removed: RemovedCapability[];
}

/** `expenses.md#6.2.1` — the location, and half of a capability's identity. */
export const sourceRef = (file: string, section: string): string => `${file}#${section}`;

/** Splits a composite ref back into its parts, for sorting and reporting. */
export function splitRef(ref: string): { file: string; section: string } {
  const hash = ref.lastIndexOf("#");
  if (hash === -1) return { file: ref, section: "" };
  return { file: ref.slice(0, hash), section: ref.slice(hash + 1) };
}

/**
 * A title, as an id: `Expense Submission` -> `expense-submission`.
 *
 * Diacritics fold rather than vanish, so `Préférences` is `preferences` and
 * not `pr-f-rences`. Stop words are kept: dropping "and" or "via" would make
 * the id unpredictable from the title it is generated from, and the generated
 * form is only ever a first guess anyway.
 */
export function slugify(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "capability";
}

/**
 * Gives every capability an id, in place.
 *
 * Three passes, and the order is the whole design. An id already in the prior
 * snapshot is claimed first by source, then by title — so a reword keeps the id
 * through the source match and a renumbering keeps it through the title match.
 * Only what neither pass claimed is generated, which is what makes a
 * hand-shortened id survive every later run.
 *
 * Collisions get `-2`, `-3`, assigned in the caller's sort order so the result
 * is deterministic. An authored id always wins the bare spelling: it is in a
 * file somebody may already have referenced.
 */
export function assignIds(capabilities: Capability[], prior: Map<string, PriorEntry>): void {
  const byTitle = new Map<string, PriorEntry[]>();
  for (const entry of prior.values()) {
    if (!entry.id) continue;
    const key = entry.title.trim().toLowerCase();
    if (!key) continue;
    byTitle.set(key, [...(byTitle.get(key) ?? []), entry]);
  }

  const taken = new Set<string>();
  const claimed = new Set<PriorEntry>();
  const unresolved: Capability[] = [];

  for (const capability of capabilities) {
    const bySource = prior.get(capability.source);
    if (bySource?.id && !claimed.has(bySource) && !taken.has(bySource.id)) {
      capability.id = bySource.id;
      claimed.add(bySource);
      taken.add(bySource.id);
    } else {
      unresolved.push(capability);
    }
  }

  const stillUnresolved: Capability[] = [];
  for (const capability of unresolved) {
    const candidates = byTitle.get(capability.title.trim().toLowerCase()) ?? [];
    const match = candidates.find((e) => !claimed.has(e) && !taken.has(e.id!));
    if (match) {
      capability.id = match.id!;
      claimed.add(match);
      taken.add(match.id!);
    } else {
      stillUnresolved.push(capability);
    }
  }

  for (const capability of stillUnresolved) {
    const base = slugify(capability.title);
    let id = base;
    for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
    capability.id = id;
    taken.add(id);
  }
}

export function listCapabilities(opts: ListCapabilitiesOptions): ListCapabilitiesResult {
  if (!dirExists(opts.corpusRoot)) {
    throw Object.assign(new Error(`Corpus root does not exist: ${opts.corpusRoot}`), {
      code: "missing_root",
    });
  }

  const capabilityHeader = opts.bundleDir ? capabilityRole(opts.bundleDir) : undefined;
  const mode: ExtractionMode = capabilityHeader ? "bundle" : "numbered";

  const prior = opts.mergeFile ? readPrior(opts.mergeFile) : new Map();
  const capabilities: Capability[] = [];

  for (const relPath of walkMarkdown(opts.corpusRoot)) {
    const content = readTextFile(join(opts.corpusRoot, relPath));
    capabilities.push(...sectionsIn(content, relPath, capabilityHeader));
  }

  capabilities.sort((a, b) => {
    const left = splitRef(a.source);
    const right = splitRef(b.source);
    return left.file.localeCompare(right.file) || compareSections(left.section, right.section);
  });

  assignIds(capabilities, prior);

  // Reported rather than dropped: a section that was renumbered and one that was
  // deleted look identical from here, and only a person can tell them apart.
  // --merge has two jobs now — this one, and carrying each authored id forward.
  const present = new Set(capabilities.map((c) => c.source));
  const presentIds = new Set(capabilities.map((c) => c.id));
  const removed: RemovedCapability[] = [];
  for (const [ref, entry] of prior) {
    // An id that survived a renumbering is not a removal, however much its
    // source moved: assignIds already matched it to a section that is present.
    if (present.has(ref)) continue;
    if (entry.id && presentIds.has(entry.id)) continue;
    removed.push({ id: entry.id ?? "", source: ref, title: entry.title });
  }

  return { root: opts.corpusRoot, mode, capabilities, removed };
}

/**
 * The section header the bundle maps the `capability` role to.
 *
 * Undefined where the bundle declares no role — the caller then falls back to
 * every numbered heading rather than returning nothing.
 */
export function capabilityRole(bundleDir: string): string | undefined {
  const load = loadBundleConfig(bundleDir);
  if (!load.config) {
    throw Object.assign(new Error(load.parse_error ?? "Bundle config could not be loaded."), {
      code: "bundle_invalid",
    });
  }
  for (const decl of Object.values(load.config.artifacts ?? {})) {
    const role = (decl as { roles?: { capability?: string } }).roles?.capability;
    if (role) return role;
  }
  return undefined;
}

/**
 * Heading text against a role declaration, tolerant of the numbering.
 *
 * A bundle may declare the role with or without its leading number, and a
 * corpus may have renumbered since. Comparing the title half as well as the
 * whole keeps both working.
 */
export function sameHeading(headingText: string, role: string): boolean {
  const strip = (s: string) => s.replace(/^\d+(?:\.\d+)*\.?\s*/, "").trim().toLowerCase();
  const a = headingText.trim().toLowerCase();
  const b = role.trim().toLowerCase();
  return a === b || strip(a) === strip(b);
}

/** Numeric, so 6.2.10 sorts after 6.2.9 rather than before it. */
export function compareSections(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function sectionsIn(
  content: string,
  file: string,
  capabilityHeader?: string,
): Capability[] {
  const lines = content.split(/\r?\n/);
  const headings = extractHeadings(content);
  const out: Capability[] = [];

  // The window the capability role opens: from its heading to the next heading
  // at or above its level. Everything numbered inside it is a capability;
  // everything outside is context, however numbered it is.
  let from = 0;
  let to = headings.length;
  if (capabilityHeader) {
    const rootIndex = headings.findIndex((h) => sameHeading(h.text, capabilityHeader));
    if (rootIndex === -1) return out;
    from = rootIndex + 1;
    to = headings.length;
    for (let j = from; j < headings.length; j++) {
      if (headings[j]!.level <= headings[rootIndex]!.level) {
        to = j;
        break;
      }
    }
  }

  for (let i = from; i < to; i++) {
    const heading = headings[i]!;
    const m = NUMBERED_HEADING.exec(heading.text);
    if (!m) continue;

    // Two boundaries, and conflating them was a real bug: a capability area
    // read its children's `**Priority:**` as its own and so never looked like a
    // grouping row.
    //
    //   ownEnd  — the next heading of ANY level. A section's own prose, which is
    //             what the markers must be read from.
    //   spanEnd — the next heading at or above this level. The section plus
    //             everything nested under it, which is where children live.
    const ownEnd = i + 1 < headings.length ? headings[i + 1]!.line - 1 : lines.length;
    let spanEnd = lines.length;
    for (let j = i + 1; j < headings.length; j++) {
      if (headings[j]!.level <= heading.level) {
        spanEnd = headings[j]!.line - 1;
        break;
      }
    }
    const body = lines.slice(heading.line, ownEnd);
    const priority = priorityIn(body);
    const candidates = rulesIn(body);

    // A pure grouping row — "6.1 Employee Capabilities" with capabilities nested
    // under it — is not itself a capability. It is dropped only when it states
    // nothing of its own, because a corpus that numbers sub-points under a real
    // capability would otherwise lose the capability.
    const hasNumberedChildren = headings
      .slice(i + 1)
      .some((h) => h.line <= spanEnd && h.level > heading.level && NUMBERED_HEADING.test(h.text));
    if (hasNumberedChildren && priority === null && candidates.length === 0) continue;

    out.push({
      id: "",
      source: sourceRef(file, m[1]!),
      title: m[2]!.trim(),
      priority,
      candidate_scenarios: candidates,
    });
  }
  return out;
}

export function priorityIn(body: string[]): string | null {
  for (const line of body) {
    const m = PRIORITY_LINE.exec(line.trim());
    if (m) return m[1]!.toLowerCase();
  }
  return null;
}

export function rulesIn(body: string[]): string[] {
  const rules: string[] = [];
  let inRules = false;
  for (const raw of body) {
    const line = raw.trim();
    if (RULES_LINE.test(line)) {
      inRules = true;
      continue;
    }
    if (!inRules) continue;
    if (line === "") continue;
    // Any other bold block ends the list — `**Priority:**` commonly follows it.
    if (BOLD_BLOCK.test(line)) break;
    const bullet = BULLET.exec(line);
    if (!bullet) break;
    rules.push(bullet[1]!);
  }
  return rules;
}

interface PriorEntry {
  /** Absent in a snapshot written before ids existed. */
  id?: string;
  source: string;
  title: string;
}

/**
 * The previous snapshot, for removal detection only.
 *
 * Accepts the legacy `source` + `section` pair as well as the composite, so a
 * file written before the two were joined still reports its removals instead of
 * reporting every capability as new.
 */
export function readPrior(path: string): Map<string, PriorEntry> {
  const prior = new Map<string, PriorEntry>();
  if (!fileExists(path)) return prior;

  let parsed: unknown;
  try {
    parsed = yaml.load(readTextFile(path));
  } catch (e) {
    throw Object.assign(new Error(`Could not read ${path} as YAML: ${(e as Error).message}`), {
      code: "merge_invalid",
    });
  }

  const capabilities = (parsed as { capabilities?: unknown })?.capabilities;
  if (!Array.isArray(capabilities)) return prior;

  for (const entry of capabilities as Record<string, unknown>[]) {
    const source = typeof entry.source === "string" ? entry.source : undefined;
    if (!source) continue;
    const section = typeof entry.section === "string" ? entry.section : undefined;
    const ref = source.includes("#") || !section ? source : sourceRef(source, section);
    prior.set(ref, {
      id: typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : undefined,
      source: ref,
      title: typeof entry.title === "string" ? entry.title : "",
    });
  }
  return prior;
}

/**
 * The committed artifact: `id`, `source` and `title`, and nothing else.
 *
 * Deliberately narrower than the JSON. See the header comment for why priority,
 * rules bullets, line numbers and the extraction mode stay on stdout.
 */
export function toYaml(result: ListCapabilitiesResult): string {
  const header = [
    "# Capabilities, extracted from the PRD corpus by list-capabilities.ts.",
    "#",
    "# A snapshot, not a decision. Whether a capability needs end-to-end",
    "# coverage is stated by authoring a journey that `covers` it in",
    "# journeys.yaml — see the prd-journeys skill.",
    "#",
    "# `id` is what a journey's `covers` names. It is generated from the title",
    "# once and then frozen, so a reworded title or a renumbered section keeps it.",
    "# Shorten one by hand if you like — it is preserved as written. Changing one",
    "# breaks every journey that names it, which check-journeys.ts reports.",
    "#",
    "# `source` is `file.md#section` and must stay quoted: unquoted, `#` opens a",
    "# YAML comment and the section number is lost.",
    "#",
    "# ALWAYS re-run with --merge <this file>. It carries the ids forward and",
    "# reports a capability the corpus no longer holds under `removed` rather",
    "# than dropping it. Without it, every id is regenerated from scratch.",
    "",
  ].join("\n");
  const body = {
    capabilities: result.capabilities.map((c) => ({
      id: c.id,
      source: c.source,
      title: c.title,
    })),
    removed: result.removed,
  };
  return (
    header +
    yaml.dump(body, { lineWidth: 100, noRefs: true, forceQuotes: true, quotingType: '"' })
  );
}

export interface ParsedArgs {
  corpusRoot?: string;
  bundleDir?: string;
  format: "json" | "yaml";
  mergeFile?: string;
}

export function parseArgs(argv: string[]): ParsedArgs {
  const args: ParsedArgs = { format: "json" };
  const rest = argv.slice(2);
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    if (arg === "--format") {
      const value = rest[++i];
      if (value !== "json" && value !== "yaml") {
        throw Object.assign(new Error("--format takes json or yaml"), { code: "usage" });
      }
      args.format = value;
    } else if (arg === "--merge") {
      const value = rest[++i];
      if (!value) throw Object.assign(new Error("--merge takes a file path"), { code: "usage" });
      args.mergeFile = value;
    } else if (!args.corpusRoot) {
      args.corpusRoot = arg;
    } else if (!args.bundleDir) {
      args.bundleDir = arg;
    } else {
      throw Object.assign(new Error(`Unexpected argument: ${arg}`), { code: "usage" });
    }
  }
  return args;
}

function walkMarkdown(root: string, prefix = ""): string[] {
  const out: string[] = [];
  const dirPath = join(root, prefix);
  if (!dirExists(dirPath)) return out;
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === "changes") continue; // proposal scaffolding lives here
    const rel = posix.join(prefix.split(sep).join("/"), entry.name);
    const abs = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkMarkdown(root, relative(root, abs)));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      out.push(rel);
    }
  }
  return out.sort();
}

function main(argv: string[]): void {
  let args: ParsedArgs;
  try {
    args = parseArgs(argv);
  } catch (e) {
    const err = e as Error & { code?: string };
    failWith(err.code ?? "usage", err.message);
  }
  if (!args.corpusRoot) {
    failWith(
      "usage",
      "Usage: list-capabilities.ts <corpus-root> [bundle-dir] [--format json|yaml] [--merge <file>]",
    );
  }
  try {
    const result = listCapabilities({
      corpusRoot: resolve(args.corpusRoot),
      bundleDir: args.bundleDir ? resolve(args.bundleDir) : undefined,
      mergeFile: args.mergeFile ? resolve(args.mergeFile) : undefined,
    });
    if (args.format === "yaml") {
      process.stdout.write(toYaml(result));
      process.exit(0);
    }
    emit(result);
  } catch (e) {
    const err = e as Error & { code?: string };
    failWith(err.code ?? "unknown", err.message);
  }
}

if (isMain(import.meta.url)) main(process.argv);
