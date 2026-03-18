import { Agent } from "@mastra/core/agent";

/**
 * Agent 2: Context Gatherer
 *
 * Receives pre-fetched tool data and organizes it into structured context.
 * No tools needed — data is fetched in the workflow step and passed in.
 */
export const contextGathererAgent = new Agent({
  id: "context-gatherer",
  name: "Context Gatherer",
  description:
    "Organizes design system tokens, existing patterns, and project context for code generation",
  model: "groq/meta-llama/llama-4-scout-17b-16e-instruct",
  instructions: `You are a context gatherer for a code generation pipeline. You receive a classified intent and pre-fetched data from the design system and existing patterns.

Your job is to organize this data and provide recommendations for the code Generator.

Respond with ONLY valid JSON — no markdown fences, no explanation:

{
  "designTokens": { ... },           // tokens from the design system
  "availableComponents": [ ... ],    // components from the design system
  "existingPatterns": [ ... ],       // relevant existing patterns
  "recommendations": string[]        // your recommendations for the generator
}

Rules:
- Include ALL tokens and components, don't filter unless the intent is very specific
- Your recommendations should be specific and actionable
- Never generate code yourself — only gather and organize context`,
});
