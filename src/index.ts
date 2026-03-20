import "dotenv/config";
import FirecrawlApp from "@mendable/firecrawl-js";
import { discoverUrls, batchScrapeStartups, retryFailedUrls } from "./scraper.js";
import { transformDocument } from "./transformer.js";
import { ensureOutputDirs, writeStartupMarkdown, writeIndex, writeErrors, readErrors } from "./writer.js";

function getClient(): FirecrawlApp {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey || apiKey === "your-api-key-here") {
    console.error("Error: Set FIRECRAWL_API_KEY in .env");
    process.exit(1);
  }
  return new FirecrawlApp({ apiKey });
}

async function scrape(limit?: number): Promise<void> {
  const client = getClient();
  await ensureOutputDirs();

  // Phase 1: Discover URLs
  const urls = await discoverUrls(client, limit);
  if (urls.length === 0) {
    console.error("No cemetery URLs found.");
    return;
  }

  // Phase 2: Batch scrape
  const result = await batchScrapeStartups(client, urls);

  // Phase 3: Transform and write
  const startups = [];
  for (const doc of result.documents) {
    const transformed = transformDocument(doc);
    if (transformed) {
      const filePath = await writeStartupMarkdown(transformed);
      console.log(`  Written: ${filePath}`);
      startups.push(transformed);
    }
  }

  // Write index and errors
  await writeIndex(startups);
  await writeErrors(result.errors);

  console.log(`\nDone! ${startups.length} startup files written to output/startups/`);
  if (result.errors.length > 0) {
    console.log(`${result.errors.length} failures saved to output/scrape-errors.json`);
    console.log("Run 'npx tsx src/index.ts retry' to retry failed pages.");
  }
}

async function retry(): Promise<void> {
  const client = getClient();
  await ensureOutputDirs();

  const errors = await readErrors();
  if (errors.length === 0) {
    console.log("No errors to retry.");
    return;
  }

  const urls = errors.map((e) => e.url);
  const result = await retryFailedUrls(client, urls);

  const startups = [];
  for (const doc of result.documents) {
    const transformed = transformDocument(doc);
    if (transformed) {
      const filePath = await writeStartupMarkdown(transformed);
      console.log(`  Written: ${filePath}`);
      startups.push(transformed);
    }
  }

  // Update errors file with remaining failures
  await writeErrors(result.errors);

  console.log(`\nRetry done! ${startups.length} additional files written.`);
  if (result.errors.length > 0) {
    console.log(`${result.errors.length} still failing.`);
  }
}

// CLI
const command = process.argv[2];
const limitIdx = process.argv.indexOf("--limit");
const limit = limitIdx !== -1 ? parseInt(process.argv[limitIdx + 1], 10) : undefined;

switch (command) {
  case "scrape":
    scrape(limit).catch((err) => {
      console.error("Scrape failed:", err);
      process.exit(1);
    });
    break;
  case "retry":
    retry().catch((err) => {
      console.error("Retry failed:", err);
      process.exit(1);
    });
    break;
  default:
    console.log(`Usage:
  npx tsx src/index.ts scrape           # Full pipeline
  npx tsx src/index.ts scrape --limit 5 # Test with 5 pages
  npx tsx src/index.ts retry            # Retry failed pages`);
}
