#!/usr/bin/env node

/**
 * OpenSpec Present - Interactive AI-powered presentation of OpenSpec proposals
 *
 * Usage:
 *   openspec-present <path-to-change-directory>
 *   openspec-present openspec/changes/simplify-skill-installation
 *
 * Options:
 *   --model <model>   Claude model to use (default: claude-sonnet-4-20250514)
 *   --dry-run         Parse and display proposal structure without presenting
 *   --help            Show help
 */

import * as fs from "node:fs";
import * as path from "node:path";
import chalk from "chalk";
import { parseOpenSpecProposal } from "./parser.js";
import { runPresentation } from "./presenter.js";
import { TerminalUI } from "./ui.js";

function printUsage(): void {
  console.log(`
${chalk.bold.magenta("OpenSpec Present")} - Interactive AI-powered proposal presentations

${chalk.bold("Usage:")}
  openspec-present <path-to-change-directory> [options]

${chalk.bold("Arguments:")}
  path    Path to an OpenSpec change directory
          (e.g., openspec/changes/simplify-skill-installation)

${chalk.bold("Options:")}
  --model <model>   Claude model to use (default: claude-sonnet-4-20250514)
  --dry-run         Parse and show structure without running presentation
  --help            Show this help message

${chalk.bold("Environment:")}
  ANTHROPIC_API_KEY  Required. Your Anthropic API key.

${chalk.bold("Examples:")}
  openspec-present ./openspec/changes/add-artifact-regeneration-support
  openspec-present ./openspec/changes/simplify-skill-installation --dry-run
  openspec-present ./my-project/openspec/changes/feature-x --model claude-opus-4-20250514
`);
}

function printDryRun(parsed: ReturnType<typeof parseOpenSpecProposal>): void {
  const ui = new TerminalUI();

  console.log(chalk.bold.magenta(`\nParsed Proposal: ${parsed.name}\n`));

  if (parsed.meta) {
    console.log(chalk.dim(`  Schema: ${parsed.meta.schema}`));
    console.log(chalk.dim(`  Created: ${parsed.meta.created}`));
  }

  console.log(chalk.bold.blue("\n  Proposal:"));
  console.log(
    chalk.white(`    Why: ${(parsed.proposal.why || "(empty)").slice(0, 120)}...`)
  );
  console.log(
    chalk.white(
      `    What: ${(parsed.proposal.whatChanges || "(empty)").slice(0, 120)}...`
    )
  );

  console.log(chalk.bold.blue("\n  Capabilities:"));
  if (parsed.proposal.capabilities.length === 0) {
    console.log(chalk.dim("    (none parsed - proposal may use non-standard format)"));
  }
  for (const cap of parsed.proposal.capabilities) {
    const badge = cap.kind === "new" ? chalk.green("[NEW]") : chalk.yellow("[MOD]");
    console.log(`    ${badge} ${chalk.bold(cap.name)}: ${cap.description}`);
  }

  console.log(chalk.bold.blue("\n  Design:"));
  console.log(
    chalk.white(`    ${parsed.design ? "Present" : "Not found"}`)
  );

  console.log(chalk.bold.blue("\n  Specs:"));
  for (const spec of parsed.specs) {
    console.log(
      `    ${chalk.cyan(spec.capabilityName)}: ${spec.requirements.length} requirements`
    );
    for (const req of spec.requirements) {
      const opColor =
        req.operation === "ADDED"
          ? chalk.green
          : req.operation === "REMOVED"
            ? chalk.red
            : req.operation === "MODIFIED"
              ? chalk.yellow
              : chalk.dim;
      console.log(`      ${opColor(`[${req.operation}]`)} ${req.name}`);
    }
  }

  console.log(chalk.bold.blue("\n  Original Specs (for diffs):"));
  console.log(
    chalk.white(`    ${parsed.originalSpecs.length} original spec(s) found`)
  );

  console.log(chalk.bold.blue("\n  Tasks:"));
  if (parsed.tasks) {
    for (const group of parsed.tasks.groups) {
      const done = group.tasks.filter((t) => t.done).length;
      console.log(`    ${chalk.cyan(group.name)}: ${done}/${group.tasks.length}`);
    }
  } else {
    console.log(chalk.dim("    (none)"));
  }

  console.log();
}

// ---------------------------------------------------------------------------
// Resolve change directory: handle both direct paths and discovery
// ---------------------------------------------------------------------------

function resolveChangeDir(input: string): string {
  const resolved = path.resolve(input);

  // Direct path - check if it has a proposal.md
  if (fs.existsSync(path.join(resolved, "proposal.md"))) {
    return resolved;
  }

  // Maybe they pointed to the openspec root or project root
  // Try openspec/changes/<input>
  const asChangeName = path.join(resolved, "openspec", "changes");
  if (fs.existsSync(asChangeName)) {
    // List available changes
    const changes = fs
      .readdirSync(asChangeName, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== "archive")
      .map((d) => d.name);

    if (changes.length === 0) {
      console.error(chalk.red("No change proposals found in " + asChangeName));
      process.exit(1);
    }

    console.log(chalk.yellow("Multiple proposals found. Please specify one:"));
    for (const c of changes) {
      console.log(`  ${chalk.cyan(c)}`);
    }
    process.exit(1);
  }

  // Check if it's a change name within a nearby openspec dir
  // Walk up looking for openspec/changes
  let dir = process.cwd();
  for (let i = 0; i < 5; i++) {
    const candidate = path.join(dir, "openspec", "changes", path.basename(input));
    if (
      fs.existsSync(candidate) &&
      fs.existsSync(path.join(candidate, "proposal.md"))
    ) {
      return candidate;
    }
    dir = path.dirname(dir);
  }

  console.error(chalk.red(`Could not find a valid OpenSpec change at: ${input}`));
  console.error(
    chalk.dim(
      "Expected a directory containing proposal.md (e.g., openspec/changes/<name>)"
    )
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.includes("--help") || args.length === 0) {
    printUsage();
    process.exit(0);
  }

  // Parse arguments
  let inputPath = "";
  let model = "claude-sonnet-4-20250514";
  let dryRun = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--model" && args[i + 1]) {
      model = args[++i];
    } else if (args[i] === "--dry-run") {
      dryRun = true;
    } else if (!args[i].startsWith("--")) {
      inputPath = args[i];
    }
  }

  if (!inputPath) {
    console.error(chalk.red("Error: Please provide a path to an OpenSpec change directory."));
    printUsage();
    process.exit(1);
  }

  // Resolve and parse
  const changeDir = resolveChangeDir(inputPath);
  console.log(chalk.dim(`Parsing: ${changeDir}`));
  const parsed = parseOpenSpecProposal(changeDir);

  if (dryRun) {
    printDryRun(parsed);
    return;
  }

  // Check for API key
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error(
      chalk.red("Error: ANTHROPIC_API_KEY environment variable is required.")
    );
    console.error(
      chalk.dim("Set it with: export ANTHROPIC_API_KEY=your-key-here")
    );
    process.exit(1);
  }

  // Run presentation
  console.log(
    chalk.bold.magenta(`\nStarting presentation: ${parsed.name}\n`)
  );
  console.log(chalk.dim(`Using model: ${model}`));
  console.log(chalk.dim(`Press Ctrl+C to exit at any time.\n`));

  const ui = new TerminalUI();

  try {
    await runPresentation(parsed, ui, { model });
  } catch (error) {
    if (error instanceof Error && error.message.includes("interrupted")) {
      console.log(chalk.dim("\n\nPresentation interrupted."));
    } else {
      throw error;
    }
  } finally {
    ui.close();
  }
}

main().catch((err) => {
  console.error(chalk.red("Fatal error:"), err);
  process.exit(1);
});
