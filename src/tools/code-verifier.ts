import { createTool } from "@mastra/core/tools";
import { z } from "zod";

/**
 * Verifies generated code for common issues.
 * In production, this could run ESLint, TypeScript compiler, or even execute tests.
 */
export const verifyCode = createTool({
  id: "verify-code",
  description: "Runs static checks on generated code and returns a quality report",
  inputSchema: z.object({
    code: z.string().describe("The generated code to verify"),
    language: z.string().default("tsx").describe("Programming language"),
  }),
  outputSchema: z.object({
    issues: z.array(
      z.object({
        severity: z.enum(["error", "warning", "info"]),
        message: z.string(),
        line: z.number().optional(),
      })
    ),
    score: z.number().min(0).max(100),
    passed: z.boolean(),
  }),
  execute: async (inputData) => {
    const issues: Array<{
      severity: "error" | "warning" | "info";
      message: string;
      line?: number;
    }> = [];
    const code = inputData.code;

    // Check for common issues
    if (!code.includes("export")) {
      issues.push({
        severity: "warning",
        message: "No export statement found — component may not be importable",
      });
    }

    if (code.includes("any")) {
      issues.push({
        severity: "warning",
        message: "Usage of 'any' type detected — prefer explicit types",
      });
    }

    if (!code.includes("aria-") && !code.includes("role=")) {
      issues.push({
        severity: "warning",
        message: "No ARIA attributes found — check accessibility",
      });
    }

    if (code.includes("console.log")) {
      issues.push({
        severity: "info",
        message: "console.log statement found — remove before production",
      });
    }

    if (code.includes("TODO") || code.includes("FIXME")) {
      issues.push({
        severity: "info",
        message: "TODO/FIXME comment found — address before shipping",
      });
    }

    // Check for basic React patterns
    if (
      inputData.language === "tsx" ||
      inputData.language === "jsx"
    ) {
      if (!code.includes("useState") && !code.includes("useReducer")) {
        if (code.includes("onChange") || code.includes("onSubmit")) {
          issues.push({
            severity: "warning",
            message:
              "Event handlers found but no state management — component may need useState/useReducer",
          });
        }
      }

      if (code.includes("<form") && !code.includes("onSubmit")) {
        issues.push({
          severity: "error",
          message: "Form element found without onSubmit handler",
        });
      }

      if (code.includes("<input") && !code.includes("label")) {
        issues.push({
          severity: "warning",
          message:
            "Input element without associated label — accessibility issue",
        });
      }
    }

    // Calculate score
    const errorCount = issues.filter((i) => i.severity === "error").length;
    const warningCount = issues.filter((i) => i.severity === "warning").length;
    const score = Math.max(0, 100 - errorCount * 25 - warningCount * 10);

    return {
      issues,
      score,
      passed: errorCount === 0 && score >= 60,
    };
  },
});
