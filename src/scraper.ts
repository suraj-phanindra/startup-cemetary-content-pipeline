import FirecrawlApp from "@mendable/firecrawl-js";
import { StartupJsonSchema } from "./schema.js";

const CEMETERY_BASE = "https://www.failory.com/cemetery";
const CEMETERY_PATTERN = /^https:\/\/www\.failory\.com\/cemetery\/[a-z0-9-]+$/;

export interface ScrapeResult {
  jobId: string;
  documents: Array<{
    markdown: string | undefined;
    json: Record<string, unknown> | undefined;
    sourceURL: string;
  }>;
  errors: Array<{ url: string; error: string }>;
}

export async function discoverUrls(
  client: FirecrawlApp,
  limit?: number
): Promise<string[]> {
  console.log("Mapping cemetery URLs...");

  const mapResult = await client.map(CEMETERY_BASE, {
    limit: 500,
  });

  const links = mapResult.links ?? [];

  const cemeteryUrls = links
    .map((link) => link.url)
    .filter((url) => CEMETERY_PATTERN.test(url));

  console.log(`Found ${cemeteryUrls.length} startup pages`);

  if (limit && limit > 0) {
    const limited = cemeteryUrls.slice(0, limit);
    console.log(`Limiting to ${limited.length} pages`);
    return limited;
  }

  return cemeteryUrls;
}

export async function batchScrapeStartups(
  client: FirecrawlApp,
  urls: string[]
): Promise<ScrapeResult> {
  console.log(`Batch scraping ${urls.length} pages...`);

  const job = await client.batchScrape(urls, {
    options: {
      formats: [
        "markdown",
        {
          type: "json",
          schema: StartupJsonSchema,
          prompt:
            "Extract startup metadata from this page. Include the startup name, tagline, category, country, founding year, closure year, cause of failure, outcome, founders with roles, funding raised, employee count, and a 1-2 sentence summary.",
        },
      ],
      onlyMainContent: true,
      proxy: "stealth",
    },
    pollInterval: 3,
    timeout: 600,
  } as any);

  const documents = (job.data ?? []).map((doc: any) => ({
    markdown: doc.markdown as string | undefined,
    json: doc.json as Record<string, unknown> | undefined,
    sourceURL: doc.metadata?.sourceURL ?? "",
  }));

  // Collect errors
  let errors: Array<{ url: string; error: string }> = [];
  try {
    const errResult = await client.getBatchScrapeErrors(job.id);
    errors = errResult.errors.map((e) => ({
      url: e.url,
      error: e.error,
    }));
  } catch {
    // getBatchScrapeErrors may not be available, continue
  }

  console.log(
    `Scrape complete: ${documents.length} succeeded, ${errors.length} failed`
  );

  return { jobId: job.id, documents, errors };
}

export async function retryFailedUrls(
  client: FirecrawlApp,
  urls: string[]
): Promise<ScrapeResult> {
  console.log(`Retrying ${urls.length} failed URLs individually...`);

  const documents: ScrapeResult["documents"] = [];
  const errors: ScrapeResult["errors"] = [];

  for (const url of urls) {
    try {
      console.log(`  Retrying: ${url}`);
      const result = await client.scrape(url, {
        formats: [
          "markdown",
          {
            type: "json",
            schema: StartupJsonSchema,
            prompt:
              "Extract startup metadata from this page. Include the startup name, tagline, category, country, founding year, closure year, cause of failure, outcome, founders with roles, funding raised, employee count, and a 1-2 sentence summary.",
          },
        ],
        onlyMainContent: true,
        proxy: "stealth",
        waitFor: 3000,
      } as any);

      documents.push({
        markdown: result.markdown,
        json: result.json as Record<string, unknown> | undefined,
        sourceURL: result.metadata?.sourceURL ?? url,
      });
    } catch (err: any) {
      errors.push({ url, error: err.message ?? String(err) });
    }
  }

  console.log(
    `Retry complete: ${documents.length} succeeded, ${errors.length} still failing`
  );

  return { jobId: "retry", documents, errors };
}
