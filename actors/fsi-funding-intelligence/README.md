# FSI Funding Intelligence Engine (Apify Actor)

> Authoritative, deterministic public funding discovery and AI evidence synthesis for North American businesses, startups, and innovation enterprises.

The **FSI Funding Intelligence Engine** scans verified federal, provincial, and state funding programs (grants, repayable contributions, tax incentives, wage subsidies, and vouchers) to identify non-dilutive capital matching your corporate profile.

---

## Key Features

1. **Deterministic Eligibility Evaluation**: Hard criteria (jurisdiction, incorporation, for-profit status, headcount ceilings, operating history, and eligible costs) are evaluated with 100% deterministic code. No fabricated eligibility claims.
2. **Funding Truth Gate**: Prevents obsolete, closed, or hallucinated programs from being shown as open funding. Programs like CDAP (closed March 31, 2025), CanExport SMEs (closed for current fiscal intake), or legacy funds are strictly gated.
3. **AI Evidence Synthesis**: Generates customized application rationale and required document checklists tailored to your specific project and industry.
4. **Agentic & Machine Payable**: Compatible with automated agent workflows (x402, Skyfire, and Apify API).

---

## Fair Pay-Per-Event (PPE) Pricing

This Actor uses Apify's **Pay-Per-Event** model with post-value charging semantics:

| Event | Price (USD) | Charging Condition |
|---|---|---|
| `verified-opportunity-match` | **$0.15** | Charged **only after** a verified, open funding program matches your profile and is saved to the dataset. |
| `deep-funding-assessment` | **$1.50** | Charged **only when** a complete AI synthesis report with document checklists is requested and delivered. |

*If zero verified matches are found, you are charged $0.00 for matches.*

---

## Input Configuration

| Parameter | Type | Required | Description |
|---|---|---|---|
| `country` | String | Yes | `Canada`, `United States`, or `Other` |
| `stateOrProvince` | String | No | 2-letter province/state code (e.g., `ON`, `BC`, `CA`) |
| `industry` | String | Yes | Primary industry sector (e.g., `CleanTech`, `AI/Software`) |
| `businessStage` | String | No | `Idea`, `Early Stage`, `Growth`, `Established` |
| `employeeCount` | Integer | No | Full-time employee count (FTE) |
| `isForProfit` | Boolean | No | Whether company operates for profit |
| `isIncorporated` | Boolean | No | Legal incorporation status |
| `operatingYears` | Integer | No | Years in active commercial operation |
| `fundingPurpose` | String | Yes | `R&D`, `Clean Tech`, `Export`, `Hiring`, etc. |
| `fundingAmountNeeded`| Integer | No | Target funding requirement ($) |
| `companyDescription`| String | No | Brief technical project summary |
| `generateDeepReport`| Boolean | No | Generate deep AI document checklist ($1.50) |

---

## Example Output Dataset Record

```json
{
  "programId": "fsi-nrc-irap-general",
  "programName": "NRC IRAP — Financial Support for Technology Innovation",
  "provider": "National Research Council Canada (NRC)",
  "programType": "CONTRIBUTION",
  "jurisdiction": "Canada",
  "status": "ROLLING",
  "fundingMin": 50000,
  "fundingMax": 500000,
  "currency": "CAD",
  "fitScore": 95,
  "eligibility": "RULE_ELIGIBLE",
  "matchedCriteria": [
    "Jurisdiction matches Canada.",
    "Incorporation status verified.",
    "For-profit commercial status verified.",
    "Headcount (15) satisfies SME ceiling of <= 500 employees.",
    "Funding purpose aligns with program mandate."
  ],
  "unverifiedCriteria": [],
  "officialSourceUrl": "https://nrc.canada.ca/en/support-technology-innovation/financial-support-technology-innovation",
  "matchRationale": "Your clean technology microcontroller development directly aligns with NRC IRAP objectives for domestic technological innovation and commercialization.",
  "requiredDocuments": [
    "Articles of Incorporation and corporate registry profile",
    "Detailed technical project scope and R&D milestone roadmap",
    "Financial statements for past 2 years"
  ],
  "recommendedNextAction": "Contact your regional NRC IRAP Industrial Technology Advisor (ITA) with your project abstract."
}
```

---

## Privacy & Ethical Data Handling

- **Zero Data Resale**: Your company details and project descriptions are processed strictly in-memory during the actor run.
- **No Model Training**: Your proprietary project descriptions are never used to train public language models.
- **Government Whitelist**: All listed program URLs point directly to official government departments (`.gc.ca`, `.canada.ca`, `.gov`).

---

## Commercial Provider

Developed by **FSI Digital** ([fsidigital.ca](https://www.fsidigital.ca)) — powering Canadian and North American funding intelligence.
