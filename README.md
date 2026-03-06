# OpenSpec Present

Interactive AI-powered presentation tool for [OpenSpec](https://github.com/Fission-AI/OpenSpec) proposals. Think of it as a Zoom presentation where Claude walks through your change proposal with you.

## How It Works

Claude acts as the presenter using tool use to control what's displayed on screen. It follows a structured presentation flow:

1. **Title & Overview** - The "why" and "what changes" from the proposal
2. **Capabilities** - Walk through each new and modified capability
3. **Design Deep-Dive** - Architectural decisions, goals, risks
4. **Spec Details** - Requirements with inline diffs for modified specs
5. **Implementation Tasks** - Progress tracking with visual progress bars
6. **Q&A** - Interactive questions throughout

The presenter asks questions between sections, letting you guide the depth of discussion. You can ask it to dive deeper, skip ahead, or explain something differently.

## Installation

```bash
npm install
npm run build
```

## Usage

```bash
# Present a change proposal interactively
export ANTHROPIC_API_KEY=your-key-here
openspec-present ./openspec/changes/my-feature

# Preview what was parsed without starting a presentation
openspec-present ./openspec/changes/my-feature --dry-run

# Use a specific model
openspec-present ./openspec/changes/my-feature --model claude-opus-4-20250514
```

## What It Understands

OpenSpec Present reads the standard OpenSpec change directory structure:

```
openspec/changes/<change-name>/
  .openspec.yaml          # metadata (schema, created date)
  proposal.md             # Why, What Changes, Capabilities, Impact
  design.md               # Context, Goals, Decisions, Risks
  tasks.md                # Implementation checklist with groups
  specs/                  # Per-capability delta specs
    <capability>/
      spec.md             # Requirements with [ADDED]/[MODIFIED]/[REMOVED] markers
```

For modified capabilities, it finds the original spec in `openspec/specs/<capability>/spec.md` and generates an inline diff view.

## Architecture

- **`src/parser.ts`** - Reads and structures the OpenSpec directory into typed objects
- **`src/differ.ts`** - Generates inline diffs between original and delta specs
- **`src/presenter.ts`** - Claude API integration with 5 presentation tools
- **`src/ui.ts`** - Terminal rendering with box-drawing, colors, and progress bars
- **`src/index.ts`** - CLI entry point with argument parsing and directory resolution

### Claude's Presentation Tools

| Tool | Purpose |
|------|---------|
| `show_slide` | Display formatted slides (title, overview, detail, diff, scenario, summary, question) |
| `show_diff` | Show inline diff for a modified capability's spec |
| `ask_audience` | Pause and ask the user a question with optional choices |
| `show_task_progress` | Display implementation tasks with progress bars |
| `end_presentation` | Close the presentation with a summary |

## Example

An example proposal is included in `example/` for testing:

```bash
npm run build
node dist/index.js example/openspec/changes/add-user-notifications --dry-run
```

## Requirements

- Node.js >= 20
- An Anthropic API key (`ANTHROPIC_API_KEY` environment variable)
