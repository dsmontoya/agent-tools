#!/usr/bin/env tsx
// check-journeys.ts
//
// Checks a `journeys.yaml` against the capability snapshot it points at, and
// re-emits it canonically.
//
// A journey is an ordered path a user walks to accomplish a goal, and it is the
// end-to-end set: authoring one IS the statement that the behavior deserves a
// browser. Nothing here decides that. What it checks is the two things a person
// cannot hold in their head — that every `covers` reference still resolves, and
// which capabilities no journey reaches.
//
// WHY STEPS ARE PROSE, NOT REFERENCES. An earlier shape had steps point at
// individual scenarios. It does not work: a PRD's rules bullets are assertions
// ("offers are sorted by asking price ascending"), and assertions cannot be
// sequenced. Some are mutually exclusive branches, some have conflicting
// preconditions, most have no position in a path at all. A path is made of the
// actor's verbs, which the rules bullets do not contain, so steps are written
// and `covers` carries the traceability at capability grain — coarse enough to
// survive rewording, useful enough to answer "which journeys reach this?".
//
// Usage:
//   npx tsx check-journeys.ts <journeys-file> <capabilities-file> [corpus-root]
//                             [--format json|yaml]
//
// Output (data):
//   { journeys, capabilities, dangling, uncovered, unknown_actors, duplicate_ids, ok }
//
//   dangling       — a `covers` ref no capability in the snapshot holds. Fails:
//                    the journey is claiming a section nobody can open.
//   uncovered      — a capability no journey covers. REPORTED, NOT FAILED. It is
//                    either legitimately cheaper to prove in another lane, or a
//                    path nobody noticed, and only a person can say which.
//   unknown_actors — an actor outside the corpus personas plus `anonymous`.
//                    Catches a typo without pretending to derive the set.
//
// `ok` is false only for dangling refs, duplicate ids, and malformed journeys.
// Coverage is a judgment and this script does not make it.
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
  /** Capability refs (`file.md#section`) this journey exercises. */
  covers: string[];
}

/** A journey the file states but that cannot be read as one. */
export type Malformed = { index: number; problem: string }[];

export interface CheckJourneysResult {
  journeys: number;
  capabilities: number;
  dangling: { id: string; ref: string }[];
  uncovered: { source: string; title: string }[];
  unknown_actors: { id: string; actor: string }[];
  duplicate_ids: string[];
  malformed: Malformed;
  ok: boolean;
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

/** Capability refs and titles from a `list-capabilities.ts --format yaml` file. */
export function readCapabilities(path: string): Map<string, string> {
  const parsed = loadYaml(path, "Capabilities file");
  const rows = (parsed as { capabilities?: unknown })?.capabilities;
  const out = new Map<string, string>();
  if (!Array.isArray(rows)) return out;
  for (const row of rows as Record<string, unknown>[]) {
    const source = typeof row.source === "string" ? row.source : undefined;
    if (!source) continue;
    out.set(source, typeof row.title === "string" ? row.title : "");
  }
  return out;
}

export function readJourneys(path: string): { journeys: Journey[]; malformed: Malformed } {
  const parsed = loadYaml(path, "Journeys file");
  const rows = (parsed as { journeys?: unknown })?.journeys;
  const journeys: Journey[] = [];
  const malformed: Malformed = [];
  if (!Array.isArray(rows)) return { journeys, malformed };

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
  return { journeys, malformed };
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
  capabilities: Map<string, string>,
  personas: Set<string>,
  malformed: Malformed = [],
): CheckJourneysResult {
  const dangling: CheckJourneysResult["dangling"] = [];
  const covered = new Set<string>();
  for (const journey of journeys) {
    for (const ref of journey.covers) {
      if (capabilities.has(ref)) covered.add(ref);
      else dangling.push({ id: journey.id, ref });
    }
  }

  const uncovered = [...capabilities.entries()]
    .filter(([ref]) => !covered.has(ref))
    .map(([source, title]) => ({ source, title }));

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
    dangling,
    uncovered,
    unknown_actors,
    duplicate_ids,
    malformed,
    // Uncovered capabilities and unknown actors are reported, never fatal: the
    // first is a judgment, and the second can only be wrong about a corpus that
    // publishes no personas file.
    ok: dangling.length === 0 && duplicate_ids.length === 0 && malformed.length === 0,
  };
}

/** The journeys file, re-emitted canonically: sorted by id, fields in order. */
export function toYaml(journeys: Journey[]): string {
  const header = [
    "# Critical journeys — the end-to-end set.",
    "#",
    "# A journey is an ordered path a user walks. Authoring one states that the",
    "# behavior deserves a browser; there is no verdict field anywhere, because",
    "# the journey IS the verdict.",
    "#",
    "# `covers` points at `source` values in capabilities.yaml. Steps are prose:",
    "# a path is made of the actor's verbs, which a PRD's rules bullets do not",
    "# contain. Check both with check-journeys.ts.",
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
    const { journeys, malformed } = readJourneys(resolve(args.journeysFile));
    if (args.format === "yaml") {
      process.stdout.write(toYaml(journeys));
      process.exit(0);
    }
    const capabilities = readCapabilities(resolve(args.capabilitiesFile));
    const personas = args.corpusRoot ? readPersonas(resolve(args.corpusRoot)) : new Set<string>();
    emit(checkJourneys(journeys, capabilities, personas, malformed));
  } catch (e) {
    const err = e as Error & { code?: string };
    failWith(err.code ?? "unknown", err.message);
  }
}

if (isMain(import.meta.url)) main(process.argv);
