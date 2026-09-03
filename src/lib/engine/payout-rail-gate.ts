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
      case 'CRYPTO':
        return this.checkCrypto(sourceDomain);
      case 'PAYPAL':
        return this.checkPayPal();
      default:
        return { receivable: false, configuredRail: actualRail, accountLinked: false, onboardingComplete: false, countryAccepted: false, blockerReason: `Unimplemented rail '${actualRail}'.` };
    }
  }

  private static checkStripeConnect(provider: string): PayoutRailCheckResult {
    // TODO: Replace env var check with actual Stripe Connect API verification:
    // - provider account exists
    // - identity linked
    // - onboarding status = complete
    // - payout capability = enabled
    // - country accepted
    // - destination verified
    // - no outstanding KYC requirement
    const accountId = process.env.STRIPE_CONNECT_ACCOUNT_ID;
    if (!accountId) {
      return {
        receivable: false,
        configuredRail: 'STRIPE_CONNECT',
        accountLinked: false,
        onboardingComplete: false,
        countryAccepted: false,
        blockerReason: `No Stripe Connect account configured (STRIPE_CONNECT_ACCOUNT_ID). Cannot receive payouts from ${provider}.`,
      };
    }
    return {
      receivable: true,
      configuredRail: 'STRIPE_CONNECT',
      accountLinked: true,
      onboardingComplete: true, // TODO: verify via Stripe API
      countryAccepted: true,    // TODO: verify via Stripe API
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
