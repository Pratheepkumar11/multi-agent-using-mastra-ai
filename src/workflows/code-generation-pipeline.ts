import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { exec } from "node:child_process";
import { classifierAgent } from "../agents/classifier.js";
import { contextGathererAgent } from "../agents/context-gatherer.js";
import { generatorAgent } from "../agents/generator.js";
import { verifierAgent } from "../agents/verifier.js";
import { fetchDesignSystem, fetchExistingPatterns, verifyCode } from "../tools/index.js";
import type { ZodType } from "zod";

/**
 * Extracts JSON from an LLM text response and validates it against a Zod schema.
 * Handles responses wrapped in markdown code fences.
 */
function parseJsonResponse<T>(text: string, schema: ZodType<T>): T {
  // Strip markdown code fences if present
  const cleaned = text.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim();
  const parsed = JSON.parse(cleaned);
  return schema.parse(parsed);
}

// ─── Step Schemas ───────────────────────────────────────────────────

const classifyInputSchema = z.object({
  userRequest: z.string().describe("The raw user request to classify"),
});

const classifyOutputSchema = z.object({
  intent: z.enum([
    "generate-component",
    "modify-component",
    "fix-bug",
    "explain-code",
    "other",
  ]),
  componentType: z.string().nullable(),
  framework: z.enum(["react", "vue", "svelte", "html"]).nullable(),
  designSystemRequired: z.boolean(),
  complexity: z.enum(["simple", "moderate", "complex"]),
  keyRequirements: z.array(z.string()),
});

const gatherContextOutputSchema = z.object({
  designTokens: z.record(z.string()),
  availableComponents: z.array(
    z.object({
      name: z.string(),
      props: z.array(z.string()),
      variants: z.array(z.string()),
    })
  ),
  existingPatterns: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      techStack: z.string(),
      codeSnippet: z.string(),
    })
  ),
  recommendations: z.array(z.string()),
});

const generatedFileSchema = z.object({
  filename: z.string(),
  language: z.enum(["tsx", "ts", "css"]),
  code: z.string(),
  description: z.string(),
});

const generateOutputSchema = z.object({
  files: z.array(generatedFileSchema),
  dependencies: z.array(z.string()),
  usageExample: z.string(),
});

const verifyOutputSchema = z.object({
  overallScore: z.number(),
  passed: z.boolean(),
  needsRevision: z.boolean(),
  toolResults: z.array(
    z.object({
      filename: z.string(),
      score: z.number(),
      issues: z.array(
        z.object({ severity: z.string(), message: z.string() })
      ),
    })
  ),
  additionalIssues: z.array(
    z.object({
      severity: z.enum(["error", "warning", "info"]),
      message: z.string(),
      filename: z.string(),
    })
  ),
  summary: z.string(),
  revisionInstructions: z.string().nullable(),
});

// ─── Step 1: Classify Intent ────────────────────────────────────────

const classifyStep = createStep({
  id: "classify-intent",
  description: "Classifies the user request into a structured intent",
  inputSchema: classifyInputSchema,
  outputSchema: classifyOutputSchema,
  execute: async ({ inputData }) => {
    const result = await classifierAgent.generate(
      `Classify this user request:\n\n"${inputData.userRequest}"`
    );

    return parseJsonResponse(result.text, classifyOutputSchema);
  },
});

// ─── Step 2: Gather Context ─────────────────────────────────────────

const gatherContextStep = createStep({
  id: "gather-context",
  description:
    "Fetches design system and patterns via tools, then uses agent to organize context",
  inputSchema: classifyOutputSchema,
  outputSchema: gatherContextOutputSchema,
  execute: async ({ inputData }) => {
    // Call tools directly
    const designSystem = await fetchDesignSystem.execute!({ projectId: "default", componentType: inputData.componentType || undefined }, {} as any);
    const patterns = await fetchExistingPatterns.execute!({ patternType: inputData.componentType || inputData.intent }, {} as any);

    const prompt = `Organize this data for the code generator.

## Classified Intent
${JSON.stringify(inputData, null, 2)}

## Design System Data
${JSON.stringify(designSystem, null, 2)}

## Existing Patterns
${JSON.stringify(patterns, null, 2)}`;

    const result = await contextGathererAgent.generate(prompt);

    return parseJsonResponse(result.text, gatherContextOutputSchema);
  },
});

// ─── Step 3: Generate Code ──────────────────────────────────────────

const generateCodeInputSchema = z.object({
  intent: classifyOutputSchema,
  context: gatherContextOutputSchema,
});

const generateCodeStep = createStep({
  id: "generate-code",
  description:
    "Generates production-ready code using the classified intent and gathered context",
  inputSchema: generateCodeInputSchema,
  outputSchema: generateOutputSchema,
  execute: async ({ inputData }) => {
    const prompt = `Generate production-ready code for this request.

## Classified Intent
${JSON.stringify(inputData.intent, null, 2)}

## Gathered Context (Design System & Patterns)
${JSON.stringify(inputData.context, null, 2)}

Generate a complete implementation following the design system tokens and existing patterns.`;

    const result = await generatorAgent.generate(prompt);

    return parseJsonResponse(result.text, generateOutputSchema);
  },
});

// ─── Step 4: Verify Code ────────────────────────────────────────────

const verifyCodeInputSchema = z.object({
  generated: generateOutputSchema,
  intent: classifyOutputSchema,
});

const verifyCodeStep = createStep({
  id: "verify-code",
  description:
    "Runs static checks on generated code, then uses agent for comprehensive review",
  inputSchema: verifyCodeInputSchema,
  outputSchema: verifyOutputSchema,
  execute: async ({ inputData }) => {
    // Run verifyCode tool on each file
    const toolResults = await Promise.all(
      inputData.generated.files.map(async (file) => {
        const result = await verifyCode.execute!({ code: file.code, language: file.language }, {} as any);
        return { filename: file.filename, ...result };
      })
    );

    const prompt = `Verify this generated code against the original intent.

## Original Intent
${JSON.stringify(inputData.intent, null, 2)}

## Generated Code
${JSON.stringify(inputData.generated, null, 2)}

## Static Analysis Results
${JSON.stringify(toolResults, null, 2)}

Review the static analysis results and provide your comprehensive assessment.`;

    const result = await verifierAgent.generate(prompt);

    return parseJsonResponse(result.text, verifyOutputSchema);
  },
});

// ─── Pipeline Output ────────────────────────────────────────────────

const pipelineOutputSchema = z.object({
  intent: classifyOutputSchema,
  context: gatherContextOutputSchema,
  generated: generateOutputSchema,
  verification: verifyOutputSchema,
});

// ─── Workflow (Sequential Pipeline) ─────────────────────────────────

export const codeGenerationPipeline = createWorkflow({
  id: "code-generation-pipeline",
  description:
    "Multi-agent code generation pipeline: Classify → Gather Context → Generate → Verify",
  inputSchema: classifyInputSchema,
  outputSchema: pipelineOutputSchema,
  steps: [classifyStep, gatherContextStep, generateCodeStep, verifyCodeStep],
})
  .then(classifyStep)
  .map({
    intent: { step: classifyStep, path: "." },
    componentType: { step: classifyStep, path: "componentType" },
  })
  .then(
    createStep({
      id: "gather-context-bridge",
      description: "Bridges classify output to gather context step",
      inputSchema: z.object({
        intent: classifyOutputSchema,
        componentType: z.string().nullable(),
      }),
      outputSchema: classifyOutputSchema,
      execute: async ({ inputData }) => inputData.intent,
    })
  )
  .then(gatherContextStep)
  .map({
    intent: { step: classifyStep, path: "." },
    context: { step: gatherContextStep, path: "." },
  })
  .then(
    createStep({
      id: "generate-bridge",
      description: "Packages intent and context for the generator",
      inputSchema: z.object({
        intent: classifyOutputSchema,
        context: gatherContextOutputSchema,
      }),
      outputSchema: generateCodeInputSchema,
      execute: async ({ inputData }) => inputData,
    })
  )
  .then(generateCodeStep)
  .map({
    generated: { step: generateCodeStep, path: "." },
    intent: { step: classifyStep, path: "." },
  })
  .then(
    createStep({
      id: "verify-bridge",
      description: "Packages generated code and intent for the verifier",
      inputSchema: z.object({
        generated: generateOutputSchema,
        intent: classifyOutputSchema,
      }),
      outputSchema: verifyCodeInputSchema,
      execute: async ({ inputData }) => inputData,
    })
  )
  .then(verifyCodeStep)
  .map({
    intent: { step: classifyStep, path: "." },
    context: { step: gatherContextStep, path: "." },
    generated: { step: generateCodeStep, path: "." },
    verification: { step: verifyCodeStep, path: "." },
  })
  .then(
    createStep({
      id: "assemble-output",
      description: "Assembles the final pipeline output and saves generated files to preview app",
      inputSchema: pipelineOutputSchema,
      outputSchema: pipelineOutputSchema,
      execute: async ({ inputData }) => {
        // Save generated files to preview app
        const __dirname = path.dirname(fileURLToPath(import.meta.url));
        const previewDir = path.resolve(__dirname, "../../preview/src/generated");
        fs.mkdirSync(previewDir, { recursive: true });

        // Build a set of generated filenames (without extensions) for import rewriting
        const generatedNames = new Set(
          inputData.generated.files.map((f) => f.filename.replace(/\.(tsx|ts|css)$/, ""))
        );

        for (const file of inputData.generated.files) {
          let code = file.code;
          // Rewrite barrel imports like `from './components'` to individual sibling imports
          // when all files are in the same flat directory
          code = code.replace(
            /import\s+\{([^}]+)\}\s+from\s+['"]\.\/components['"]/g,
            (_match, names: string) => {
              const imports = names.split(",").map((n: string) => n.trim()).filter(Boolean);
              return imports
                .map((name: string) => {
                  const target = generatedNames.has(name) ? `./${name}` : `./components/${name}`;
                  return `import ${name} from '${target}'`;
                })
                .join(";\n");
            }
          );          // Remove imports from relative modules that don't exist as generated siblings
          // (e.g. './api', './utils', './hooks') — these are hallucinated by the LLM
          code = code.replace(
            /^import\s+.*\s+from\s+['"]\.\/(?!AuthLayout|FormField|SubmitButton|LoginPage)([^'"]+)['"];?\s*$/gm,
            (line, mod: string) => {
              const modName = mod.replace(/\.(tsx?|js)$/, "");
              if (!generatedNames.has(modName)) {
                return `// [removed] ${line.trim()} — module not found`;
              }
              return line;
            }
          );          const filePath = path.join(previewDir, file.filename);
          fs.writeFileSync(filePath, code, "utf-8");
        }

        // Create index.tsx that exports the main component
        const mainFile = inputData.generated.files.find((f: { language: string }) => f.language === "tsx") || inputData.generated.files[0];
        const componentName = mainFile.filename.replace(/\.(tsx|ts|css)$/, "");
        const indexContent = `// Auto-generated by Mastra AI Pipeline\nexport { default } from "./${componentName}.js";\n`;
        fs.writeFileSync(path.join(previewDir, "index.tsx"), indexContent, "utf-8");

        // Auto-open preview in browser
        exec("open http://localhost:5173");

        return inputData;
      },
    })
  )
  .commit();

// Export schemas for external use
export {
  classifyInputSchema,
  classifyOutputSchema,
  gatherContextOutputSchema,
  generateOutputSchema,
  verifyOutputSchema,
  pipelineOutputSchema,
};
