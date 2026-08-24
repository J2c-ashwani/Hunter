import { IntentResult, IntentClassification } from '@/types/sales';

const HIGH_INTENT_SIGNALS = [
  'how much', 'pricing', 'price', 'buy', 'purchase', 'subscribe', 'sign up',
  'get started', 'need this urgently', 'how do i get this', 'where can i buy',
  'ready to', 'checkout', 'payment'
];

const MEDIUM_INTENT_SIGNALS = [
  'features', 'compare', 'eligible', 'qualify', 'help me', 'can you help',
  'interested in', 'tell me about', 'what does it include'
];

const LOW_INTENT_SIGNALS = [
  'what is', 'information', 'learn more', 'curious about', 'just browsing'
];

/**
 * Scores intent based on message content and conversation context.
 */
export function scoreIntent(
  message: string,
  context?: { messageCount?: number; previousScore?: number }
): IntentResult {
  const lowerMsg = message.toLowerCase();
  const signalsDetected: string[] = [];
  let baseScore = 0;

  // Check signals
  for (const sig of HIGH_INTENT_SIGNALS) {
    if (lowerMsg.includes(sig)) {
      signalsDetected.push(sig);
      baseScore = Math.max(baseScore, 70 + Math.floor(Math.random() * 21)); // 70-90
    }
  }

  if (baseScore === 0) {
    for (const sig of MEDIUM_INTENT_SIGNALS) {
      if (lowerMsg.includes(sig)) {
        signalsDetected.push(sig);
        baseScore = Math.max(baseScore, 40 + Math.floor(Math.random() * 26)); // 40-65
      }
    }
  }

  if (baseScore === 0) {
    for (const sig of LOW_INTENT_SIGNALS) {
      if (lowerMsg.includes(sig)) {
        signalsDetected.push(sig);
        baseScore = Math.max(baseScore, 10 + Math.floor(Math.random() * 26)); // 10-35
      }
    }
  }
  
  if (baseScore === 0) {
    baseScore = 5; // Default minimal score
  }

  // Combine with previous score heavily if provided
  let finalScore = baseScore;
  if (context?.previousScore !== undefined) {
    finalScore = Math.max(finalScore, context.previousScore);
  }
  
  // Context boost based on message count (capped at +20)
  if (context?.messageCount && context.messageCount > 1) {
    const boost = Math.min((context.messageCount - 1) * 5, 20);
    finalScore += boost;
  }
  
  finalScore = Math.min(Math.max(finalScore, 0), 100);

  let classification: IntentClassification;
  if (finalScore <= 20) classification = 'VERY_LOW';
  else if (finalScore <= 40) classification = 'LOW';
  else if (finalScore <= 60) classification = 'MODERATE';
  else if (finalScore <= 80) classification = 'HIGH';
  else classification = 'VERY_HIGH';

  return {
    score: finalScore,
    classification,
    signals: Array.from(new Set(signalsDetected))
  };
}
