/**
 * OpenSpec Proposal Parser
 *
 * Reads an OpenSpec change proposal directory and produces a structured
 * representation suitable for presentation.
 *
 * Expected directory layout (under openspec/changes/<name>/):
 *   .openspec.yaml   - metadata (schema, created date)
 *   proposal.md      - Why, What Changes, Capabilities, Impact
 *   design.md        - Context, Goals, Decisions, Risks
 *   tasks.md         - Implementation checklist
 *   specs/            - per-capability delta specs
 *     <cap-name>/
 *       spec.md      - requirements with delta ops (ADDED/MODIFIED/REMOVED/RENAMED)
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { parse as parseYaml } from "yaml";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface OpenSpecMeta {
  schema: string;
  created: string;
}

export interface Capability {
  name: string;
  description: string;
  kind: "new" | "modified";
}

export interface Proposal {
  why: string;
  whatChanges: string;
  capabilities: Capability[];
  impact: string;
  raw: string;
}

export interface Design {
  context: string;
  goals: string;
  nonGoals: string;
  decisions: string;
  risks: string;
  raw: string;
}

export interface TaskGroup {
  name: string;
  tasks: { description: string; done: boolean }[];
}

export interface Tasks {
  groups: TaskGroup[];
  raw: string;
}

export interface DeltaRequirement {
  name: string;
  operation: "ADDED" | "MODIFIED" | "REMOVED" | "RENAMED" | "UNCHANGED";
  text: string;
  scenarios: string[];
}

export interface SpecFile {
  capabilityName: string;
  requirements: DeltaRequirement[];
  raw: string;
}

export interface OriginalSpec {
  capabilityName: string;
  raw: string;
}

export interface ParsedProposal {
  name: string;
  meta: OpenSpecMeta | null;
  proposal: Proposal;
  design: Design | null;
  tasks: Tasks | null;
  specs: SpecFile[];
  originalSpecs: OriginalSpec[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function readFileOr(filePath: string, fallback: string): string {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return fallback;
  }
}

function extractSection(md: string, heading: string): string {
  // Match ## heading or # heading (any level)
  const regex = new RegExp(
    `^#{1,3}\\s+${escapeRegex(heading)}\\s*$`,
    "im"
  );
  const match = regex.exec(md);
  if (!match) return "";

  const start = match.index + match[0].length;
  // Find next heading at same or higher level
  const level = match[0].indexOf(" ");
  const nextHeading = md
    .slice(start)
    .search(new RegExp(`^#{1,${level}}\\s+`, "m"));
  const end = nextHeading === -1 ? md.length : start + nextHeading;
  return md.slice(start, end).trim();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------

function parseMeta(dir: string): OpenSpecMeta | null {
  const raw = readFileOr(path.join(dir, ".openspec.yaml"), "");
  if (!raw) return null;
  try {
    return parseYaml(raw) as OpenSpecMeta;
  } catch {
    return null;
  }
}

function parseProposal(dir: string): Proposal {
  const raw = readFileOr(path.join(dir, "proposal.md"), "");
  const why = extractSection(raw, "Why");
  const whatChanges = extractSection(raw, "What Changes");
  const impact = extractSection(raw, "Impact");

  const capabilities: Capability[] = [];

  // New capabilities
  const newCaps = extractSection(raw, "New Capabilities");
  for (const m of newCaps.matchAll(/^-\s+`([^`]+)`:\s*(.+)$/gm)) {
    capabilities.push({ name: m[1], description: m[2].trim(), kind: "new" });
  }

  // Modified capabilities
  const modCaps = extractSection(raw, "Modified Capabilities");
  for (const m of modCaps.matchAll(/^-\s+`([^`]+)`:\s*(.+)$/gm)) {
    capabilities.push({
      name: m[1],
      description: m[2].trim(),
      kind: "modified",
    });
  }

  return { why, whatChanges, capabilities, impact, raw };
}

function parseDesign(dir: string): Design | null {
  const raw = readFileOr(path.join(dir, "design.md"), "");
  if (!raw.trim()) return null;

  return {
    context: extractSection(raw, "Context"),
    goals: extractSection(raw, "Goals") || extractSection(raw, "Goals / Non-Goals"),
    nonGoals: extractSection(raw, "Non-Goals") || extractSection(raw, "Non.Goals"),
    decisions: extractSection(raw, "Decisions"),
    risks: extractSection(raw, "Risks") || extractSection(raw, "Risks / Trade-offs"),
    raw,
  };
}

function parseTasks(dir: string): Tasks | null {
  const raw = readFileOr(path.join(dir, "tasks.md"), "");
  if (!raw.trim()) return null;

  const groups: TaskGroup[] = [];
  let currentGroup: TaskGroup | null = null;

  for (const line of raw.split("\n")) {
    const groupMatch = line.match(/^##\s+\d+\.\s+(.+)/);
    if (groupMatch) {
      currentGroup = { name: groupMatch[1].trim(), tasks: [] };
      groups.push(currentGroup);
      continue;
    }
    // Also handle ## without numbering
    const groupMatch2 = line.match(/^##\s+(.+)/);
    if (groupMatch2 && !currentGroup) {
      currentGroup = { name: groupMatch2[1].trim(), tasks: [] };
      groups.push(currentGroup);
      continue;
    }

    const taskMatch = line.match(/^-\s+\[([ xX])\]\s+(?:\d+\.\d+\s+)?(.+)/);
    if (taskMatch && currentGroup) {
      currentGroup.tasks.push({
        done: taskMatch[1].toLowerCase() === "x",
        description: taskMatch[2].trim(),
      });
    }
  }

  return { groups, raw };
}

function parseSpecs(dir: string): SpecFile[] {
  const specsDir = path.join(dir, "specs");
  if (!fs.existsSync(specsDir)) return [];

  const specs: SpecFile[] = [];

  for (const entry of fs.readdirSync(specsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const specPath = path.join(specsDir, entry.name, "spec.md");
    const raw = readFileOr(specPath, "");
    if (!raw.trim()) continue;

    const requirements: DeltaRequirement[] = [];
    // Parse requirements: look for ### headings with delta markers
    const reqBlocks = raw.split(/^###\s+/m).slice(1);
    for (const block of reqBlocks) {
      const firstLine = block.split("\n")[0].trim();
      let operation: DeltaRequirement["operation"] = "UNCHANGED";
      let name = firstLine;

      for (const op of ["ADDED", "MODIFIED", "REMOVED", "RENAMED"] as const) {
        if (firstLine.includes(`[${op}]`) || firstLine.includes(op)) {
          operation = op;
          name = firstLine.replace(/\[?(ADDED|MODIFIED|REMOVED|RENAMED)\]?/g, "").trim();
          break;
        }
      }

      // Extract scenarios (#### headings)
      const scenarios: string[] = [];
      for (const sm of block.matchAll(/^####\s+(.+)$/gm)) {
        // Capture the scenario heading and its body
        const scenarioStart = block.indexOf(sm[0]) + sm[0].length;
        const nextScenario = block.slice(scenarioStart).search(/^####\s+/m);
        const nextReq = block.slice(scenarioStart).search(/^###\s+/m);
        const end = Math.min(
          nextScenario === -1 ? Infinity : nextScenario,
          nextReq === -1 ? Infinity : nextReq
        );
        const body = block.slice(scenarioStart, scenarioStart + (end === Infinity ? block.length - scenarioStart : end)).trim();
        scenarios.push(`#### ${sm[1]}\n${body}`);
      }

      const text = block.split("\n").slice(1).join("\n").trim();
      requirements.push({ name, operation, text, scenarios });
    }

    specs.push({ capabilityName: entry.name, requirements, raw });
  }

  return specs;
}

function findOriginalSpecs(
  changeDir: string,
  capabilities: Capability[]
): OriginalSpec[] {
  // Walk up from the change dir to find the openspec root
  // Expected: openspec/changes/<name>/ -> openspec/specs/<cap>/spec.md
  const openspecRoot = path.resolve(changeDir, "..", "..");
  const specsRoot = path.join(openspecRoot, "specs");

  const originals: OriginalSpec[] = [];

  for (const cap of capabilities) {
    if (cap.kind !== "modified") continue;
    const specPath = path.join(specsRoot, cap.name, "spec.md");
    const raw = readFileOr(specPath, "");
    if (raw.trim()) {
      originals.push({ capabilityName: cap.name, raw });
    }
  }

  return originals;
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export function parseOpenSpecProposal(dir: string): ParsedProposal {
  const resolvedDir = path.resolve(dir);
  const name = path.basename(resolvedDir);

  const meta = parseMeta(resolvedDir);
  const proposal = parseProposal(resolvedDir);
  const design = parseDesign(resolvedDir);
  const tasks = parseTasks(resolvedDir);
  const specs = parseSpecs(resolvedDir);
  const originalSpecs = findOriginalSpecs(resolvedDir, proposal.capabilities);

  return { name, meta, proposal, design, tasks, specs, originalSpecs };
}
