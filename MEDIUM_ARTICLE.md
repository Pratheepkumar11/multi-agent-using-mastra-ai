# Multi-Agent AI for Web Apps: A Practical Guide with Mastra

*How I built a 4-agent pipeline that generates production-ready React code — with design system compliance, static analysis, and live preview*

---

## The Problem with Single-Prompt Code Generation

We've all been there. You drop a massive prompt into ChatGPT or Claude:

> "Build me a login page with email and password fields, use our design tokens, follow our component patterns, add accessibility attributes, handle error states, and make sure there are no security issues."

What comes back is... okay. Maybe 70% correct. The AI hallucinates design tokens that don't exist, invents component APIs that don't match your library, and skips accessibility. You spend 30 minutes fixing what was supposed to save you time.

The root cause? **A single AI agent trying to do everything at once lacks focus.** It's juggling classification, context gathering, code generation, and quality assurance in one shot — and dropping the ball on all of them.

What if we split the work across **specialized agents**, each doing one thing well?

---

## The Architecture: Four Agents, One Pipeline

I built a multi-agent code generation pipeline using [Mastra AI](https://mastra.ai), a TypeScript-native framework for building AI agents and workflows. The pipeline has four agents chained together sequentially:

```mermaid
flowchart TD
    A["🗣️ User Request"] --> B

    B["🤖 Agent 1: Intent Classifier\n<i>Llama 4 Scout — fast, cheap</i>\nParses request → JSON"]
    B --> C

    C["📚 Agent 2: Context Gatherer\n<i>Llama 4 Scout + Tools</i>\nFetches design system,\nexisting patterns, tokens"]
    C --> D

    D["⚡ Agent 3: Code Generator\n<i>Llama 4 Scout — powerful</i>\nGenerates complete code\nwith pre-filtered context"]
    D --> E

    E["✅ Agent 4: Code Verifier\n<i>Llama 4 Scout + Tools</i>\nQuality, a11y, security"]
    E -->|"needsRevision"| D
    E --> F

    F["📦 Final Output\n<i>files, deps, usage</i>"]

    style A fill:#6366f1,stroke:#4f46e5,color:#fff
    style B fill:#1e293b,stroke:#334155,color:#fff
    style C fill:#1e293b,stroke:#334155,color:#fff
    style D fill:#1e293b,stroke:#334155,color:#fff
    style E fill:#1e293b,stroke:#334155,color:#fff
    style F fill:#16a34a,stroke:#15803d,color:#fff
```

Each agent has a **focused prompt** and only the context it needs. No bloated system messages. No hallucinated data. Let me walk through each one.

> 📸 **Screenshot: Agents list page** — All 4 agents registered in Mastra Studio, each running on Llama 4 Scout
>
> ![Agents list in Mastra Studio](./screenshots/agents-list.png)

---

## Agent 1: The Intent Classifier

**Job:** Take a raw user request and classify it into structured JSON.

This is the cheapest, fastest step. The user says *"I need login screen UI design using React"* and the classifier outputs:

```json
{
  "intent": "generate-component",
  "componentType": "login-page",
  "framework": "react",
  "designSystemRequired": false,
  "complexity": "simple",
  "keyRequirements": [
    "login screen",
    "UI design"
  ]
}
```

The key insight here is **separation of concerns**. The classifier doesn't generate code. It doesn't fetch design tokens. It does exactly one thing: turn natural language into structured data that downstream agents can consume.

> 📸 **Screenshot: classify-intent input** — The raw user request entering the pipeline
>
> ![classify-intent input](./screenshots/classify-intent-input.png)

> 📸 **Screenshot: classify-intent output** — Structured JSON classification result
>
> ![classify-intent output](./screenshots/classify-intent-output.png)

Here's the agent definition in Mastra:

```typescript
import { Agent } from "@mastra/core/agent";

export const classifierAgent = new Agent({
  id: "intent-classifier",
  name: "Intent Classifier",
  model: "groq/meta-llama/llama-4-scout-17b-16e-instruct",
  instructions: `You are an intent classifier for a code generation system.
Your ONLY job is to analyze the user's request and output structured JSON.

Output schema:
{
  "intent": "generate-component" | "modify-component" | "fix-bug" | ...,
  "componentType": string | null,
  "framework": "react" | "vue" | "svelte" | "html" | null,
  "designSystemRequired": boolean,
  "complexity": "simple" | "moderate" | "complex",
  "keyRequirements": string[]
}

Rules:
- Default framework to "react" if not specified
- Be precise and conservative — only classify what you can clearly identify`,
});
```

Notice: **no tools, no RAG, no web browsing.** Just a lightweight model with a focused system prompt.

---

## Agent 2: The Context Gatherer

**Job:** Fetch design system tokens and existing patterns, then organize them for the code generator.

This agent doesn't generate code — it **gathers**. It calls two tools:

1. **`fetchDesignSystem`** — Returns design tokens (colors, spacing, fonts, radii) and available component specs
2. **`fetchExistingPatterns`** — Returns existing UI patterns like `AuthLayout`, `FormField`, and `SubmitButton`

The output is a structured context package:

```json
{
  "designTokens": {
    "color-primary": "#2563eb",
    "color-primary-hover": "#1d4ed8",
    "color-error": "#dc2626",
    "color-bg": "#ffffff",
    "color-surface": "#f8fafc",
    "color-text": "#0f172a",
    "radius-sm": "0.375rem",
    "radius-md": "0.5rem",
    "spacing-sm": "0.5rem",
    "spacing-md": "1rem",
    "font-sans": "'Inter', system-ui, sans-serif"
  },
  "availableComponents": [],
  "existingPatterns": [
    {
      "name": "AuthLayout",
      "description": "Centered card layout for authentication pages",
      "techStack": "React + Tailwind CSS",
      "codeSnippet": "..."
    },
    {
      "name": "FormField",
      "description": "Standard form field with label, input, and error message",
      ...
    }
  ],
  "recommendations": [
    "Use AuthLayout pattern for the login page container",
    "Use FormField pattern for username and password inputs"
  ]
}
```

> 📸 **Screenshot: gather-context input** — The classified intent passed to the context gatherer
>
> ![gather-context input](./screenshots/gather-context-input.png)

> 📸 **Screenshot: gather-context output** — Design tokens, patterns, and recommendations
>
> ![gather-context output](./screenshots/gather-context-output.png)

**Why is this agent separate from the generator?** Because the generator would hallucinate this data. By fetching it deterministically through tools first, we guarantee the generator works with **real** design tokens and **real** component patterns, not imagined ones.

In production, these tools would query your Figma API, Storybook instance, or internal design system database. For this demo, they return simulated (but realistic) data.

---

## Agent 3: The Code Generator

**Job:** Generate production-ready TypeScript/React code using the classified intent and gathered context.

This is where the heavy lifting happens. The generator receives:
- The structured intent from Agent 1
- The complete design system context from Agent 2

And produces multiple files:

```json
{
  "files": [
    {
      "filename": "LoginPage.tsx",
      "language": "tsx",
      "code": "import React, { useState } from 'react';\nimport AuthLayout from './AuthLayout';\nimport FormField from './FormField';\nimport SubmitButton from './SubmitButton';\n...",
      "description": "Login page component"
    },
    {
      "filename": "AuthLayout.tsx",
      "language": "tsx",
      "code": "...",
      "description": "Authentication layout wrapper"
    },
    {
      "filename": "FormField.tsx",
      "language": "tsx",
      "code": "...",
      "description": "Reusable form field component"
    },
    {
      "filename": "SubmitButton.tsx",
      "language": "tsx",
      "code": "...",
      "description": "Submit button with loading state"
    }
  ],
  "dependencies": ["react"],
  "usageExample": "<LoginPage />"
}
```

> 📸 **Screenshot: generate-code input** — Intent + full design system context fed to the generator
>
> ![generate-code input](./screenshots/generate-code-input.png)

> 📸 **Screenshot: generate-code output** — Complete set of generated React files
>
> ![generate-code output](./screenshots/generate-code-output.png)

The critical design decision: **the generator has no tool access.** It doesn't fetch data, run code, or browse the web. It works exclusively with the pre-filtered context handed to it. This keeps the prompt focused and reduces hallucination.

```typescript
export const generatorAgent = new Agent({
  id: "code-generator",
  name: "Code Generator",
  model: "groq/meta-llama/llama-4-scout-17b-16e-instruct",
  instructions: `You are an expert code generator. You receive:
1. A classified intent (what to build)
2. Gathered context (design tokens, components, patterns)

Your job is to generate production-ready code that:
- Matches the design system tokens exactly
- Follows the existing patterns and conventions
- Is fully typed (TypeScript)
- Includes proper accessibility attributes
- Handles loading states, error states, and edge cases

Rules:
- Do NOT include console.log statements
- Do NOT use 'any' type — use proper types everywhere`,
});
```

---

## Agent 4: The Code Verifier

**Job:** Quality gate — checks the generated code for issues before shipping.

The verifier runs the `verifyCode` tool on each generated file (static analysis for exports, type safety, accessibility, security) and then uses its own LLM judgment for things the tool can't catch: design system compliance, logical correctness, and architectural quality.

Output looks like this:

```json
{
  "overallScore": 80,
  "passed": false,
  "needsRevision": false,
  "toolResults": [
    {
      "filename": "LoginPage.tsx",
      "score": 90,
      "issues": [
        {
          "severity": "warning",
          "message": "No ARIA attributes found – check accessibility"
        }
      ]
    },
    {
      "filename": "AuthLayout.tsx",
      "score": 90,
      "issues": [
        {
          "severity": "warning",
          "message": "No ARIA attributes found – check accessibility"
        }
      ]
    }
  ],
  "summary": "Code is functional but needs accessibility improvements",
  "revisionInstructions": null
}
```

> 📸 **Screenshot: verify-code input** — Generated code passed to the verifier for quality checks
>
> ![verify-code input](./screenshots/verify-code-input.png)

> 📸 **Screenshot: verify-code output** — Quality scores and issue reports per file
>
> ![verify-code output](./screenshots/verify-code-output.png)

If `needsRevision` is `true` and there are critical errors, the pipeline can **loop back** to Agent 3 with specific fix instructions — creating an automated QA feedback loop (up to 2 revisions).

---

## The Mastra Workflow: Wiring It All Together

Here's where Mastra shines. The entire pipeline is defined as a **workflow** — a declarative chain of steps with typed inputs/outputs and automatic data mapping between steps:

```typescript
import { createWorkflow, createStep } from "@mastra/core/workflows";

export const codeGenerationPipeline = createWorkflow({
  id: "code-generation-pipeline",
  description: "Multi-agent code generation pipeline: Classify → Gather Context → Generate → Verify",
  inputSchema: classifyInputSchema,
  outputSchema: pipelineOutputSchema,
  steps: [classifyStep, gatherContextStep, generateCodeStep, verifyCodeStep],
})
  .then(classifyStep)
  .map({
    intent: { step: classifyStep, path: "." },
  })
  .then(gatherContextBridge)
  .then(gatherContextStep)
  .map({
    intent: { step: classifyStep, path: "." },
    context: { step: gatherContextStep, path: "." },
  })
  .then(generateBridge)
  .then(generateCodeStep)
  .map({
    generated: { step: generateCodeStep, path: "." },
    intent: { step: classifyStep, path: "." },
  })
  .then(verifyBridge)
  .then(verifyCodeStep)
  .then(assembleOutput)
  .commit();
```

Each `.map()` call is a **bridge** — it takes outputs from previous steps and reshapes them into the input schema that the next step expects. Mastra enforces type safety across the entire pipeline via Zod schemas.

The bridge steps are simple passthroughs:

```typescript
const gatherContextBridge = createStep({
  id: "gather-context-bridge",
  description: "Bridges classify output to gather context step",
  inputSchema: z.object({ intent: classifyOutputSchema }),
  outputSchema: classifyOutputSchema,
  execute: async ({ inputData }) => inputData.intent,
});
```

---

## The Preview App: Seeing Results Instantly

The pipeline doesn't just generate code — it writes the generated files to a Vite-powered React preview app and opens it in your browser automatically.

The final `assemble-output` step:
1. Writes all generated `.tsx` files to `preview/src/generated/`
2. Creates an `index.tsx` barrel file that exports the main component
3. Auto-opens `http://localhost:5173` where Vite hot-reloads the new code

The preview app is dead simple — it lazy-loads whatever component was last generated:

```typescript
const GeneratedComponent = lazy(() =>
  import('./generated/index.js').catch(() => ({
    default: () => (
      <div>
        <h2>No component generated yet</h2>
        <p>Run the pipeline first: <code>npm run demo</code></p>
      </div>
    ),
  }))
);
```

Within seconds of the pipeline completing, you see the generated login page rendered in your browser — with form fields, submit button, and proper layout.

> 📸 **Screenshot: Live preview** — The generated login page rendered in the browser at localhost:5173
>
> ![Live preview](./screenshots/preview-app.png)

---

## Running It with Mastra Studio

> 📸 **Screenshot: Workflows list** — The pipeline registered in Mastra Studio
>
> ![Workflows list](./screenshots/workflows-list.png)

> 📸 **Screenshot: Workflow graph (full view)** — All 8 steps of the pipeline visualized as a DAG
>
> ![Workflow graph full](./screenshots/workflow-graph-full.png)

> 📸 **Screenshot: Workflow graph (zoomed in)** — Detailed view of the first steps with the "Run" form
>
> ![Workflow graph zoomed](./screenshots/workflow-graph-zoomed.png)

One of the most powerful features of Mastra is **Mastra Studio** — a visual development UI that ships with the framework. Run `npm run dev` and you get:

- **Workflow Visualizer** — See all 8 steps of the pipeline laid out as a graph
- **Agent Inspector** — Browse all 4 agents, their models, and attached tools
- **Step-by-Step Execution** — Click into any step to see its exact input/output JSON
- **One-Click Runs** — Type a request, hit Run, and watch the pipeline execute

For example, typing *"I need login screen UI design using React"* in the workflow runner triggers the full pipeline. You can then click into each step to inspect:

- **classify-intent output:** The structured JSON classification
- **gather-context output:** Design tokens, patterns, and recommendations
- **generate-code output:** The complete set of generated files
- **verify-code output:** Quality scores and issue reports per file

> 📸 **Screenshot: assemble-output input** — Final assembled data before writing to preview app
>
> ![assemble-output input](./screenshots/assemble-output-input.png)

> 📸 **Screenshot: assemble-output output** — Complete pipeline result with intent, context, code, and verification
>
> ![assemble-output output](./screenshots/assemble-output-output.png)

This is invaluable for debugging. When the generator produces bad code, you can trace back to see if the classifier misunderstood the intent, or if the context gatherer missed relevant patterns.

---

## Why Multi-Agent Beats Single-Prompt

| Aspect | Single Mega-Prompt | Multi-Agent Pipeline |
|--------|-------------------|---------------------|
| **Cost** | ~$0.05 per run | ~$0.04 per run (cheaper models for simple tasks) |
| **Quality** | Medium — hallucinates tokens/APIs | High — each agent gets focused context |
| **Debuggability** | Black box | Step-by-step inspection |
| **Reliability** | One failure = total failure | Each agent is independently verifiable |
| **Extensibility** | Add to the mega-prompt? | Add a new agent to the pipeline |

The key insight: **use the cheapest model that can do the job.** The classifier doesn't need GPT-4 — it's doing simple JSON classification. The context gatherer doesn't need a powerful model — it's organizing data that tools already fetched. Only the generator needs serious reasoning power.

---

## Extending the Pipeline

This demo uses simulated tools, but the architecture is designed to connect to real systems:

**Real Design System Integration:**
- Replace `fetchDesignSystem` with calls to the **Figma API** for design tokens
- Connect to **Storybook** for live component specs
- Query your **internal component library** database

**Real Code Verification:**
- Run **ESLint** programmatically via its Node API
- Use the **TypeScript compiler API** for type checking
- Add **Playwright** for visual regression testing

**Additional Agents:**
- **Refactor Agent** — optimizes and cleans up generated code
- **Documentation Agent** — generates JSDoc comments and Storybook stories
- **Test Agent** — generates unit tests for each component

---

## Project Setup

Want to try it yourself? The full source is on GitHub.

```bash
# Clone and install
git clone <repo-url>
cd mastra-ai-v1
npm install

# Set your API key
cp .env.example .env
# Add your GROQ_API_KEY (or OPENAI_API_KEY / ANTHROPIC_API_KEY)

# Run the full experience
npm run dev
# This starts Mastra Studio on :4111 and the preview app on :5173

# Or run the CLI demo directly
npm run demo "I need a login page with email and password"
```

### Tech Stack
- **[Mastra AI](https://mastra.ai)** v1.13.2 — TypeScript-native agent framework
- **Groq** with Llama 4 Scout 17B — Fast LLM inference for all agents
- **Zod** — Runtime type validation between pipeline steps
- **Vite + React** — Live preview of generated components
- **Mastra Studio** — Visual workflow debugger

---

## Key Takeaways

1. **Decompose, don't mega-prompt.** Split complex AI tasks into focused agents with clear responsibilities.

2. **Match models to tasks.** Use fast/cheap models for classification and data organization. Reserve powerful models for generation.

3. **Eliminate hallucination through tool isolation.** Don't let the generator invent design tokens — fetch them deterministically and pass them in.

4. **Type everything.** Zod schemas between pipeline steps catch data shape issues before they cause silent failures downstream.

5. **Build feedback loops.** The Verifier → Generator revision loop catches quality issues automatically, reducing manual review.

6. **Make it observable.** Mastra Studio gives you step-by-step visibility into what each agent received and produced — essential for debugging multi-agent systems.

---

*The multi-agent pattern isn't just for code generation. Any complex AI task — content pipelines, data processing, customer support — benefits from decomposition into specialized, focused agents. Start with two agents. See the quality improvement. Then add more.*

---

**Stack:** Mastra AI · Groq · Llama 4 Scout · TypeScript · React · Vite · Zod

*If you found this useful, follow me for more practical AI engineering content.*
