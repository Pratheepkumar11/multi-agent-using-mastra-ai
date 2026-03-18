# Multi-Agent Code Generation Pipeline

> **Built with [Mastra AI](https://mastra.ai)** — a TypeScript-native AI agent framework

A practical demo of **multi-agent architecture** for web applications: four specialized AI agents work together in a sequential pipeline to generate production-ready code that matches your design system.

This is the companion repo for the Medium article: **"Multi-Agent AI for Web Apps: A Practical Guide"**

---

## Architecture

```
User Request
     │
     ▼
┌─────────────────────────────┐
│  Agent 1: Intent Classifier │  GPT-4o-mini (fast, cheap)
│  Parses request → JSON      │
└──────────────┬──────────────┘
               │
               ▼
┌─────────────────────────────┐
│  Agent 2: Context Gatherer  │  GPT-4o-mini + Tools
│  Fetches design system,     │
│  existing patterns, tokens  │
└──────────────┬──────────────┘
               │
               ▼
┌─────────────────────────────┐
│  Agent 3: Code Generator    │  Claude Sonnet (powerful)
│  Generates complete code    │
│  with pre-filtered context  │
└──────────────┬──────────────┘
               │
               ▼
┌─────────────────────────────┐
│  Agent 4: Code Verifier     │  GPT-4o + Tools
│  Quality, a11y, security    │
│  Can loop back to Generator │
└──────────────┬──────────────┘
               │
               ▼
         Final Output
    (files, deps, usage)
```

### Why Multi-Agent?

| Approach | Cost | Quality | Reliability |
|----------|------|---------|-------------|
| Single mega-prompt | ~$0.05 | Medium — hallucinates | Low — one failure = total failure |
| Multi-agent pipeline | ~$0.04 | High — focused prompts | High — each agent is verifiable |

Each agent gets a **focused prompt** with only the context it needs, so it doesn't hallucinate or miss constraints.

---

## Quick Start

### 1. Install

```bash
npm install
```

### 2. Set API Keys

```bash
cp .env.example .env
# Edit .env to add your OPENAI_API_KEY and ANTHROPIC_API_KEY
```

### 3. Run the Demo

```bash
# Default request: "Create a login page that matches our design system..."
npx tsx src/demo.ts

# Custom request:
npx tsx src/demo.ts "Build a dashboard with a sidebar nav and a data table"
```

---

## Project Structure

```
src/
├── agents/
│   ├── classifier.ts          # Agent 1: Intent Classifier (GPT-4o-mini)
│   ├── context-gatherer.ts    # Agent 2: Context Gatherer (GPT-4o-mini + tools)
│   ├── generator.ts           # Agent 3: Code Generator (Claude Sonnet)
│   ├── verifier.ts            # Agent 4: Code Verifier (GPT-4o + tools)
│   └── index.ts
├── tools/
│   ├── design-system.ts       # fetchDesignSystem, fetchExistingPatterns
│   ├── code-verifier.ts       # verifyCode static analysis tool
│   └── index.ts
├── workflows/
│   ├── code-generation-pipeline.ts  # Mastra workflow (sequential pipeline)
│   └── index.ts
├── mastra.ts                  # Mastra instance (registers agents + workflows)
├── demo.ts                    # CLI demo — runs the pipeline step by step
└── index.ts                   # Public exports
```

---

## Agent Details

### Agent 1: Intent Classifier
- **Model:** `openai/gpt-4o-mini` (fast, cheap — ~$0.0015/call)
- **Job:** Parse user request → structured JSON intent
- **Output:** `{ intent, componentType, framework, designSystemRequired, complexity, keyRequirements }`

### Agent 2: Context Gatherer
- **Model:** `openai/gpt-4o-mini` + tool access
- **Tools:** `fetchDesignSystem`, `fetchExistingPatterns`
- **Job:** Gather design tokens, component specs, and existing code patterns
- **Key insight:** This agent doesn't generate — it gathers. In production, it would query Figma APIs, Storybook, or your component library.

### Agent 3: Code Generator
- **Model:** `anthropic/claude-sonnet-4-20250514` (most powerful model in the pipeline)
- **Job:** Generate production-ready TypeScript/React code
- **Key insight:** Gets pre-filtered context from Agent 2, so it doesn't hallucinate design tokens or invent components that don't exist.

### Agent 4: Code Verifier
- **Model:** `openai/gpt-4o` + tool access
- **Tools:** `verifyCode` (static analysis)
- **Job:** Quality check — accessibility, security, design system compliance
- **Key insight:** Can trigger a revision loop back to Agent 3 if critical issues are found (max 2 revisions).

---

## Key Patterns Demonstrated

### 1. Sequential Pipeline
```
Classifier → Context Gatherer → Generator → Verifier
```
Each agent passes structured JSON to the next.

### 2. Model Selection Per Agent
Use the cheapest model that can do the job:
- **Classifier:** Small/fast (simple JSON classification)
- **Context Gatherer:** Small + tools (deterministic data fetching)
- **Generator:** Large/powerful (creative code generation)
- **Verifier:** Medium (analytical checklist)

### 3. Revision Loop
The Verifier can send code back to the Generator with specific fix instructions, creating a QA feedback loop.

### 4. Tool Isolation
Only agents that need tools have them. The Generator has no tool access — it gets pre-filtered context instead.

---

## Extending This Demo

### Add a real design system
Replace the simulated tools in `src/tools/design-system.ts` with calls to:
- Figma API for design tokens
- Storybook API for component specs
- Your internal component library

### Add a real code verifier
Replace `src/tools/code-verifier.ts` with:
- ESLint API for linting
- TypeScript compiler API for type checking
- Playwright for visual regression

### Add more agents
- **Refactor Agent** — optimizes generated code
- **Documentation Agent** — generates JSDoc, README, Storybook stories
- **Test Agent** — generates unit tests for the generated component

---

## License

MIT
