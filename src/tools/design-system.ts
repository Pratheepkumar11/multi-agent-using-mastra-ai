import { createTool } from "@mastra/core/tools";
import { z } from "zod";

/**
 * Simulates fetching a design system's component library.
 * In production, this would query a Figma API, Storybook, or internal design DB.
 */
export const fetchDesignSystem = createTool({
  id: "fetch-design-system",
  description:
    "Fetches the design system tokens and component specs for the current project",
  inputSchema: z.object({
    projectId: z.string().describe("The project identifier"),
    componentType: z
      .string()
      .optional()
      .describe("Specific component type to fetch, e.g. 'form', 'button'"),
  }),
  outputSchema: z.object({
    tokens: z.record(z.string()),
    components: z.array(
      z.object({
        name: z.string(),
        props: z.array(z.string()),
        variants: z.array(z.string()),
      })
    ),
  }),
  execute: async (inputData) => {
    // Simulated design system data
    const tokens: Record<string, string> = {
      "color-primary": "#2563eb",
      "color-primary-hover": "#1d4ed8",
      "color-error": "#dc2626",
      "color-success": "#16a34a",
      "color-bg": "#ffffff",
      "color-surface": "#f8fafc",
      "color-text": "#0f172a",
      "color-text-muted": "#64748b",
      "radius-sm": "0.375rem",
      "radius-md": "0.5rem",
      "radius-lg": "0.75rem",
      "spacing-xs": "0.25rem",
      "spacing-sm": "0.5rem",
      "spacing-md": "1rem",
      "spacing-lg": "1.5rem",
      "font-sans": "'Inter', system-ui, sans-serif",
      "font-mono": "'JetBrains Mono', monospace",
    };

    const allComponents = [
      {
        name: "Button",
        props: ["variant", "size", "disabled", "loading", "onClick", "children"],
        variants: ["primary", "secondary", "ghost", "destructive"],
      },
      {
        name: "Input",
        props: ["type", "placeholder", "value", "onChange", "error", "label", "disabled"],
        variants: ["default", "error", "success"],
      },
      {
        name: "Card",
        props: ["padding", "shadow", "children"],
        variants: ["default", "elevated", "outlined"],
      },
      {
        name: "Form",
        props: ["onSubmit", "children", "className"],
        variants: ["default", "inline"],
      },
      {
        name: "Label",
        props: ["htmlFor", "children", "required"],
        variants: ["default", "error"],
      },
    ];

    const components = inputData.componentType
      ? allComponents.filter(
          (c) =>
            c.name.toLowerCase().includes(inputData.componentType!.toLowerCase())
        )
      : allComponents;

    return { tokens, components };
  },
});

/**
 * Simulates fetching existing page patterns/templates.
 */
export const fetchExistingPatterns = createTool({
  id: "fetch-existing-patterns",
  description:
    "Fetches existing UI patterns and page templates used in the project",
  inputSchema: z.object({
    patternType: z
      .string()
      .describe("The type of pattern to look up, e.g. 'login', 'dashboard', 'form'"),
  }),
  outputSchema: z.object({
    patterns: z.array(
      z.object({
        name: z.string(),
        description: z.string(),
        techStack: z.string(),
        codeSnippet: z.string(),
      })
    ),
  }),
  execute: async (inputData) => {
    const allPatterns = [
      {
        name: "AuthLayout",
        description:
          "Centered card layout for authentication pages (login, register, forgot-password)",
        techStack: "React + Tailwind CSS",
        codeSnippet: `<div className="min-h-screen flex items-center justify-center bg-surface">
  <Card className="w-full max-w-md p-lg">
    {children}
  </Card>
</div>`,
      },
      {
        name: "FormField",
        description: "Standard form field with label, input, and error message",
        techStack: "React + Tailwind CSS",
        codeSnippet: `<div className="space-y-spacing-xs">
  <Label htmlFor={id} required={required}>{label}</Label>
  <Input id={id} type={type} placeholder={placeholder} error={error} />
  {error && <p className="text-sm text-error">{error}</p>}
</div>`,
      },
      {
        name: "SubmitButton",
        description: "Form submit button with loading state",
        techStack: "React + Tailwind CSS",
        codeSnippet: `<Button type="submit" variant="primary" loading={isSubmitting} disabled={isSubmitting}>
  {isSubmitting ? 'Loading...' : label}
</Button>`,
      },
    ];

    const filtered = allPatterns.filter(
      (p) =>
        p.name.toLowerCase().includes(inputData.patternType.toLowerCase()) ||
        p.description.toLowerCase().includes(inputData.patternType.toLowerCase())
    );

    return { patterns: filtered.length > 0 ? filtered : allPatterns };
  },
});
