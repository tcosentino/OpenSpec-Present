/**
 * Terminal UI for the presentation.
 *
 * Renders slides, diffs, questions, and tasks in a clean terminal layout
 * with colors and box-drawing characters.
 */

import chalk from "chalk";
import * as readline from "node:readline";
import type { DiffBlock } from "./differ.js";
import type { TaskGroup } from "./parser.js";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const TERM_WIDTH = Math.min(process.stdout.columns || 80, 100);
const HORIZONTAL = "\u2500";
const TOP_LEFT = "\u250C";
const TOP_RIGHT = "\u2510";
const BOTTOM_LEFT = "\u2514";
const BOTTOM_RIGHT = "\u2518";
const VERTICAL = "\u2502";

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------

function hr(char = HORIZONTAL): string {
  return char.repeat(TERM_WIDTH);
}

function boxTop(): string {
  return TOP_LEFT + HORIZONTAL.repeat(TERM_WIDTH - 2) + TOP_RIGHT;
}

function boxBottom(): string {
  return BOTTOM_LEFT + HORIZONTAL.repeat(TERM_WIDTH - 2) + BOTTOM_RIGHT;
}

function boxLine(text: string): string {
  // Strip ANSI for width calculation
  const stripped = text.replace(/\x1b\[[0-9;]*m/g, "");
  const padding = Math.max(0, TERM_WIDTH - 4 - stripped.length);
  return `${VERTICAL} ${text}${" ".repeat(padding)} ${VERTICAL}`;
}

function center(text: string): string {
  const stripped = text.replace(/\x1b\[[0-9;]*m/g, "");
  const padding = Math.max(0, Math.floor((TERM_WIDTH - stripped.length) / 2));
  return " ".repeat(padding) + text;
}

function wrapText(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (paragraph.length <= width) {
      lines.push(paragraph);
      continue;
    }
    let remaining = paragraph;
    while (remaining.length > width) {
      let breakPoint = remaining.lastIndexOf(" ", width);
      if (breakPoint === -1) breakPoint = width;
      lines.push(remaining.slice(0, breakPoint));
      remaining = remaining.slice(breakPoint + 1);
    }
    if (remaining) lines.push(remaining);
  }
  return lines;
}

// Slide type to style mapping
const SLIDE_STYLES: Record<string, { headerColor: (...text: unknown[]) => string; icon: string }> = {
  title: { headerColor: chalk.bold.magenta, icon: ">> " },
  overview: { headerColor: chalk.bold.blue, icon: ":: " },
  detail: { headerColor: chalk.bold.cyan, icon: "-- " },
  diff: { headerColor: chalk.bold.yellow, icon: "<> " },
  scenario: { headerColor: chalk.bold.green, icon: "?? " },
  summary: { headerColor: chalk.bold.magenta, icon: "** " },
  question: { headerColor: chalk.bold.yellow, icon: "?  " },
};

// ---------------------------------------------------------------------------
// TerminalUI class
// ---------------------------------------------------------------------------

export class TerminalUI {
  private slideNumber = 0;
  private rl: readline.Interface | null = null;

  constructor() {}

  showSlide(title: string, content: string, slideType: string): void {
    this.slideNumber++;
    const style = SLIDE_STYLES[slideType] || SLIDE_STYLES.detail;

    console.log();
    console.log(chalk.dim(boxTop()));

    // Slide number and type badge
    const badge = chalk.dim(`[${this.slideNumber}] ${slideType.toUpperCase()}`);
    console.log(boxLine(badge));
    console.log(boxLine(""));

    // Title
    const titleLine = style.headerColor(`${style.icon}${title}`);
    console.log(boxLine(titleLine));
    console.log(boxLine(chalk.dim(hr())));

    // Content - render markdown-lite
    const contentWidth = TERM_WIDTH - 6;
    const wrapped = wrapText(content, contentWidth);
    for (const line of wrapped) {
      // Simple markdown rendering
      let rendered = line;
      // Bold
      rendered = rendered.replace(/\*\*(.+?)\*\*/g, (_, t) => chalk.bold(t));
      // Inline code
      rendered = rendered.replace(/`(.+?)`/g, (_, t) => chalk.cyan(t));
      // Headers within content
      if (rendered.startsWith("### ")) {
        rendered = chalk.bold.cyan(rendered.slice(4));
      } else if (rendered.startsWith("## ")) {
        rendered = chalk.bold.blue(rendered.slice(3));
      } else if (rendered.startsWith("# ")) {
        rendered = chalk.bold.magenta(rendered.slice(2));
      }
      // Bullet points
      if (rendered.startsWith("- ")) {
        rendered = chalk.yellow("  * ") + rendered.slice(2);
      }

      console.log(boxLine(rendered));
    }

    console.log(boxLine(""));
    console.log(chalk.dim(boxBottom()));
  }

  showDiff(diff: DiffBlock): void {
    this.slideNumber++;
    console.log();
    console.log(chalk.dim(boxTop()));

    const badge = chalk.dim(`[${this.slideNumber}] DIFF`);
    console.log(boxLine(badge));
    console.log(boxLine(""));

    const title = chalk.bold.yellow(
      `<> Spec Changes: ${diff.capabilityName}`
    );
    console.log(boxLine(title));
    console.log(boxLine(chalk.dim(`   ${diff.summary}`)));
    console.log(boxLine(chalk.dim(hr())));

    for (const line of diff.lines) {
      const contentWidth = TERM_WIDTH - 6;
      const truncated =
        line.content.length > contentWidth
          ? line.content.slice(0, contentWidth - 3) + "..."
          : line.content;

      switch (line.type) {
        case "added":
          console.log(boxLine(chalk.green(`+ ${truncated}`)));
          break;
        case "removed":
          console.log(boxLine(chalk.red(`- ${truncated}`)));
          break;
        case "context":
          console.log(boxLine(chalk.dim(`  ${truncated}`)));
          break;
      }
    }

    console.log(boxLine(""));
    console.log(chalk.dim(boxBottom()));
  }

  showQuestion(question: string, options?: string[]): void {
    console.log();
    console.log(chalk.bold.yellow(`  ? ${question}`));
    if (options && options.length > 0) {
      for (let i = 0; i < options.length; i++) {
        console.log(chalk.cyan(`    ${i + 1}. ${options[i]}`));
      }
    }
    console.log();
  }

  showTasks(groups: TaskGroup[]): void {
    this.slideNumber++;
    console.log();
    console.log(chalk.dim(boxTop()));

    const badge = chalk.dim(`[${this.slideNumber}] TASKS`);
    console.log(boxLine(badge));
    console.log(boxLine(""));
    console.log(boxLine(chalk.bold.cyan("-- Implementation Progress")));
    console.log(boxLine(chalk.dim(hr())));

    for (const group of groups) {
      const done = group.tasks.filter((t) => t.done).length;
      const total = group.tasks.length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;

      // Progress bar
      const barWidth = 20;
      const filled = Math.round((pct / 100) * barWidth);
      const bar =
        chalk.green("\u2588".repeat(filled)) +
        chalk.dim("\u2591".repeat(barWidth - filled));

      console.log(boxLine(""));
      console.log(boxLine(chalk.bold(`  ${group.name}`)));
      console.log(boxLine(`  ${bar} ${pct}% (${done}/${total})`));

      for (const task of group.tasks) {
        const check = task.done ? chalk.green("[x]") : chalk.dim("[ ]");
        const desc = task.done
          ? chalk.dim(task.description)
          : task.description;
        const contentWidth = TERM_WIDTH - 14;
        const truncated =
          desc.length > contentWidth
            ? desc.slice(0, contentWidth - 3) + "..."
            : desc;
        console.log(boxLine(`    ${check} ${truncated}`));
      }
    }

    console.log(boxLine(""));
    console.log(chalk.dim(boxBottom()));
  }

  showNarration(text: string): void {
    if (!text.trim()) return;
    console.log();
    const wrapped = wrapText(text.trim(), TERM_WIDTH - 4);
    for (const line of wrapped) {
      console.log(chalk.white(`  ${line}`));
    }
  }

  showEnd(): void {
    console.log();
    console.log(chalk.dim(hr()));
    console.log(center(chalk.bold.magenta("Presentation Complete")));
    console.log(
      center(
        chalk.dim(`${this.slideNumber} slides presented`)
      )
    );
    console.log(chalk.dim(hr()));
    console.log();
  }

  async waitForInput(prompt?: string): Promise<string> {
    if (!this.rl) {
      this.rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });
    }

    const displayPrompt = prompt
      ? chalk.dim(`  ${prompt} `)
      : chalk.dim("  > ");

    return new Promise((resolve) => {
      this.rl!.question(displayPrompt, (answer) => {
        resolve(answer.trim());
      });
    });
  }

  close(): void {
    if (this.rl) {
      this.rl.close();
      this.rl = null;
    }
  }
}
