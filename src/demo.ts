/**
 * Multi-Agent Code Generation Pipeline — Demo
 *
 * This demo runs the 4-agent pipeline directly (without the workflow engine)
 * to make it easy to see each agent's output step by step.
 *
 * Pipeline: Classifier → Context Gatherer → Generator → Verifier
 *
 * Usage:
 *   OPENAI_API_KEY=sk-... ANTHROPIC_API_KEY=sk-... npx tsx src/demo.ts
 */

import { classifierAgent } from "./agents/classifier.js";
import { contextGathererAgent } from "./agents/context-gatherer.js";
import { generatorAgent } from "./agents/generator.js";
import { verifierAgent } from "./agents/verifier.js";
import { fetchDesignSystem, fetchExistingPatterns, verifyCode } from "./tools/index.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { exec } from "node:child_process";
import {
  classifyOutputSchema,
  gatherContextOutputSchema,
  generateOutputSchema,
  verifyOutputSchema,
} from "./workflows/code-generation-pipeline.js";
import type { ZodType } from "zod";

/**
 * Extracts JSON from an LLM text response and validates it against a Zod schema.
 * Handles responses wrapped in markdown code fences.
 */
function parseJsonResponse<T>(text: string, schema: ZodType<T>): T {
  const cleaned = text.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim();
  const parsed = JSON.parse(cleaned);
  return schema.parse(parsed);
}

// ─── Configuration ──────────────────────────────────────────────────

const USER_REQUEST =
  process.argv[2] ||
  "Create a login page that matches our design system with email and password fields, a remember me checkbox, and a forgot password link";

const MAX_REVISION_LOOPS = 2;

// ─── Helpers ────────────────────────────────────────────────────────

function divider(title: string) {
  console.log(`\n${"═".repeat(60)}`);
  console.log(`  ${title}`);
  console.log(`${"═".repeat(60)}\n`);
}

function printJSON(data: unknown) {
  console.log(JSON.stringify(data, null, 2));
}

// ─── Pipeline Execution ─────────────────────────────────────────────

async function runPipeline() {
  console.log("\n🚀 Multi-Agent Code Generation Pipeline");
  console.log(`   Request: "${USER_REQUEST}"\n`);

  // ── Step 1: Classify Intent ──
  divider("STEP 1 — Intent Classifier (Groq)");
  console.log("Classifying user intent...");

  const classifyResult = await classifierAgent.generate(
    `Classify this user request:\n\n"${USER_REQUEST}"`
  );
  const intent = parseJsonResponse(classifyResult.text, classifyOutputSchema);

  console.log("✅ Intent classified:");
  printJSON(intent);

  // ── Step 2: Gather Context ──
  divider("STEP 2 — Context Gatherer (Groq + Tools)");
  console.log("Gathering design system context...");

  // Call tools directly
  const designSystem = await fetchDesignSystem.execute!({ projectId: "default", componentType: intent.componentType || undefined }, {} as any);
  const patterns = await fetchExistingPatterns.execute!({ patternType: intent.componentType || intent.intent }, {} as any);

  const contextPrompt = `Organize this data for the code generator.

## Classified Intent
${JSON.stringify(intent, null, 2)}

## Design System Data
${JSON.stringify(designSystem, null, 2)}

## Existing Patterns
${JSON.stringify(patterns, null, 2)}`;
  const contextResult = await contextGathererAgent.generate(contextPrompt);
  const context = parseJsonResponse(contextResult.text, gatherContextOutputSchema);

  console.log("✅ Context gathered:");
  console.log(`   Design tokens: ${Object.keys(context.designTokens).length}`);
  console.log(`   Components: ${context.availableComponents.length}`);
  console.log(`   Patterns: ${context.existingPatterns.length}`);
  console.log(`   Recommendations: ${context.recommendations.length}`);
  context.recommendations.forEach((r: string) => console.log(`     • ${r}`));

  // ── Step 3 & 4: Generate + Verify (with revision loop) ──
  let generated: typeof generateOutputSchema._type;
  let verification: typeof verifyOutputSchema._type;
  let revisionCount = 0;

  // First generation
  divider("STEP 3 — Code Generator (Groq)");
  console.log("Generating code...");

  const genPrompt = `Generate production-ready code for this request.

## Classified Intent
${JSON.stringify(intent, null, 2)}

## Gathered Context (Design System & Patterns)
${JSON.stringify(context, null, 2)}

Generate a complete implementation following the design system tokens and existing patterns.`;

  const genResult = await generatorAgent.generate(genPrompt);
  generated = parseJsonResponse(genResult.text, generateOutputSchema);

  console.log("✅ Code generated:");
  generated.files.forEach((f) =>
    console.log(`   📄 ${f.filename} (${f.language}) — ${f.description}`)
  );
  console.log(`   Dependencies: ${generated.dependencies.join(", ")}`);

  // Verify + revision loop
  do {
    divider(
      `STEP 4 — Code Verifier (Groq)${revisionCount > 0 ? ` [Revision ${revisionCount}]` : ""}`
    );
    console.log("Verifying generated code...");

    // Run verifyCode tool on each file
    const toolResults = await Promise.all(
      generated.files.map(async (file) => {
        const result = await verifyCode.execute!({ code: file.code, language: file.language }, {} as any);
        return { filename: file.filename, ...result };
      })
    );

    const verifyPrompt = `Verify this generated code against the original intent.

## Original Intent
${JSON.stringify(intent, null, 2)}

## Generated Code
${JSON.stringify(generated, null, 2)}

## Static Analysis Results
${JSON.stringify(toolResults, null, 2)}

Review the static analysis results and provide your comprehensive assessment.`;

    const verifyResult = await verifierAgent.generate(verifyPrompt);
    verification = parseJsonResponse(verifyResult.text, verifyOutputSchema);

    console.log(`\n📊 Verification Results:`);
    console.log(`   Overall Score: ${verification.overallScore}/100`);
    console.log(`   Passed: ${verification.passed ? "✅ Yes" : "❌ No"}`);
    console.log(
      `   Needs Revision: ${verification.needsRevision ? "⚠️ Yes" : "✅ No"}`
    );
    console.log(`   Summary: ${verification.summary}`);

    if (verification.toolResults.length > 0) {
      console.log("\n   Tool Results:");
      verification.toolResults.forEach((tr) =>
        console.log(`     ${tr.filename}: ${tr.score}/100 (${tr.issues.length} issues)`)
      );
    }

    if (verification.additionalIssues.length > 0) {
      console.log("\n   Additional Issues:");
      verification.additionalIssues.forEach((i) =>
        console.log(`     [${i.severity}] ${i.filename}: ${i.message}`)
      );
    }

    // Revision loop: if verifier says code needs revision and we haven't exceeded max loops
    if (verification.needsRevision && revisionCount < MAX_REVISION_LOOPS) {
      revisionCount++;
      divider(`REVISION ${revisionCount} — Re-generating with feedback`);
      console.log(
        `Revision instructions: ${verification.revisionInstructions}`
      );

      const revisionPrompt = `Revise the previously generated code based on the verifier's feedback.

## Original Intent
${JSON.stringify(intent, null, 2)}

## Gathered Context
${JSON.stringify(context, null, 2)}

## Previous Code (needs revision)
${JSON.stringify(generated, null, 2)}

## Revision Instructions
${verification.revisionInstructions}

Fix the identified issues and regenerate all files.`;

      const revisionResult = await generatorAgent.generate(revisionPrompt);
      generated = parseJsonResponse(revisionResult.text, generateOutputSchema);

      console.log("✅ Revised code generated:");
      generated.files.forEach((f) =>
        console.log(`   📄 ${f.filename} (${f.language}) — ${f.description}`)
      );
    } else {
      break;
    }
  } while (revisionCount <= MAX_REVISION_LOOPS);

  // ── Final Output ──
  divider("FINAL OUTPUT");

  console.log("📁 Generated Files:\n");
  for (const file of generated.files) {
    console.log(`── ${file.filename} ──`);
    console.log(file.code);
    console.log("");
  }

  console.log("📦 Dependencies:", generated.dependencies.join(", "));
  console.log("\n📋 Usage Example:");
  console.log(generated.usageExample);

  // ── Save to Preview App ──
  divider("SAVING TO PREVIEW APP");
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const previewDir = path.resolve(__dirname, "../preview/src/generated");
  fs.mkdirSync(previewDir, { recursive: true });

  // Build a set of generated filenames (without extensions) for import rewriting
  const generatedNames = new Set(
    generated.files.map((f) => f.filename.replace(/\.(tsx|ts|css)$/, ""))
  );

  // Save each generated file
  for (const file of generated.files) {
    let code = file.code;
    // Rewrite barrel imports like `from './components'` to individual sibling imports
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
    );    // Remove imports from relative modules that don't exist as generated siblings
    code = code.replace(
      /^import\s+.*\s+from\s+['"]\.\/(?!AuthLayout|FormField|SubmitButton|LoginPage)([^'"]+)['"];?\s*$/gm,
      (line, mod: string) => {
        const modName = mod.replace(/\.(tsx?|js)$/, "");
        if (!generatedNames.has(modName)) {
          return `// [removed] ${line.trim()} — module not found`;
        }
        return line;
      }
    );    const filePath = path.join(previewDir, file.filename);
    fs.writeFileSync(filePath, code, "utf-8");
    console.log(`   💾 Saved: preview/src/generated/${file.filename}`);
  }

  // Create index.tsx that exports the main component
  const mainFile = generated.files.find(f => f.language === "tsx") || generated.files[0];
  const componentName = mainFile.filename.replace(/\.(tsx|ts|css)$/, "");
  const indexContent = `// Auto-generated by Mastra AI Pipeline
export { default } from "./${componentName}.js";
`;
  fs.writeFileSync(path.join(previewDir, "index.tsx"), indexContent, "utf-8");
  console.log(`   💾 Saved: preview/src/generated/index.tsx`);
  console.log(`\n   🌐 Opening preview in browser...`);

  // Auto-open preview in browser
  exec("open http://localhost:5173");

  console.log(`\n✅ Pipeline complete! Score: ${verification!.overallScore}/100`);
  if (revisionCount > 0) {
    console.log(`   (${revisionCount} revision${revisionCount > 1 ? "s" : ""} applied)`);
  }
}

// ─── Run ────────────────────────────────────────────────────────────

runPipeline().catch((err) => {
  console.error("❌ Pipeline failed:", err);
  process.exit(1);
});
