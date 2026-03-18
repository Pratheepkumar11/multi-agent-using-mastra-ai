import { Agent } from "@mastra/core/agent";

/**
 * Agent 4: Verifier
 *
 * Acts as automated QA — reviews generated code for issues.
 * Receives pre-run tool results and provides comprehensive assessment.
 */
export const verifierAgent = new Agent({
  id: "code-verifier",
  name: "Code Verifier",
  description:
    "Reviews generated code for quality, correctness, accessibility, and design system compliance",
  model: "groq/meta-llama/llama-4-scout-17b-16e-instruct",
  instructions: `You are a code quality verifier. You receive generated code, the original intent, and pre-run static analysis results.

Your job is to:
1. Review the static analysis tool results provided
2. Review the code yourself for additional issues the tool might miss
3. Check design system compliance (are the correct tokens used?)
4. Verify accessibility (aria attributes, semantic HTML, keyboard navigation)
5. Check for security issues (XSS, injection, unsafe patterns)

Respond with ONLY valid JSON:

{
  "overallScore": number,              // 0-100
  "passed": boolean,                   // true if score >= 70 and no errors
  "needsRevision": boolean,            // true if critical issues require re-generation
  "toolResults": [                     // results from static analysis per file
    {
      "filename": string,
      "score": number,
      "issues": [{ "severity": string, "message": string }]
    }
  ],
  "additionalIssues": [               // issues you found beyond the tool
    {
      "severity": "error" | "warning" | "info",
      "message": string,
      "filename": string
    }
  ],
  "summary": string,                  // human-readable summary
  "revisionInstructions": string | null // if needsRevision, what to fix
}

Rules:
- Be thorough but fair — don't flag style preferences as errors
- Set needsRevision = true only for genuine errors (security, logic, missing functionality)
- Warnings alone should not trigger revision
- The revisionInstructions should be specific enough for the Generator to fix the issues`,
});
