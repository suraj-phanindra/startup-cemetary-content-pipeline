import { StartupSchema, type StartupData } from "./schema.js";

export interface TransformedStartup {
  data: StartupData;
  slug: string;
  narrative: string;
  sourceUrl: string;
}

function extractSlug(sourceURL: string): string {
  const match = sourceURL.match(/\/cemetery\/([a-z0-9-]+)/);
  return match?.[1] ?? "unknown";
}

function cleanNarrative(markdown: string | undefined): string {
  if (!markdown) return "";

  let text = markdown;

  // Extract narrative: starts at the first ## heading (article content)
  const firstH2 = text.search(/^## /m);
  if (firstH2 > 0) {
    // Include the intro paragraph before the first ## if present
    // Look backwards from firstH2 for a non-empty content line after metadata/ads
    const before = text.slice(0, firstH2);
    const lines = before.split("\n");
    let introStart = -1;
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (!line) continue;
      // Stop if we hit metadata, ads, Cloudflare, or nav markers
      if (/^(GENERAL INFORMATION|BUSINESS FAILURE|FOUNDERS & EMPLOYEES|FUNDING|Category:|Country:|Started:|Outcome:|Cause:|Closed:|Number of|Total Funding|Name of|Ad$|!\[.*Logo|Checking your Browser|Verifying\.\.\.|Success!|Verification|Stuck\?|Troubleshoot|Refresh|Privacy.*Help|Thank you!|Oops!|Get started|The All-In-One Newsletter|90% of startups|\[Startup Cemetery\]|^\[.*Failory\]|^Learn \[how to validate)/.test(line)) {
        break;
      }
      introStart = i;
    }

    if (introStart >= 0) {
      const intro = lines.slice(introStart).join("\n").trim();
      text = intro + "\n\n" + text.slice(firstH2);
    } else {
      text = text.slice(firstH2);
    }
  }

  // Cut off at footer markers
  const footerPatterns = [
    /\nMore Cemetery Posts\n/,
    /\nThe All-In-One Newsletter for Startup Founders\n/,
    /\n!\[The Founder's Handbook\]/,
    /\nDon't Build Your Startup From Scratch/,
  ];
  for (const pattern of footerPatterns) {
    const match = text.search(pattern);
    if (match > 0) {
      text = text.slice(0, match);
    }
  }

  text = text
    // Remove Cloudflare Turnstile blocks
    .replace(/Checking your Browser[\s\S]*?(?:Oops! Something went wrong while submitting the form\.)/g, "")
    // Remove inline ad blocks
    .replace(/!\[.*?Logo.*?\].*?\n\nAd\n\n[\s\S]*?\[Get started.*?\]\(.*?\)\n/g, "")
    // Remove Dailymotion embed artifacts
    .replace(/Dailymotion Video Player\n\n[\s\S]*?Click and hold to fast-forward\n\nVideo paused\n\nterms\.loading\n/g, "")
    // Remove zero-width joiners
    .replace(/^‍$/gm, "")
    // Remove excessive blank lines
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

export function transformDocument(doc: {
  markdown: string | undefined;
  json: Record<string, unknown> | undefined;
  sourceURL: string;
}): TransformedStartup | null {
  const slug = extractSlug(doc.sourceURL);

  // Parse JSON through Zod for validation
  let data: StartupData;
  if (doc.json) {
    const parsed = StartupSchema.safeParse(doc.json);
    if (parsed.success) {
      data = parsed.data;
    } else {
      // Partial data: use what we can, fill name from slug
      console.warn(`  Schema validation failed for ${slug}: ${parsed.error.message}`);
      data = {
        name: (doc.json as any).name ?? slug.replace(/-/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()),
        ...Object.fromEntries(
          Object.entries(doc.json).filter(([_, v]) => v !== undefined && v !== null)
        ),
      } as StartupData;
    }
  } else {
    // No JSON extracted, minimal fallback
    console.warn(`  No JSON data for ${slug}, using minimal data`);
    data = {
      name: slug.replace(/-/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()),
    };
  }

  const narrative = cleanNarrative(doc.markdown);

  if (!narrative && !doc.json) {
    console.warn(`  Skipping ${slug}: no content extracted`);
    return null;
  }

  return {
    data,
    slug,
    narrative,
    sourceUrl: doc.sourceURL,
  };
}
