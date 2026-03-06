/**
 * Presentation Engine
 *
 * Uses the Claude API with tool use to drive an interactive presentation
 * of an OpenSpec proposal. Claude acts as the "presenter" - it decides
 * what to show, when to advance slides, when to ask questions, and how
 * to navigate based on user input.
 */

import Anthropic from "@anthropic-ai/sdk";
import type { ParsedProposal } from "./parser.js";
import {
  buildDiff,
  renderDiffToPlainText,
  buildRequirementSummary,
} from "./differ.js";
import type { TerminalUI } from "./ui.js";

// ---------------------------------------------------------------------------
// Tool definitions for Claude
// ---------------------------------------------------------------------------

const TOOLS: Anthropic.Tool[] = [
  {
    name: "show_slide",
    description:
      "Display a presentation slide to the user. Use this to present content in a structured, readable way. Each slide should have a title and formatted content. Use markdown in the content.",
    input_schema: {
      type: "object" as const,
      properties: {
        title: {
          type: "string",
          description: "The slide title displayed prominently at the top",
        },
        content: {
          type: "string",
          description:
            "The slide body content in markdown format. Keep it focused and readable.",
        },
        slide_type: {
          type: "string",
          enum: [
            "title",
            "overview",
            "detail",
            "diff",
            "scenario",
            "summary",
            "question",
          ],
          description: "The visual style/type of the slide",
        },
      },
      required: ["title", "content", "slide_type"],
    },
  },
  {
    name: "show_diff",
    description:
      "Display an inline diff comparing the original spec to the proposed changes for a specific capability. Use this when discussing spec modifications.",
    input_schema: {
      type: "object" as const,
      properties: {
        capability_name: {
          type: "string",
          description:
            "The name of the capability whose diff to display (e.g. 'cli-init')",
        },
      },
      required: ["capability_name"],
    },
  },
  {
    name: "ask_audience",
    description:
      "Ask the audience (user) a question and wait for their response. Use this to check understanding, gather feedback, or let the user guide what to explore next.",
    input_schema: {
      type: "object" as const,
      properties: {
        question: {
          type: "string",
          description: "The question to ask the audience",
        },
        options: {
          type: "array",
          items: { type: "string" },
          description:
            "Optional list of suggested response options. If empty, free-form input is expected.",
        },
      },
      required: ["question"],
    },
  },
  {
    name: "show_task_progress",
    description:
      "Display the implementation task list with completion status. Use this during the tasks section of the presentation.",
    input_schema: {
      type: "object" as const,
      properties: {
        group_filter: {
          type: "string",
          description:
            "Optional: show only a specific task group by name. Leave empty to show all groups.",
        },
      },
      required: [],
    },
  },
  {
    name: "end_presentation",
    description:
      "End the presentation with a closing summary. Use this when you've covered all material or the user wants to end.",
    input_schema: {
      type: "object" as const,
      properties: {
        closing_message: {
          type: "string",
          description: "A brief closing message summarizing the presentation",
        },
      },
      required: ["closing_message"],
    },
  },
];

// ---------------------------------------------------------------------------
// System prompt builder
// ---------------------------------------------------------------------------

function buildSystemPrompt(parsed: ParsedProposal): string {
  // Build a data summary for Claude to reference
  const capList = parsed.proposal.capabilities
    .map((c) => `  - ${c.name} (${c.kind}): ${c.description}`)
    .join("\n");

  const specSummaries = parsed.specs
    .map((s) => buildRequirementSummary(s))
    .join("\n\n");

  const diffSummaries = parsed.specs
    .map((s) => {
      const orig = parsed.originalSpecs.find(
        (o) => o.capabilityName === s.capabilityName
      );
      return renderDiffToPlainText(buildDiff(orig, s));
    })
    .join("\n\n");

  const tasksSummary = parsed.tasks
    ? parsed.tasks.groups
        .map((g) => {
          const done = g.tasks.filter((t) => t.done).length;
          return `  ${g.name}: ${done}/${g.tasks.length} complete`;
        })
        .join("\n")
    : "  (no tasks defined)";

  return `You are presenting an OpenSpec change proposal called "${parsed.name}" to a stakeholder.
You are an engaging, clear technical presenter - think of yourself as presenting in a Zoom meeting.
Your job is to walk through this proposal using a structured presentation flow.

PRESENTATION FLOW:
1. TITLE SLIDE - Open with the proposal name and a one-line hook
2. OVERVIEW - Present the "Why" (motivation) and "What Changes" at a high level
3. CAPABILITIES - Walk through each capability being added or modified
4. DESIGN DEEP-DIVE - If there's a design document, cover key architectural decisions
5. SPEC DETAILS - For each capability spec, show the requirements and changes
   - For MODIFIED capabilities, use show_diff to display inline changes
   - For NEW capabilities, use show_slide to present the spec content
   - Cover key scenarios for each requirement
6. TASKS - Show the implementation plan and progress
7. Q&A / CLOSING - Ask if there are questions, then close

INTERACTION GUIDELINES:
- After each major section (every 2-3 slides), use ask_audience to check if the user wants to dive deeper or move on
- Be conversational and engaging, not robotic
- Explain technical concepts clearly
- When showing diffs, narrate what changed and why it matters
- If the user asks a question, answer it using your knowledge of the proposal before continuing
- Keep slides focused - don't cram too much into one slide
- Use the slide_type parameter to set the right visual style

PROPOSAL DATA:

## Proposal
Why: ${parsed.proposal.why || "(not specified)"}

What Changes: ${parsed.proposal.whatChanges || "(not specified)"}

Impact: ${parsed.proposal.impact || "(not specified)"}

## Capabilities
${capList || "(none listed)"}

## Design
${parsed.design ? `Context: ${parsed.design.context}\nGoals: ${parsed.design.goals}\nDecisions: ${parsed.design.decisions}\nRisks: ${parsed.design.risks}` : "(no design document)"}

## Spec Summaries
${specSummaries || "(no specs)"}

## Diffs (original vs proposed)
${diffSummaries || "(no diffs available - all new specs)"}

## Tasks
${tasksSummary}

## Raw Proposal Content
${parsed.proposal.raw}

${parsed.design ? `## Raw Design Content\n${parsed.design.raw}` : ""}

${parsed.tasks ? `## Raw Tasks Content\n${parsed.tasks.raw}` : ""}

Begin the presentation now. Start with a title slide.`;
}

// ---------------------------------------------------------------------------
// Tool execution
// ---------------------------------------------------------------------------

interface ToolResult {
  output: string;
  shouldEnd: boolean;
  waitForUser: boolean;
  userPrompt?: string;
}

function executeTool(
  toolName: string,
  toolInput: Record<string, unknown>,
  parsed: ParsedProposal,
  ui: TerminalUI
): ToolResult {
  switch (toolName) {
    case "show_slide": {
      const { title, content, slide_type } = toolInput as {
        title: string;
        content: string;
        slide_type: string;
      };
      ui.showSlide(title, content, slide_type);
      return {
        output: `Slide "${title}" displayed successfully.`,
        shouldEnd: false,
        waitForUser: false,
      };
    }

    case "show_diff": {
      const { capability_name } = toolInput as { capability_name: string };
      const spec = parsed.specs.find(
        (s) => s.capabilityName === capability_name
      );
      if (!spec) {
        return {
          output: `No spec found for capability "${capability_name}". Available: ${parsed.specs.map((s) => s.capabilityName).join(", ")}`,
          shouldEnd: false,
          waitForUser: false,
        };
      }
      const orig = parsed.originalSpecs.find(
        (o) => o.capabilityName === capability_name
      );
      const diff = buildDiff(orig, spec);
      ui.showDiff(diff);
      return {
        output: `Diff for "${capability_name}" displayed. ${diff.summary}.`,
        shouldEnd: false,
        waitForUser: false,
      };
    }

    case "ask_audience": {
      const { question, options } = toolInput as {
        question: string;
        options?: string[];
      };
      ui.showQuestion(question, options);
      return {
        output: "Question displayed, waiting for user response.",
        shouldEnd: false,
        waitForUser: true,
        userPrompt: question,
      };
    }

    case "show_task_progress": {
      const { group_filter } = toolInput as { group_filter?: string };
      if (!parsed.tasks) {
        ui.showSlide("Tasks", "No tasks defined for this proposal.", "detail");
        return {
          output: "No tasks available.",
          shouldEnd: false,
          waitForUser: false,
        };
      }

      const groups = group_filter
        ? parsed.tasks.groups.filter((g) =>
            g.name.toLowerCase().includes(group_filter.toLowerCase())
          )
        : parsed.tasks.groups;

      ui.showTasks(groups);
      return {
        output: `Task progress displayed (${groups.length} groups).`,
        shouldEnd: false,
        waitForUser: false,
      };
    }

    case "end_presentation": {
      const { closing_message } = toolInput as { closing_message: string };
      ui.showSlide("Thank You", closing_message, "summary");
      return {
        output: "Presentation ended.",
        shouldEnd: true,
        waitForUser: false,
      };
    }

    default:
      return {
        output: `Unknown tool: ${toolName}`,
        shouldEnd: false,
        waitForUser: false,
      };
  }
}

// ---------------------------------------------------------------------------
// Main presentation loop
// ---------------------------------------------------------------------------

export async function runPresentation(
  parsed: ParsedProposal,
  ui: TerminalUI,
  options: { model?: string } = {}
): Promise<void> {
  const client = new Anthropic();
  const model = options.model ?? "claude-sonnet-4-20250514";

  const systemPrompt = buildSystemPrompt(parsed);
  const messages: Anthropic.MessageParam[] = [];

  // Kick off - no user message needed, system prompt tells Claude to begin
  messages.push({
    role: "user",
    content: "Please begin the presentation.",
  });

  let running = true;

  while (running) {
    const response = await client.messages.create({
      model,
      max_tokens: 4096,
      system: systemPrompt,
      tools: TOOLS,
      messages,
    });

    // Process the response blocks
    const assistantContent: Anthropic.ContentBlock[] = response.content;
    messages.push({ role: "assistant", content: assistantContent });

    // Check for text blocks (Claude's narration)
    for (const block of assistantContent) {
      if (block.type === "text" && block.text.trim()) {
        ui.showNarration(block.text);
      }
    }

    // Process tool uses
    const toolUses = assistantContent.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
    );

    if (toolUses.length === 0) {
      // No tool use and stop_reason is end_turn - Claude is done talking
      if (response.stop_reason === "end_turn") {
        // Prompt continuation
        const userInput = await ui.waitForInput(
          "Press Enter to continue, or type a message..."
        );
        messages.push({
          role: "user",
          content: userInput || "Please continue with the presentation.",
        });
        continue;
      }
      break;
    }

    // Execute all tool calls and collect results
    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    let shouldEnd = false;
    let pendingQuestion: string | undefined;

    for (const toolUse of toolUses) {
      const result = executeTool(
        toolUse.name,
        toolUse.input as Record<string, unknown>,
        parsed,
        ui
      );

      if (result.shouldEnd) shouldEnd = true;
      if (result.waitForUser) pendingQuestion = result.userPrompt;

      toolResults.push({
        type: "tool_result",
        tool_use_id: toolUse.id,
        content: result.output,
      });
    }

    // Add tool results as a user message
    messages.push({ role: "user", content: toolResults });

    if (shouldEnd) {
      running = false;
      break;
    }

    // If a question was asked, wait for user input
    if (pendingQuestion) {
      const userInput = await ui.waitForInput();
      // Add user's answer as a new message
      messages.push({
        role: "user",
        content: `The audience responds: "${userInput}"`,
      });
    }
  }

  ui.showEnd();
}
