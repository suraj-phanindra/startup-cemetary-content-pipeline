import * as fs from "fs/promises";
import * as path from "path";
import YAML from "yaml";
import type { TransformedStartup } from "./transformer.js";

const OUTPUT_DIR = path.resolve("output/startups");
const INDEX_PATH = path.resolve("output/startups-index.json");
const ERRORS_PATH = path.resolve("output/scrape-errors.json");

export async function ensureOutputDirs(): Promise<void> {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
}

export async function writeStartupMarkdown(
  startup: TransformedStartup
): Promise<string> {
  const frontmatter: Record<string, unknown> = {
    name: startup.data.name,
    slug: startup.slug,
    ...(startup.data.tagline && { tagline: startup.data.tagline }),
    ...(startup.data.category && { category: startup.data.category }),
    ...(startup.data.country && { country: startup.data.country }),
    ...(startup.data.foundedYear && { foundedYear: startup.data.foundedYear }),
    ...(startup.data.closedYear && { closedYear: startup.data.closedYear }),
    ...(startup.data.causeOfFailure && { causeOfFailure: startup.data.causeOfFailure }),
    ...(startup.data.outcome && { outcome: startup.data.outcome }),
    ...(startup.data.founders?.length && { founders: startup.data.founders }),
    ...(startup.data.fundingRaised && { fundingRaised: startup.data.fundingRaised }),
    ...(startup.data.employeeCount && { employeeCount: startup.data.employeeCount }),
    ...(startup.data.summary && { summary: startup.data.summary }),
    sourceUrl: startup.sourceUrl,
    scrapedAt: new Date().toISOString().split("T")[0],
  };

  const yamlStr = YAML.stringify(frontmatter, { lineWidth: 120 });
  const content = `---\n${yamlStr}---\n\n${startup.narrative}\n`;

  const filePath = path.join(OUTPUT_DIR, `${startup.slug}.md`);
  await fs.writeFile(filePath, content, "utf-8");

  return filePath;
}

interface IndexEntry {
  name: string;
  slug: string;
  category?: string;
  country?: string;
  foundedYear?: number;
  closedYear?: number;
  causeOfFailure?: string;
  outcome?: string;
  fundingRaised?: string;
  summary?: string;
  filePath: string;
}

interface IndexFile {
  generatedAt: string;
  totalStartups: number;
  facets: {
    categories: Record<string, number>;
    countries: Record<string, number>;
    failureCauses: Record<string, number>;
    outcomes: Record<string, number>;
  };
  startups: IndexEntry[];
}

function buildFacets(entries: IndexEntry[]): IndexFile["facets"] {
  const categories: Record<string, number> = {};
  const countries: Record<string, number> = {};
  const failureCauses: Record<string, number> = {};
  const outcomes: Record<string, number> = {};

  for (const e of entries) {
    if (e.category) categories[e.category] = (categories[e.category] ?? 0) + 1;
    if (e.country) countries[e.country] = (countries[e.country] ?? 0) + 1;
    if (e.causeOfFailure) failureCauses[e.causeOfFailure] = (failureCauses[e.causeOfFailure] ?? 0) + 1;
    if (e.outcome) outcomes[e.outcome] = (outcomes[e.outcome] ?? 0) + 1;
  }

  return { categories, countries, failureCauses, outcomes };
}

export async function writeIndex(
  startups: TransformedStartup[]
): Promise<void> {
  const entries: IndexEntry[] = startups.map((s) => ({
    name: s.data.name,
    slug: s.slug,
    category: s.data.category,
    country: s.data.country,
    foundedYear: s.data.foundedYear,
    closedYear: s.data.closedYear,
    causeOfFailure: s.data.causeOfFailure,
    outcome: s.data.outcome,
    fundingRaised: s.data.fundingRaised,
    summary: s.data.summary,
    filePath: `startups/${s.slug}.md`,
  }));

  const index: IndexFile = {
    generatedAt: new Date().toISOString(),
    totalStartups: entries.length,
    facets: buildFacets(entries),
    startups: entries.sort((a, b) => a.name.localeCompare(b.name)),
  };

  await fs.writeFile(INDEX_PATH, JSON.stringify(index, null, 2), "utf-8");
  console.log(`Index written: ${INDEX_PATH} (${entries.length} startups)`);
}

export async function writeErrors(
  errors: Array<{ url: string; error: string }>
): Promise<void> {
  if (errors.length === 0) return;

  await fs.writeFile(
    ERRORS_PATH,
    JSON.stringify({ errors, count: errors.length }, null, 2),
    "utf-8"
  );
  console.log(`Errors written: ${ERRORS_PATH} (${errors.length} errors)`);
}

export async function readErrors(): Promise<Array<{ url: string; error: string }>> {
  try {
    const raw = await fs.readFile(ERRORS_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return parsed.errors ?? [];
  } catch {
    return [];
  }
}
