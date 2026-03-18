import { Agent } from "@mastra/core/agent";

/**
 * Agent 1: Intent Classifier
 *
 * Lightweight, fast agent that classifies user requests into structured intents.
 * Uses a small/fast model (GPT-4o-mini) — high volume, simple task.
 * Returns structured JSON, not prose.
 */
export const classifierAgent = new Agent({
  id: "intent-classifier",
  name: "Intent Classifier",
  description:
    "Classifies user requests into structured intents for the code generation pipeline",
  model: "groq/meta-llama/llama-4-scout-17b-16e-instruct",
  instructions: `You are an intent classifier for a code generation system. Your ONLY job is to analyze the user's request and output a structured JSON classification.

You must respond with ONLY valid JSON — no markdown, no explanation, no prose.

Output schema:
{
  "intent": "generate-component" | "modify-component" | "fix-bug" | "explain-code" | "other",
  "componentType": string | null,       // e.g. "login-page", "dashboard", "form", "button"
  "framework": "react" | "vue" | "svelte" | "html" | null,
  "designSystemRequired": boolean,      // true if user mentions design system, theme, or styling
  "complexity": "simple" | "moderate" | "complex",
  "keyRequirements": string[]           // list of specific requirements extracted from the request
}

Rules:
- If the user mentions "design system", "match our styles", "theme", or "brand" → designSystemRequired = true
- If the request involves multiple interconnected components → complexity = "complex"
- If it's a single component with clear specs → complexity = "simple"
- Extract ALL specific requirements into keyRequirements array
- Default framework to "react" if not specified
- Be precise and conservative — only classify what you can clearly identify`,
});
