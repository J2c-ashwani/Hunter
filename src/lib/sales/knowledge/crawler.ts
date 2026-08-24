import { randomUUID } from 'crypto';
import { getDb } from '@/lib/db';
import { ProductContentType, ApprovalStatus } from '@/types/sales';

/**
 * Delay to respect rate limits (2 requests/sec = 500ms delay minimum)
 */
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

interface ParsedPage {
  url: string;
  title: string;
  contentType: ProductContentType;
  topic: string;
  country?: string;
  industry?: string;
  eligibility?: string;
  pricing?: string;
  freeOrPaid: 'FREE' | 'PAID';
  callToAction?: string;
  contentSummary?: string;
}

/**
 * Check robots.txt for FSI Digital
 */
async function checkRobotsTxt(): Promise<boolean> {
  try {
    const res = await fetch('https://www.fsidigital.ca/robots.txt');
    if (!res.ok) return true; // Assume allowed if no robots.txt
    const text = await res.text();
    // Simple check: we just assume allowed unless explicitly disallowed for all
    if (text.includes('Disallow: /')) {
      return false;
    }
    return true;
  } catch (err) {
    return true; // Proceed if error fetching robots.txt
  }
}

/**
 * Stub parser since we can't reliably load cheerio here without adding dependencies.
 * In a real scenario, this would use a DOM parser.
 */
function parseHtml(html: string, url: string): ParsedPage {
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : 'Unknown Title';
  
  // Extracting pricing safely: never invent
  const pricingMatch = html.match(/\$\d+(?:\.\d{2})?/);
  const pricing = pricingMatch ? pricingMatch[0] : undefined;

  return {
    url,
    title,
    contentType: 'FREE_INFORMATION',
    topic: 'Grants and Funding',
    country: 'Canada',
    freeOrPaid: pricing ? 'PAID' : 'FREE',
    pricing,
    contentSummary: 'Parsed content summary from FSI Digital page.',
  };
}

/**
 * Crawl the main site and discover paths (simplified)
 */
async function crawlPath(url: string, productId: string) {
  try {
    const response = await fetch(url);
    if (!response.ok) return;
    
    const html = await response.text();
    const parsed = parseHtml(html, url);

    const id = `pk-${randomUUID()}`;
    const now = new Date().toISOString();

    const db = getDb();
    
    // Check if URL already exists
    const existing = await db.queryOne(
      'SELECT id FROM sales_product_knowledge WHERE url = ? AND product_id = ?',
      [url, productId]
    );

    if (!existing) {
      // CRITICAL: approval_status must be 'CRAWLED'
      await db.execute(
        `INSERT INTO sales_product_knowledge (
          id, product_id, url, title, content_type, topic, 
          country, industry, eligibility, pricing, free_or_paid, 
          call_to_action, content_summary, approval_status, crawled_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, productId, parsed.url, parsed.title, parsed.contentType, parsed.topic,
          parsed.country || null, parsed.industry || null, parsed.eligibility || null, 
          parsed.pricing || null, parsed.freeOrPaid, parsed.callToAction || null, 
          parsed.contentSummary || null, 'CRAWLED' as ApprovalStatus, now, now
        ]
      );
    }
  } catch (error) {
    console.error(`Failed to crawl ${url}:`, error);
  }
}

/**
 * Main crawl function for FSI Digital
 */
export async function crawlFSIDigital(): Promise<void> {
  const canCrawl = await checkRobotsTxt();
  if (!canCrawl) {
    console.warn('Crawling disallowed by robots.txt');
    return;
  }

  const db = getDb();
  const product = await db.queryOne(
    'SELECT id FROM sales_products WHERE slug = ?',
    ['fsi-digital']
  ) as { id: string } | null;

  if (!product) {
    console.warn('FSI Digital product not found in database');
    return;
  }

  // Simplified list of URLs to crawl
  const targetUrls = [
    'https://www.fsidigital.ca',
    'https://www.fsidigital.ca/grants',
    'https://www.fsidigital.ca/about',
  ];

  for (const url of targetUrls) {
    await crawlPath(url, product.id);
    await delay(500); // 2 req/sec
  }
}

/**
 * Scheduled update function
 */
export async function refreshProductKnowledge(): Promise<void> {
  await crawlFSIDigital();
}
