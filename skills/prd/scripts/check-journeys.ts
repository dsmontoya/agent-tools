#!/usr/bin/env tsx
// check-journeys.ts
//
// Checks a `journeys.yaml` against the capability snapshot it points at, and
// re-emits it canonically.
//
// A journey is an ordered path a user walks to accomplish a goal, and it is the
// end-to-end set: authoring one IS the statement that the behavior deserves a
// browser. Nothing here decides that. What it checks is the three things a
// person cannot hold in their head — that every `covers` reference still
// resolves, that every capability has been decided about, and that each
// recorded decision still agrees with the journeys actually written.
//
// WHY DECISIONS ARE RECORDED AND NOT DERIVED. Earlier versions stored no
// verdict anywhere and reported `uncovered` instead, on the reasoning that a
// journey IS the verdict and a second field could only restate it or contradict
// it. The inclusion half of that still holds. The exclusion half did not: a
// capability deliberately left to a cheaper lane and one nobody has looked at
// are the same row in an `uncovered` list, so the reasoning that settled it
// lived in a commit message or a reviewer's memory and was re-derived every
// run. A `decisions` entry carries the rationale, which no journey can, and
// the redundant half is checked rather than trusted — a decision that
// disagrees with the journeys is an error, not noise.
//
// WHY STEPS ARE PROSE, NOT REFERENCES. An earlier shape had steps point at
// individual scenarios. It does not work: a PRD's rules bullets are assertions
// ("a submitted expense cannot exceed the approval limit"), and assertions
// cannot be sequenced. Some are mutually exclusive branches, some have
// conflicting preconditions, most have no position in a path at all. A path is made of the
// actor's verbs, which the rules bullets do not contain, so steps are written
// and `covers` carries the traceability at capability grain — coarse enough to
// survive rewording, useful enough to answer "which journeys reach this?".
//
// Usage:
//   npx tsx check-journeys.ts <journeys-file> <capabilities-file> [corpus-root]
//                             [--format json|yaml]
//
// Output (data):
//   { journeys, capabilities, decisions, dangling, undecided, contradictions,
//     unknown_capabilities, duplicate_decisions, unknown_actors, duplicate_ids,
//     malformed, ok }
//
//   dangling       — a `covers` ref naming no capability id. Fails: the journey
//                    is claiming something nobody can open. A ref holding a `#`
//                    is reported with a hint, since it is almost certainly a
//                    pre-id source ref that needs migrating.
//   undecided      — a capability with no `decisions` entry. REPORTED, NOT
//                    FAILED, because writing one is a judgment and this script
//                    makes none. It is the question the run exists to ask.
//   contradictions — a decision that disagrees with the journeys: `journey:
//                    true` that no journey covers, or `journey: false` on one
//                    some journey does. Fails — one of the two is stale.
//   unknown_capabilities / duplicate_decisions — a decision naming no capability
//                    id, and a capability decided twice. Both fail.
//   unknown_actors — an actor outside the corpus personas plus `anonymous`.
//                    Catches a typo without pretending to derive the set.
//
// `ok` is false for dangling refs, contradictions, unknown or duplicated
// decisions, duplicate journey ids, and malformed rows. Whether a capability
// deserves a journey is still a judgment this script does not make — it only
// insists that the judgment, once made, is written down and stays consistent.
//
// Errors:
//   missing_file  — the journeys or capabilities file does not exist
//   invalid_yaml  — either file could not be read as YAML
//   usage         — arguments missing or malformed

import { resolve, join } from "node:path";
import yaml from "js-yaml";
import { emit, failWith, isMain } from "./lib/cli.ts";
import { fileExists, readTextFile } from "./lib/fs.ts";
import { extractHeadings } from "./lib/markdown.ts";

export interface Journey {
  id: string;
  actors: string[];
  /** The test's title. The join between this file and the suite. */
  goal: string;
  /** Ordered actions. Prose — see the header comment. */
  steps: string[];
  /** Capability ids (`expense-submission`) this journey exercises. */
  covers: string[];
}

/**
 * Why a capability does or does not carry a journey.
 *
 * One per capability. `journey` is checked against the journeys rather than
 * believed, so the pair cannot drift apart silently; `rationale` is the half
 * nothing else in the corpus can hold, and is required for both answers —
 * "it has a journey" is not a reason, and neither is "it does not".
 */
export interface Decision {
  /** A capability id, as capabilities.yaml spells it. */
  capability: string;
  journey: boolean;
  rationale: string;
}

/** A journey or decision the file states but that cannot be read as one. */
export type Malformed = { index: number; problem: string }[];

export interface CheckJourneysResult {
  journeys: number;
  capabilities: number;
  decisions: number;
  dangling: { id: string; ref: string; hint?: string }[];
  undecided: { capability: string; source: string; title: string }[];
  contradictions: { capability: string; decided: boolean; covered: boolean }[];
  unknown_capabilities: string[];
  duplicate_decisions: string[];
  unknown_actors: { id: string; actor: string }[];
  duplicate_ids: string[];
  malformed: Malformed;
  ok: boolean;
}

/** What capabilities.yaml holds about one capability, keyed by its id. */
export interface CapabilityRow {
  source: string;
  title: string;
}

/** `anonymous` is an auth state, not a persona, and no corpus lists it. */
export const IMPLICIT_ACTORS = ["anonymous"];

function loadYaml(path: string, label: string): unknown {
  if (!fileExists(path)) {
    throw Object.assign(new Error(`${label} does not exist: ${path}`), { code: "missing_file" });
  }
  try {
    return yaml.load(readTextFile(path));
  } catch (e) {
    throw Object.assign(new Error(`Could not read ${path} as YAML: ${(e as Error).message}`), {
      code: "invalid_yaml",
    });
  }
}

/**
 * Capabilities from a `list-capabilities.ts --format yaml` file, keyed by id.
 *
 * A snapshot whose rows carry no id predates them and cannot answer a `covers`
 * ref, so it is refused with the command that fixes it rather than silently
 * read as empty — which would report every journey as dangling and every
 * capability as absent.
 */
export function readCapabilities(path: string): Map<string, CapabilityRow> {
  const parsed = loadYaml(path, "Capabilities file");
  const rows = (parsed as { capabilities?: unknown })?.capabilities;
  const out = new Map<string, CapabilityRow>();
  if (!Array.isArray(rows)) return out;
  let withoutId = 0;
  for (const row of rows as Record<string, unknown>[]) {
    const source = typeof row.source === "string" ? row.source : undefined;
    if (!source) continue;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id) {
      withoutId += 1;
      continue;
    }
    out.set(id, { source, title: typeof row.title === "string" ? row.title : "" });
  }
  if (withoutId > 0) {
    throw Object.assign(
      new Error(
        `${path} has ${withoutId} capability row(s) with no \`id\`. The id is what a journey's ` +
          `\`covers\` names — regenerate the snapshot with list-capabilities.ts --format yaml ` +
          `--merge <this file>.`,
      ),
      { code: "capabilities_without_ids" },
    );
  }
  return out;
}

export function readJourneys(path: string): {
  journeys: Journey[];
  decisions: Decision[];
  malformed: Malformed;
} {
  const parsed = loadYaml(path, "Journeys file");
  const rows = (parsed as { journeys?: unknown })?.journeys;
  const journeys: Journey[] = [];
  const malformed: Malformed = [];
  const decisions = readDecisions(parsed, malformed);
  if (!Array.isArray(rows)) return { journeys, decisions, malformed };

  rows.forEach((raw, index) => {
    const row = (raw ?? {}) as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    const goal = typeof row.goal === "string" ? row.goal : "";
    const strings = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    const journey: Journey = {
      id,
      actors: strings(row.actors),
      goal,
      steps: strings(row.steps),
      covers: strings(row.covers),
    };
    if (!id) malformed.push({ index, problem: "no id" });
    else if (!goal)
      malformed.push({ index, problem: `${id}: no goal — the goal is the test title` });
    else if (journey.steps.length === 0) malformed.push({ index, problem: `${id}: no steps` });
    else if (journey.covers.length === 0)
      malformed.push({ index, problem: `${id}: covers nothing` });
    else if (journey.actors.length === 0) malformed.push({ index, problem: `${id}: no actors` });
    journeys.push(journey);
  });
  return { journeys, decisions, malformed };
}

/**
 * The `decisions` block, with its own malformed rows folded into the caller's.
 *
 * A missing `rationale` is malformed rather than merely empty: the rationale is
 * the only thing this block holds that the journeys cannot, so a decision
 * without one records nothing. A non-boolean `journey` is malformed too, since
 * guessing between "absent" and "false" would silently decide the question.
 */
export function readDecisions(parsed: unknown, malformed: Malformed): Decision[] {
  const rows = (parsed as { decisions?: unknown })?.decisions;
  const decisions: Decision[] = [];
  if (!Array.isArray(rows)) return decisions;

  rows.forEach((raw, index) => {
    const row = (raw ?? {}) as Record<string, unknown>;
    const capability = typeof row.capability === "string" ? row.capability.trim() : "";
    const rationale = typeof row.rationale === "string" ? row.rationale.trim() : "";
    const journey = row.journey;
    if (!capability) {
      malformed.push({ index, problem: `decision ${index}: no capability` });
      return;
    }
    if (typeof journey !== "boolean") {
      malformed.push({
        index,
        problem: `${capability}: journey must be true or false`,
      });
      return;
    }
    if (!rationale) {
      malformed.push({
        index,
        problem: `${capability}: no rationale — the rationale is the whole point of the record`,
      });
      return;
    }
    decisions.push({ capability, journey, rationale });
  });
  return decisions;
}

/**
 * Persona names from the corpus, as top-level headings of `personas.md`.
 *
 * Returns an empty set where there is no such file, and the caller then skips
 * the actor check rather than failing every journey against nothing.
 */
export function readPersonas(corpusRoot: string): Set<string> {
  const path = join(corpusRoot, "personas.md");
  const out = new Set<string>();
  if (!fileExists(path)) return out;
  for (const heading of extractHeadings(readTextFile(path))) {
    if (heading.level === 2) out.add(heading.text.trim().toLowerCase());
  }
  return out;
}

export function checkJourneys(
  journeys: Journey[],
  capabilities: Map<string, CapabilityRow>,
  personas: Set<string>,
  malformed: Malformed = [],
  decisions: Decision[] = [],
): CheckJourneysResult {
  const dangling: CheckJourneysResult["dangling"] = [];
  const covered = new Set<string>();
  for (const journey of journeys) {
    for (const ref of journey.covers) {
      if (capabilities.has(ref)) covered.add(ref);
      else
        dangling.push({
          id: journey.id,
          ref,
          // The one wrong answer worth naming, because it was right until ids
          // existed and the fix is mechanical.
          ...(ref.includes("#")
            ? { hint: "looks like a source ref; covers now names a capability id" }
            : {}),
        });
    }
  }

  const decided = new Map<string, Decision>();
  const duplicate_decisions: string[] = [];
  const unknown_capabilities: string[] = [];
  for (const decision of decisions) {
    if (!capabilities.has(decision.capability)) {
      unknown_capabilities.push(decision.capability);
      continue;
    }
    if (decided.has(decision.capability)) {
      duplicate_decisions.push(decision.capability);
      continue;
    }
    decided.set(decision.capability, decision);
  }

  const undecided = [...capabilities.entries()]
    .filter(([id]) => !decided.has(id))
    .map(([id, row]) => ({ capability: id, source: row.source, title: row.title }));

  // The redundant half of the record, checked rather than trusted. Either the
  // decision is stale or the journeys are, and nothing here can tell which.
  const contradictions: CheckJourneysResult["contradictions"] = [];
  for (const [id, decision] of decided) {
    const isCovered = covered.has(id);
    if (decision.journey !== isCovered) {
      contradictions.push({ capability: id, decided: decision.journey, covered: isCovered });
    }
  }

  const allowed = new Set([...personas, ...IMPLICIT_ACTORS]);
  const unknown_actors: CheckJourneysResult["unknown_actors"] = [];
  if (personas.size > 0) {
    for (const journey of journeys) {
      for (const actor of journey.actors) {
        if (!allowed.has(actor.trim().toLowerCase())) {
          unknown_actors.push({ id: journey.id, actor });
        }
      }
    }
  }

  const seen = new Set<string>();
  const duplicate_ids: string[] = [];
  for (const journey of journeys) {
    if (journey.id && seen.has(journey.id)) duplicate_ids.push(journey.id);
    seen.add(journey.id);
  }

  return {
    journeys: journeys.length,
    capabilities: capabilities.size,
    decisions: decided.size,
    dangling,
    undecided,
    contradictions,
    unknown_capabilities,
    duplicate_decisions,
    unknown_actors,
    duplicate_ids,
    malformed,
    // Undecided capabilities and unknown actors are reported, never fatal: the
    // first is a judgment nobody has made yet, and the second can only be wrong
    // about a corpus that publishes no personas file. Everything else is a file
    // disagreeing with itself.
    ok:
      dangling.length === 0 &&
      contradictions.length === 0 &&
      unknown_capabilities.length === 0 &&
      duplicate_decisions.length === 0 &&
      duplicate_ids.length === 0 &&
      malformed.length === 0,
  };
}

/**
 * The journeys file, re-emitted canonically: each list sorted, fields in order.
 *
 * Journeys sort by id and decisions by capability, so a diff shows what changed
 * rather than where it moved.
 */
export function toYaml(journeys: Journey[], decisions: Decision[] = []): string {
  const header = [
    "# Critical journeys — the end-to-end set, and the reasoning behind it.",
    "#",
    "# A journey is an ordered path a user walks, and authoring one states that",
    "# the behavior deserves a browser. For a capability that carries one, the",
    "# journey is still the verdict; `decisions` holds the reason it was reached,",
    "# and is the only place a deliberate NO can be written down at all.",
    "#",
    "# Every capability takes exactly one decision, and `journey` is checked",
    "# against the journeys rather than believed — a decision that disagrees with",
    "# them fails the run, because one of the two is stale.",
    "#",
    "# `covers` and `decisions[].capability` both name an `id` from",
    "# capabilities.yaml, never a `file.md#section` source. Steps are prose: a",
    "# path is made of the actor's verbs, which a PRD's rules bullets do not",
    "# contain. Check all of it with check-journeys.ts.",
    "",
  ].join("\n");
  const body = {
    journeys: [...journeys]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((j) => ({
        id: j.id,
        actors: j.actors,
        goal: j.goal,
        steps: j.steps,
        covers: j.covers,
      })),
    decisions: [...decisions]
      .sort((a, b) => a.capability.localeCompare(b.capability))
      .map((d) => ({
        capability: d.capability,
        journey: d.journey,
        rationale: d.rationale,
      })),
  };
  return (
    header +
    yaml.dump(body, { lineWidth: 100, noRefs: true, forceQuotes: true, quotingType: '"' })
  );
}

export interface ParsedArgs {
  journeysFile?: string;
  capabilitiesFile?: string;
  corpusRoot?: string;
  format: "json" | "yaml";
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
    } else if (!args.journeysFile) {
      args.journeysFile = arg;
    } else if (!args.capabilitiesFile) {
      args.capabilitiesFile = arg;
    } else if (!args.corpusRoot) {
      args.corpusRoot = arg;
    } else {
      throw Object.assign(new Error(`Unexpected argument: ${arg}`), { code: "usage" });
    }
  }
  return args;
}

function main(argv: string[]): void {
  let args: ParsedArgs;
  try {
    args = parseArgs(argv);
  } catch (e) {
    const err = e as Error & { code?: string };
    failWith(err.code ?? "usage", err.message);
  }
  if (!args.journeysFile || !args.capabilitiesFile) {
    failWith(
      "usage",
      "Usage: check-journeys.ts <journeys-file> <capabilities-file> [corpus-root] [--format json|yaml]",
    );
  }
  try {
    const { journeys, decisions, malformed } = readJourneys(resolve(args.journeysFile));
    if (args.format === "yaml") {
      process.stdout.write(toYaml(journeys, decisions));
      process.exit(0);
    }
    const capabilities = readCapabilities(resolve(args.capabilitiesFile));
    const personas = args.corpusRoot ? readPersonas(resolve(args.corpusRoot)) : new Set<string>();
    emit(checkJourneys(journeys, capabilities, personas, malformed, decisions));
  } catch (e) {
    const err = e as Error & { code?: string };
    failWith(err.code ?? "unknown", err.message);
  }
}

if (isMain(import.meta.url)) main(process.argv);
