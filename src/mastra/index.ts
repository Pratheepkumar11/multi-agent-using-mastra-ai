import { Mastra } from "@mastra/core";
import {
  classifierAgent,
  contextGathererAgent,
  generatorAgent,
  verifierAgent,
} from "../agents/index.js";
import { codeGenerationPipeline } from "../workflows/index.js";

/**
 * Central Mastra instance — registers all agents and workflows.
 */
export const mastra = new Mastra({
  agents: {
    classifierAgent,
    contextGathererAgent,
    generatorAgent,
    verifierAgent,
  },
  workflows: {
    codeGenerationPipeline,
  },
});

export default mastra;
