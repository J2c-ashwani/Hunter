/**
 * Dynamic RBI Foreign Exchange Purpose Code Resolution Engine
 * System: Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent
 * Reference: Reserve Bank of India (RBI) Published Purpose Codes for Inward Cross-Border Remittances
 */

import { Opportunity, OpportunityCategory } from '@/types';

export interface PurposeCodeClassification {
  purposeCode: string;
  categoryLabel: string;
  rbiDescription: string;
  regulatoryRequirement: string;
}

export class PurposeCodeEngine {
  /**
   * Resolves the appropriate, opportunity-specific RBI Purpose Code based on the
   * actual economic nature of the reward rather than hardcoding P0802 universally.
   */
  public static resolvePurposeCode(
    category: OpportunityCategory,
    title: string = '',
    description: string = ''
  ): PurposeCodeClassification {
    const combinedText = `${title} ${description}`.toLowerCase();

    // 1. Settlements, Class Actions, Consumer Restitution, Escrow Refunds
    if (
      category === 'SETTLEMENT_UNCLAIMED' ||
      combinedText.includes('settlement') ||
      combinedText.includes('restitution') ||
      combinedText.includes('unclaimed property') ||
      combinedText.includes('overcharge refund') ||
      combinedText.includes('legal claim')
    ) {
      return {
        purposeCode: 'P1505',
        categoryLabel: 'Legal Settlement / Restitution / Compensation',
        rbiDescription: 'Compensation / settlement of claims arising out of court or legal disputes',
        regulatoryRequirement: 'Proof of settlement administrator approval / claim confirmation number required.',
      };
    }

    // 2. Open Competitions, Prize Contests, Hackathons, AI Benchmarks
    if (
      category === 'COMPETITION_PRIZE' ||
      combinedText.includes('prize') ||
      combinedText.includes('competition') ||
      combinedText.includes('hackathon') ||
      combinedText.includes('award') ||
      combinedText.includes('benchmark challenge')
    ) {
      return {
        purposeCode: 'P1107',
        categoryLabel: 'Prizes & Contest Awards',
        rbiDescription: 'Prizes / awards in competitions, sports, or scientific / cultural contests',
        regulatoryRequirement: 'Public contest rules and proof of winning/benchmark submission.',
      };
    }

    // 3. Platform Rebates, Promotional Credits, Lawful Cashback
    if (
      category === 'REBATE_PROMOTION' ||
      combinedText.includes('rebate') ||
      combinedText.includes('cashback') ||
      combinedText.includes('promo credit') ||
      combinedText.includes('promotional discount')
    ) {
      return {
        purposeCode: 'P1306',
        categoryLabel: 'Rebates & Promotional Refunds',
        rbiDescription: 'Refunds / rebates on account of international transactions and commercial promotions',
        regulatoryRequirement: 'Platform terms documenting zero-cost promotion eligibility.',
      };
    }

    // 4. Micro-Tasks, Data Annotation, Content Review, Quality Evaluation
    if (
      category === 'MICRO_TASK' ||
      combinedText.includes('micro-task') ||
      combinedText.includes('annotation') ||
      combinedText.includes('evaluation') ||
      combinedText.includes('verification batch') ||
      combinedText.includes('data processing')
    ) {
      return {
        purposeCode: 'P0803',
        categoryLabel: 'Data Processing & Evaluation Services',
        rbiDescription: 'Data processing, hosting services, and computer data evaluation tasks',
        regulatoryRequirement: 'Record of task completion timestamps and task identifier.',
      };
    }

    // 5. Bug Bounties, Security Vulnerability Patches, Software Engineering challenges
    if (
      category === 'BOUNTY_SECURITY' ||
      combinedText.includes('bug bounty') ||
      combinedText.includes('vulnerability') ||
      combinedText.includes('security fix') ||
      combinedText.includes('code patch')
    ) {
      return {
        purposeCode: 'P0802',
        categoryLabel: 'Software Development & Security Consultancy',
        rbiDescription: 'Software implementation, consultancy, and technical vulnerability remediation services',
        regulatoryRequirement: 'Proof of vulnerability report triage acceptance / pull request merge.',
      };
    }

    // Default Fallback
    return {
      purposeCode: 'P0802',
      categoryLabel: 'IT & Software Consultancy Services',
      rbiDescription: 'Software implementation/consultancy (other than those covered in SOFTEX form)',
      regulatoryRequirement: 'Invoice or payment notification stating services rendered.',
    };
  }
}
