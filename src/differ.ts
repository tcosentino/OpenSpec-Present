/**
 * Inline diff viewer for OpenSpec specs.
 *
 * Produces a unified-diff-style view showing original spec content with
 * change deltas marked inline, similar to a code review diff.
 */

import * as Diff from "diff";
import chalk from "chalk";
import type { OriginalSpec, SpecFile, DeltaRequirement } from "./parser.js";

export interface DiffBlock {
  capabilityName: string;
  lines: DiffLine[];
  summary: string;
}

export interface DiffLine {
  type: "added" | "removed" | "context";
  content: string;
}

/**
 * Build a plain-text diff representation comparing original spec to the
 * delta spec from the change proposal.
 */
export function buildDiff(
  original: OriginalSpec | undefined,
  delta: SpecFile
): DiffBlock {
  const originalText = original?.raw ?? "";
  const deltaText = delta.raw;

  const changes = Diff.diffLines(originalText, deltaText);
  const lines: DiffLine[] = [];

  for (const change of changes) {
    const lineTexts = (change.value ?? "").split("\n");
    // Remove trailing empty line from split
    if (lineTexts[lineTexts.length - 1] === "") lineTexts.pop();

    for (const text of lineTexts) {
      if (change.added) {
        lines.push({ type: "added", content: text });
      } else if (change.removed) {
        lines.push({ type: "removed", content: text });
      } else {
        lines.push({ type: "context", content: text });
      }
    }
  }

  // Build summary
  const ops = delta.requirements.map((r) => r.operation);
  const added = ops.filter((o) => o === "ADDED").length;
  const modified = ops.filter((o) => o === "MODIFIED").length;
  const removed = ops.filter((o) => o === "REMOVED").length;
  const parts: string[] = [];
  if (added) parts.push(`${added} added`);
  if (modified) parts.push(`${modified} modified`);
  if (removed) parts.push(`${removed} removed`);
  const summary = parts.length ? parts.join(", ") : "no changes";

  return { capabilityName: delta.capabilityName, lines, summary };
}

/**
 * Render a DiffBlock to a colorized terminal string.
 */
export function renderDiffToTerminal(block: DiffBlock): string {
  const header = chalk.bold.cyan(
    `--- ${block.capabilityName} (${block.summary}) ---`
  );
  const body = block.lines
    .map((line) => {
      switch (line.type) {
        case "added":
          return chalk.green(`+ ${line.content}`);
        case "removed":
          return chalk.red(`- ${line.content}`);
        case "context":
          return chalk.dim(`  ${line.content}`);
      }
    })
    .join("\n");

  return `${header}\n${body}`;
}

/**
 * Render a DiffBlock to plain text (for Claude to read/present).
 */
export function renderDiffToPlainText(block: DiffBlock): string {
  const header = `=== ${block.capabilityName} (${block.summary}) ===`;
  const body = block.lines
    .map((line) => {
      switch (line.type) {
        case "added":
          return `+ ${line.content}`;
        case "removed":
          return `- ${line.content}`;
        case "context":
          return `  ${line.content}`;
      }
    })
    .join("\n");

  return `${header}\n${body}`;
}

/**
 * Build a requirement-level change summary for presentation.
 */
export function buildRequirementSummary(spec: SpecFile): string {
  if (spec.requirements.length === 0) {
    return `Capability: ${spec.capabilityName}\n  (New spec - see full content)`;
  }

  const lines = [`Capability: ${spec.capabilityName}`];
  for (const req of spec.requirements) {
    const badge =
      req.operation === "UNCHANGED"
        ? "  "
        : `[${req.operation}]`;
    lines.push(`  ${badge} ${req.name}`);
    if (req.scenarios.length) {
      lines.push(`    Scenarios: ${req.scenarios.length}`);
    }
  }
  return lines.join("\n");
}
