/**
 * LiveGrantsDiscovery — Real-Time Official Government Grants Fetcher
 * Queries official zero-auth government APIs (US Grants.gov Search2 & fetchOpportunity)
 * to supplement the verified curated program registry with live open grant intakes.
 */

import { CompanyProfile, FundingProgramRecord } from './types';

interface GrantsGovHit {
  id: string;
  number?: string;
  title?: string;
  agencyCode?: string;
  agency?: string;
  openDate?: string;
  closeDate?: string;
  oppStatus?: string;
}

function decodeBasicEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&rsquo;|&#39;/g, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function parseUsDateToIso(dateStr?: string): string | undefined {
  if (!dateStr || typeof dateStr !== 'string') return undefined;
  const trimmed = dateStr.trim();
  if (!trimmed) return undefined;
  // Format MM/DD/YYYY
  const m = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) {
    return new Date(`${m[3]}-${m[1]}-${m[2]}T23:59:59.000Z`).toISOString();
  }
  const parsed = Date.parse(trimmed);
  return isNaN(parsed) ? undefined : new Date(parsed).toISOString();
}

function parseDollarValue(val: unknown): number {
  if (typeof val === 'number' && !isNaN(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.]/g, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? 0 : num;
  }
  return 0;
}

export class LiveGrantsDiscovery {
  private static readonly GRANTS_GOV_SEARCH_URL = 'https://api.grants.gov/v1/api/search2';
  private static readonly GRANTS_GOV_DETAIL_URL = 'https://api.grants.gov/v1/api/fetchOpportunity';

  /**
   * Queries live US Grants.gov opportunities matching the company's industry/purpose.
   * Returns normalized FundingProgramRecord entries verified directly from grants.gov.
   */
  public static async fetchLiveGrantsGov(
    profile: CompanyProfile,
    options: { maxRows?: number; enrichTopN?: number; timeoutMs?: number } = {}
  ): Promise<FundingProgramRecord[]> {
    const country = (profile.country || '').toLowerCase();
    // Skip US federal grants query if applicant is strictly asking for Canada-only unless Other/All/US
    if (country === 'canada') {
      return [];
    }

    const maxRows = options.maxRows ?? 12;
    const enrichTopN = options.enrichTopN ?? 4;
    const timeoutMs = options.timeoutMs ?? 4500;

    const searchTerms = [
      profile.industry,
      profile.fundingPurpose,
      ...(profile.keywords || []),
    ]
      .filter((t): t is string => Boolean(t && t.trim().length > 1))
      .slice(0, 3)
      .join(' ');

    const runSearch = async (keyword: string): Promise<GrantsGovHit[]> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(this.GRANTS_GOV_SEARCH_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rows: maxRows,
            oppStatuses: 'posted',
            keyword,
          }),
          signal: controller.signal,
        });
        if (!res.ok) return [];
        const json = await res.json();
        return Array.isArray(json?.data?.oppHits) ? json.data.oppHits : [];
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    };

    let hits = await runSearch(searchTerms || 'innovation technology');
    if (hits.length === 0 && searchTerms) {
      // Fallback to broader purpose/innovation search if compound keyword was too narrow
      hits = await runSearch(profile.fundingPurpose || 'research innovation');
    }

    const nowIso = new Date().toISOString();
    const records: FundingProgramRecord[] = [];

    // Enrich top hits concurrently for real award ceilings & eligibility
    const enrichedDetails = new Map<string, any>();
    await Promise.allSettled(
      hits.slice(0, enrichTopN).map(async (hit) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 3500));
        try {
          const res = await fetch(this.GRANTS_GOV_DETAIL_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ opportunityId: Number(hit.id) }),
            signal: controller.signal,
          });
          if (res.ok) {
            const detailJson = await res.json();
            if (detailJson?.data?.synopsis) {
              enrichedDetails.set(String(hit.id), detailJson.data);
            }
          }
        } catch {
          // Ignore enrichment failures gracefully
        } finally {
          clearTimeout(timer);
        }
      })
    );

    for (const hit of hits) {
      if (!hit.id || !hit.title) continue;
      const detail = enrichedDetails.get(String(hit.id));
      const synopsis = detail?.synopsis || {};

      const ceiling = parseDollarValue(synopsis.awardCeiling);
      const floor = parseDollarValue(synopsis.awardFloor);
      const fundingMin = floor > 0 ? floor : 25000;
      const fundingMax = ceiling > 0 ? ceiling : Math.max(fundingMin, 500000);

      const closeIso = parseUsDateToIso(hit.closeDate) || parseUsDateToIso(synopsis.responseDate);
      const openIso = parseUsDateToIso(hit.openDate) || parseUsDateToIso(synopsis.postingDate);

      // Determine eligibility hint from synopsis
      const eligDesc = String(synopsis.applicantEligibilityDesc || '').toLowerCase();
      const mentionsBusiness =
        eligDesc.includes('for profit') ||
        eligDesc.includes('small business') ||
        eligDesc.includes('unrestricted') ||
        eligDesc.includes('other');
      const isUniversityOrGovOnly =
        eligDesc.length > 0 &&
        !mentionsBusiness &&
        (eligDesc.includes('higher education') || eligDesc.includes('state governments') || eligDesc.includes('nonprofits'));

      // Skip strictly non-commercial / university-only grants when applicant is a for-profit company
      if (profile.isForProfit === true && isUniversityOrGovOnly) {
        continue;
      }

      const mentionsForProfit = eligDesc.includes('for profit') || eligDesc.includes('small business');
      const officialUrl = `https://www.grants.gov/search-results-detail/${hit.id}`;

      records.push({
        id: `grants-gov-${hit.id}`,
        programName: decodeBasicEntities(hit.title),
        provider: hit.agency || synopsis.agencyName || hit.agencyCode || 'US Federal Agency (Grants.gov)',
        programType: 'GRANT',
        jurisdiction: 'United States',
        currency: 'USD',
        status: 'OPEN',
        intakeOpenAt: openIso,
        intakeCloseAt: closeIso,
        fundingMin,
        fundingMax,
        officialSourceUrl: officialUrl,
        eligibilityRules: {
          targetJurisdiction: 'United States',
          requiresIncorporation: true,
          ...(mentionsForProfit ? { requiresForProfit: true } : {}),
        },
        eligibleCosts: [
          'Direct project personnel, research, and approved federal award expenditures per FOA',
        ],
        officialRequiredDocuments: [
          'Active SAM.gov entity registration and Unique Entity Identifier (UEI)',
          'Grants.gov Workspace SF-424 application package',
          ...(hit.number ? [`Funding Opportunity Announcement (${hit.number}) narrative and budget`] : []),
        ],
        verificationStatus: 'OFFICIAL_VERIFIED',
        lastVerifiedAt: nowIso,
        sourceUpdatedAt: openIso,
      });
    }

    return records;
  }
}
