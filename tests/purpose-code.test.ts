import { describe, it, expect } from 'vitest';
import { PurposeCodeEngine } from '../src/lib/engine/purpose-code';

describe('RBI Purpose Code Resolution Engine', () => {
  it('should dynamically classify Settlements and Restitution claims as P1505', () => {
    const res = PurposeCodeEngine.resolvePurposeCode(
      'SETTLEMENT_UNCLAIMED',
      'Telecom Class Action Settlement Claim',
      'Restitution fund for consumer fee overcharges'
    );
    expect(res.purposeCode).toBe('P1505');
    expect(res.categoryLabel).toContain('Settlement');
  });

  it('should dynamically classify Open Competitions and AI Contests as P1107', () => {
    const res = PurposeCodeEngine.resolvePurposeCode(
      'COMPETITION_PRIZE',
      'Kaggle AI Benchmark Prize Contest',
      'Predetermined prize award for latency evaluation challenge'
    );
    expect(res.purposeCode).toBe('P1107');
    expect(res.categoryLabel).toContain('Prizes');
  });

  it('should dynamically classify Micro-Tasks and Data Annotations as P0803', () => {
    const res = PurposeCodeEngine.resolvePurposeCode(
      'MICRO_TASK',
      'Speech Synthesis Audio Quality Evaluation Batch',
      'Data processing and review task with predetermined reward'
    );
    expect(res.purposeCode).toBe('P0803');
    expect(res.rbiDescription).toContain('Data processing');
  });

  it('should dynamically classify Platform Rebates as P1306', () => {
    const res = PurposeCodeEngine.resolvePurposeCode(
      'REBATE_PROMOTION',
      'Developer Account Promotional Rebate Reward',
      'Zero cost promotional cashback credit'
    );
    expect(res.purposeCode).toBe('P1306');
    expect(res.categoryLabel).toContain('Rebates');
  });

  it('should dynamically classify Security Bug Bounties as P0802', () => {
    const res = PurposeCodeEngine.resolvePurposeCode(
      'BOUNTY_SECURITY',
      'Open Source Security Vulnerability Remediation Bounty',
      'Code patch fix for vulnerability advisory'
    );
    expect(res.purposeCode).toBe('P0802');
    expect(res.categoryLabel).toContain('Software Development');
  });
});
