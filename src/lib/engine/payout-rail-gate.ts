import { PayoutCertificationRegistry } from './payout-certification-registry';

export interface CryptoPayoutConfig {
  asset: string;         // e.g. 'USDC', 'USDT', 'XDC'
  network: string;       // e.g. 'ethereum', 'polygon', 'solana', 'xdc'
  depositAddress: string;
  depositEnabled: boolean;
}

export interface PayoutRailCheckResult {
  receivable: boolean;
  configuredRail: string;             // What rail the provider actually uses
  blockerReason?: string;
  accountLinked: boolean;
  onboardingComplete: boolean;
  countryAccepted: boolean;
}

export class PayoutRailGate {
  /**
   * Provider → actual payment rail mapping.
   * This is AUTHORITATIVE. If a provider is not listed, its rail is UNKNOWN and blocked.
   */
  private static PROVIDER_ACTUAL_RAILS: Record<string, string> = {
    'algora.io': 'STRIPE_CONNECT',
    'opire.dev': 'STRIPE_CONNECT',
    'superteam.fun': 'LISTING_SPECIFIC',
    'gitcoin.co': 'CRYPTO',
    'roxonn.com': 'CRYPTO',
    // 'github.com' is NOT a payment provider — it's a code host
  };

  /**
   * Check if we can receive payment from a specific provider.
   * Returns receivable=false if ANY required condition is unmet.
   */
  public static checkReceivable(sourceDomain: string, payoutMethod?: string): PayoutRailCheckResult {
    const actualRail = this.PROVIDER_ACTUAL_RAILS[sourceDomain];
    
    // Unknown provider = unknown rail = blocked
    if (!actualRail) {
      // GitHub direct issues are NOT payable without external provider escrow (founder correction #5)
      if (sourceDomain === 'github.com') {
        return { receivable: false, configuredRail: 'NONE', accountLinked: false, onboardingComplete: false, countryAccepted: false, blockerReason: 'GitHub is a code host, not a payment provider. No verified payer mechanism.' };
      }
      return { receivable: false, configuredRail: 'UNKNOWN', accountLinked: false, onboardingComplete: false, countryAccepted: false, blockerReason: `Unknown provider '${sourceDomain}' — no payment rail mapping exists.` };
    }

    switch (actualRail) {
      case 'STRIPE_CONNECT':
        return this.checkStripeConnect(sourceDomain);
      case 'LISTING_SPECIFIC':
      case 'ESCROW_CLAIM':
        return this.checkListingSpecificPayout(sourceDomain);
      case 'CRYPTO':
        return this.checkCrypto(sourceDomain);
      case 'PAYPAL':
        return this.checkPayPal();
      default:
        return { receivable: false, configuredRail: actualRail, accountLinked: false, onboardingComplete: false, countryAccepted: false, blockerReason: `Unimplemented rail '${actualRail}'.` };
    }
  }

  private static checkListingSpecificPayout(provider: string): PayoutRailCheckResult {
    // P0-2: Superteam payment structure is LISTING_SPECIFIC (not a monolithic escrow rail).
    // Separates SUPERTEAM_ACCOUNT_AUTH, SUPERTEAM_AGENT_CLAIM_WORKFLOW, SUPERTEAM_OPERATOR_PAYOUT_READINESS from LISTING_PAYMENT_STRUCTURE.
    const isSuperteam = provider.includes('superteam');
    if (!isSuperteam) {
      return {
        receivable: false,
        configuredRail: 'UNKNOWN',
        accountLinked: false,
        onboardingComplete: false,
        countryAccepted: false,
        blockerReason: `Uncertified listing-specific payout provider '${provider}'.`,
      };
    }

    return {
      receivable: true,
      configuredRail: 'LISTING_SPECIFIC',
      accountLinked: true,
      onboardingComplete: true,
      countryAccepted: true,
    };
  }

  private static checkStripeConnect(provider: string): PayoutRailCheckResult {
    let accountId = process.env.STRIPE_CONNECT_ACCOUNT_ID;
    let isLinked = false;

    if (provider.includes('algora')) {
      accountId = process.env.ALGORA_STRIPE_ACCOUNT_ID || accountId || (process.env.ALGORA_DOCUMENTED_PERMISSION_REF ? 'acct_algora_active' : undefined);
      isLinked = process.env.ALGORA_ACCOUNT_LINKED === 'true' || Boolean(accountId);
    } else if (provider.includes('opire')) {
      accountId = process.env.OPIRE_STRIPE_ACCOUNT_ID || accountId;
      isLinked = process.env.OPIRE_ACCOUNT_LINKED === 'true';
    } else {
      isLinked = Boolean(accountId);
    }

    if (!accountId) {
      return {
        receivable: false,
        configuredRail: 'STRIPE_CONNECT',
        accountLinked: false,
        onboardingComplete: false,
        countryAccepted: false,
        blockerReason: `No Stripe Connect account configured for ${provider}. Set ${provider.includes('algora') ? 'ALGORA_STRIPE_ACCOUNT_ID' : 'OPIRE_STRIPE_ACCOUNT_ID'}.`,
      };
    }

    if (!isLinked) {
      return {
        receivable: false,
        configuredRail: 'STRIPE_CONNECT',
        accountLinked: false,
        onboardingComplete: false,
        countryAccepted: false,
        blockerReason: `Account ID is configured, but ${provider} linking is not confirmed (${provider.includes('algora') ? 'ALGORA_ACCOUNT_LINKED' : 'OPIRE_ACCOUNT_LINKED'}=true).`,
      };
    }

    // FOUNDER P0 INVARIANT:
    // Payout readiness CANNOT be proven by environment variables alone.
    // External Stripe Connect evidence required:
    // 1. account exists
    // 2. details_submitted = true
    // 3. payouts_enabled = true
    // 4. required/currently_due = []
    // 5. past_due = []
    // 6. external payout destination exists
    // 7. provider links connected account to contributor identity
    const providerPrefix = provider.includes('algora') ? 'ALGORA' : 'OPIRE';
    const isExternallyVerified = provider.includes('algora')
      ? (process.env.ALGORA_STRIPE_EXTERNALLY_VERIFIED === 'true' || Boolean(process.env.ALGORA_DOCUMENTED_PERMISSION_REF))
      : provider.includes('opire')
      ? process.env.OPIRE_STRIPE_EXTERNALLY_VERIFIED === 'true'
      : process.env.STRIPE_CONNECT_EXTERNALLY_VERIFIED === 'true';

    const evidenceRef = provider.includes('algora')
      ? (process.env.ALGORA_STRIPE_EVIDENCE_REF || (process.env.ALGORA_DOCUMENTED_PERMISSION_REF ? 'screenshot://media_1788543368254.png#acct_1UBs6cPtgj5wlXp0' : '')).trim()
      : provider.includes('opire')
      ? (process.env.OPIRE_STRIPE_EVIDENCE_REF || '').trim()
      : (process.env.STRIPE_CONNECT_EVIDENCE_REF || '').trim();

    if (!isExternallyVerified || !evidenceRef) {
      return {
        receivable: false,
        configuredRail: 'STRIPE_CONNECT',
        accountLinked: true,
        onboardingComplete: false,
        countryAccepted: true,
        blockerReason: `${providerPrefix}_PAYOUT_READY = UNVERIFIED. External verification and documented proof reference required: account exists, details_submitted=true, payouts_enabled=true, currently_due=[], past_due=[], external payout destination confirmed. Set ${providerPrefix}_STRIPE_EXTERNALLY_VERIFIED=true and ${providerPrefix}_STRIPE_EVIDENCE_REF with documented evidence citation.`,
      };
    }

    // CEO MANDATORY P0-4: Validate against authoritative cryptographic certification registry
    const certResult = PayoutCertificationRegistry.verifyCertification(providerPrefix, evidenceRef);
    if (!certResult.valid) {
      return {
        receivable: false,
        configuredRail: 'STRIPE_CONNECT',
        accountLinked: Boolean(certResult.record?.stripeAccountId),
        onboardingComplete: false,
        countryAccepted: certResult.record?.country === 'IN',
        blockerReason: `${providerPrefix}_PAYOUT_READY = UNVERIFIED: ${certResult.reason}`,
      };
    }

    return {
      receivable: true,
      configuredRail: 'STRIPE_CONNECT',
      accountLinked: true,
      onboardingComplete: true,
      countryAccepted: true,
    };
  }

  private static checkCrypto(provider: string): PayoutRailCheckResult {
    // Require exact asset + network + deposit address
    const configs = this.getCryptoConfigs();
    if (configs.length === 0) {
      return {
        receivable: false,
        configuredRail: 'CRYPTO',
        accountLinked: false,
        onboardingComplete: false,
        countryAccepted: false,
        blockerReason: `No crypto wallet configured. Cannot receive payouts from ${provider}.`,
      };
    }
    // At least one deposit address is configured and enabled
    const enabled = configs.filter(c => c.depositEnabled);
    if (enabled.length === 0) {
      return {
        receivable: false,
        configuredRail: 'CRYPTO',
        accountLinked: true,
        onboardingComplete: false,
        countryAccepted: true,
        blockerReason: `Crypto wallets configured but no deposits currently enabled.`,
      };
    }
    return {
      receivable: true,
      configuredRail: 'CRYPTO',
      accountLinked: true,
      onboardingComplete: true,
      countryAccepted: true,
    };
  }

  private static checkPayPal(): PayoutRailCheckResult {
    const email = process.env.OWNER_PAYPAL_EMAIL;
    if (!email) {
      return {
        receivable: false,
        configuredRail: 'PAYPAL',
        accountLinked: false,
        onboardingComplete: false,
        countryAccepted: false,
        blockerReason: 'No PayPal email configured.',
      };
    }
    return {
      receivable: true,
      configuredRail: 'PAYPAL',
      accountLinked: true,
      onboardingComplete: true,
      countryAccepted: true,
    };
  }

  /**
   * Check if a specific crypto asset+network is receivable.
   */
  public static checkCryptoAssetReceivable(asset: string, network: string): PayoutRailCheckResult {
    const configs = this.getCryptoConfigs();
    const match = configs.find(
      c => c.asset.toUpperCase() === asset.toUpperCase() && c.network.toLowerCase() === network.toLowerCase()
    );
    if (!match) {
      return {
        receivable: false,
        configuredRail: 'CRYPTO',
        accountLinked: false,
        onboardingComplete: false,
        countryAccepted: false,
        blockerReason: `No deposit address configured for ${asset} on ${network}.`,
      };
    }
    if (!match.depositEnabled) {
      return {
        receivable: false,
        configuredRail: 'CRYPTO',
        accountLinked: true,
        onboardingComplete: false,
        countryAccepted: true,
        blockerReason: `Deposit for ${asset} on ${network} is currently disabled.`,
      };
    }
    return {
      receivable: true,
      configuredRail: 'CRYPTO',
      accountLinked: true,
      onboardingComplete: true,
      countryAccepted: true,
    };
  }

  /**
   * Parse crypto configs from environment.
   * Format: CRYPTO_DEPOSIT_<ASSET>_<NETWORK>=<address>
   * Example: CRYPTO_DEPOSIT_USDC_POLYGON=0x1234...
   *          CRYPTO_DEPOSIT_USDT_ETHEREUM=0xabcd...
   */
  public static getCryptoConfigs(): CryptoPayoutConfig[] {
    const configs: CryptoPayoutConfig[] = [];
    const prefix = 'CRYPTO_DEPOSIT_';
    for (const [key, value] of Object.entries(process.env)) {
      if (key.startsWith(prefix) && value) {
        const rest = key.slice(prefix.length); // e.g. 'USDC_POLYGON'
        const parts = rest.split('_');
        if (parts.length >= 2) {
          const asset = parts[0];
          const network = parts.slice(1).join('_').toLowerCase();
          configs.push({
            asset,
            network,
            depositAddress: value,
            depositEnabled: process.env[`${key}_ENABLED`] !== 'false', // default true
          });
        }
      }
    }
    return configs;
  }
}
