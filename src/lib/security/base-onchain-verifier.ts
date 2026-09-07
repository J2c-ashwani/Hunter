import { SafeHttpClient } from '../engine/http-client';

export interface BaseOnChainCheckInput {
  txHash: string;
  expectedPayTo: string;
  expectedPayer?: string;
  expectedAtomicAmount?: number | string; // default: 2,000,000 (6 decimals = $2.00)
  rpcUrl?: string; // default: 'https://mainnet.base.org'
}

export interface BaseOnChainCheckResult {
  verified: boolean;
  txHash: string;
  chainId: number;
  blockNumber?: number;
  confirmations?: number;
  receiptStatus: 'SUCCESS' | 'REVERTED' | 'NOT_FOUND' | 'INVALID_FORMAT';
  usdcContractVerified: boolean;
  usdcTransferFound: boolean;
  fromAddress?: string;
  toAddress?: string;
  transferredAtomicAmount?: string;
  isCorrectAmount: boolean;
  isCorrectPayTo: boolean;
  blockerReasons: string[];
}

export class BaseOnChainVerifier {
  public static readonly DEFAULT_BASE_RPC = 'https://mainnet.base.org';
  public static readonly BASE_CHAIN_ID = 8453;
  public static readonly BASE_NATIVE_USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
  public static readonly ERC20_TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

  /**
   * Independently verify a settlement transaction hash on Base mainnet.
   * Performs zero-trust verification of:
   * 1. Transaction existence on Base (chainId 8453)
   * 2. Transaction success (receipt.status == '0x1')
   * 3. Block confirmation count > 0
   * 4. Native USDC contract emitting Transfer event
   * 5. Destination address strictly matching Hunter payTo
   * 6. Transferred amount strictly matching 2,000,000 atomic units ($2.00 USDC)
   */
  public static async verifyTransaction(input: BaseOnChainCheckInput): Promise<BaseOnChainCheckResult> {
    const rawHash = (input.txHash || '').trim();
    const rpcUrl = input.rpcUrl || process.env.BASE_RPC_URL || this.DEFAULT_BASE_RPC;
    const expectedPayTo = input.expectedPayTo.trim().toLowerCase();
    const expectedAtomicUnits = (input.expectedAtomicAmount ?? 2000000).toString();

    const result: BaseOnChainCheckResult = {
      verified: false,
      txHash: rawHash,
      chainId: this.BASE_CHAIN_ID,
      receiptStatus: 'INVALID_FORMAT',
      usdcContractVerified: false,
      usdcTransferFound: false,
      isCorrectAmount: false,
      isCorrectPayTo: false,
      blockerReasons: [],
    };

    // 1. Validate EVM 32-byte Transaction Hash Format
    const isValidEvmHash = /^0x[a-fA-F0-9]{64}$/.test(rawHash);
    if (!isValidEvmHash) {
      result.receiptStatus = 'INVALID_FORMAT';
      result.blockerReasons.push(
        `SYNTHETIC_OR_MALFORMED_HASH: Transaction hash '${rawHash}' is a test/facilitator reference, not a 32-byte EVM transaction hash.`
      );
      return result;
    }

    // 2. Query Base Mainnet RPC
    try {
      // Step 2a: Verify Chain ID
      const chainIdRes = await this.callRpc(rpcUrl, 'eth_chainId', []);
      const chainIdNumber = chainIdRes ? parseInt(chainIdRes, 16) : 0;
      if (chainIdNumber !== this.BASE_CHAIN_ID) {
        result.blockerReasons.push(`CHAIN_ID_MISMATCH: Connected RPC reports chainId ${chainIdNumber}, expected ${this.BASE_CHAIN_ID} (Base).`);
        return result;
      }

      // Step 2b: Get Latest Block Number
      const blockNumRes = await this.callRpc(rpcUrl, 'eth_blockNumber', []);
      const currentBlock = blockNumRes ? parseInt(blockNumRes, 16) : 0;

      // Step 2c: Query Transaction Receipt
      const receipt = await this.callRpc(rpcUrl, 'eth_getTransactionReceipt', [rawHash]);
      if (!receipt) {
        result.receiptStatus = 'NOT_FOUND';
        result.blockerReasons.push(`TX_NOT_FOUND_ON_CHAIN: Transaction hash '${rawHash}' was not found in Base mainnet blocks.`);
        return result;
      }

      // Step 2d: Verify Transaction Status
      const statusHex = receipt.status;
      if (statusHex !== '0x1') {
        result.receiptStatus = 'REVERTED';
        result.blockerReasons.push(`TX_EXECUTION_REVERTED: Transaction failed on-chain (status = ${statusHex}).`);
        return result;
      }
      result.receiptStatus = 'SUCCESS';

      // Step 2e: Verify Confirmations
      const txBlock = parseInt(receipt.blockNumber, 16);
      result.blockNumber = txBlock;
      result.confirmations = currentBlock >= txBlock ? currentBlock - txBlock + 1 : 0;
      if (result.confirmations < 1) {
        result.blockerReasons.push(`TX_UNCONFIRMED: Transaction is not yet included in a confirmed block.`);
        return result;
      }

      // 3. Inspect Event Logs for Native USDC Transfer
      const logs = Array.isArray(receipt.logs) ? receipt.logs : [];
      let matchedTransfer = false;

      for (const log of logs) {
        const emitter = (log.address || '').toLowerCase();
        const topics = Array.isArray(log.topics) ? log.topics : [];

        // Check if log is emitted by native Base USDC
        if (emitter === this.BASE_NATIVE_USDC) {
          result.usdcContractVerified = true;

          // Check if topic[0] is ERC-20 Transfer
          if (topics[0]?.toLowerCase() === this.ERC20_TRANSFER_TOPIC) {
            result.usdcTransferFound = true;

            // Extract from (topic 1) and to (topic 2)
            const rawFrom = topics[1] ? '0x' + topics[1].slice(-40).toLowerCase() : '';
            const rawTo = topics[2] ? '0x' + topics[2].slice(-40).toLowerCase() : '';

            // Extract transferred amount from log data
            let transferredUnits = '0';
            try {
              transferredUnits = BigInt(log.data).toString();
            } catch {
              transferredUnits = '0';
            }

            result.fromAddress = rawFrom;
            result.toAddress = rawTo;
            result.transferredAtomicAmount = transferredUnits;

            const isPayToMatch = rawTo === expectedPayTo;
            const isAmountMatch = transferredUnits === expectedAtomicUnits;

            result.isCorrectPayTo = isPayToMatch;
            result.isCorrectAmount = isAmountMatch;

            if (input.expectedPayer && rawFrom !== input.expectedPayer.toLowerCase()) {
              result.blockerReasons.push(`PAYER_MISMATCH: USDC transfer from '${rawFrom}', expected '${input.expectedPayer}'.`);
              continue;
            }

            if (!isPayToMatch) {
              result.blockerReasons.push(`PAYTO_MISMATCH: USDC transfer destination '${rawTo}' does not match expected Hunter payTo '${expectedPayTo}'.`);
              continue;
            }

            if (!isAmountMatch) {
              result.blockerReasons.push(`AMOUNT_MISMATCH: USDC transfer amount ${transferredUnits} does not match expected ${expectedAtomicUnits}.`);
              continue;
            }

            matchedTransfer = true;
            break;
          }
        }
      }

      if (!result.usdcContractVerified) {
        result.blockerReasons.push(`NO_USDC_CONTRACT_INTERACTION: Transaction did not interact with Base USDC contract (${this.BASE_NATIVE_USDC}).`);
      } else if (!result.usdcTransferFound) {
        result.blockerReasons.push(`NO_USDC_TRANSFER_LOG: No ERC-20 Transfer event emitted by Base USDC contract.`);
      }

      result.verified = matchedTransfer && result.receiptStatus === 'SUCCESS';
      return result;
    } catch (err) {
      result.blockerReasons.push(`RPC_COMMUNICATION_ERROR: ${(err as Error).message}`);
      return result;
    }
  }

  /**
   * Helper to perform an RPC request via SafeHttpClient.
   */
  private static async callRpc(rpcUrl: string, method: string, params: any[]): Promise<any> {
    const res = await SafeHttpClient.safeFetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      timeoutMs: 6000,
    });

    if (!res.ok || !res.text) {
      throw new Error(`RPC call ${method} failed with HTTP ${res.status}`);
    }

    const data = JSON.parse(res.text);
    if (data.error) {
      throw new Error(data.error.message || `RPC error in ${method}`);
    }

    return data.result;
  }
}
