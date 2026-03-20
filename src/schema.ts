import { z } from "zod";

export const FounderSchema = z.object({
  name: z.string().describe("Founder's full name"),
  role: z.string().optional().describe("Founder's role (CEO, CTO, etc.)"),
});

export const StartupSchema = z.object({
  name: z.string().describe("Name of the startup"),
  tagline: z.string().optional().describe("One-line description of what the startup did"),
  category: z.string().optional().describe("Industry category (e.g., Entertainment, Fintech, Health)"),
  country: z.string().optional().describe("Country where the startup was based"),
  foundedYear: z.number().optional().describe("Year the startup was founded"),
  closedYear: z.number().optional().describe("Year the startup shut down or failed"),
  causeOfFailure: z.string().optional().describe("Primary cause of failure (e.g., No Market Need, Ran Out of Cash)"),
  outcome: z.string().optional().describe("What happened (Shut Down, Acquired, Pivoted, etc.)"),
  founders: z.array(FounderSchema).optional().describe("List of founders"),
  fundingRaised: z.string().optional().describe("Total funding raised (e.g., '$1.8B', '$50M')"),
  employeeCount: z.string().optional().describe("Approximate employee count or range"),
  summary: z.string().optional().describe("1-2 sentence summary of what the startup did and why it failed"),
});

// Pre-convert to JSON Schema for Firecrawl (avoids Zod v3/v4 compat issues)
export const StartupJsonSchema = z.toJSONSchema(StartupSchema) as Record<string, unknown>;

export type StartupData = z.infer<typeof StartupSchema>;
export type Founder = z.infer<typeof FounderSchema>;
