/**
 * Sales & Revenue Agent — Core Domain Types
 * System: Autonomous AI Sales & Revenue Agent (FSI Digital + TwinGenie)
 *
 * ISOLATION: These types are entirely separate from the Hunter (Zero-Cash) types.
 * Never mix sales revenue with Hunter speculative values.
 *
 * MVP OBJECTIVE: One genuine FSI Digital sale attributable to one real AI
 * conversation and verified by a real PayPal PAYMENT.CAPTURE.COMPLETED transaction.
 */

// ─── Product Types ───────────────────────────────────────────────

export type ProductStatus = 'LIVE' | 'PRELAUNCH' | 'DISABLED';

export type ProductContentType =
  | 'FREE_INFORMATION'
  | 'FREE_TOOL'
  | 'LEAD_MAGNET'
  | 'PAID_PRODUCT'
  | 'PAID_SERVICE'
  | 'SUBSCRIPTION'
  | 'CONSULTATION'
  | 'AFFILIATE_OFFER';

/** Crawled facts require owner approval before the agent may use them. */
export type ApprovalStatus = 'CRAWLED' | 'APPROVED' | 'REJECTED';

export type SalesMode = 'SALES_DRY_RUN' | 'SALES_INBOUND_LIVE' | 'SALES_LIVE';

export type AcquisitionMode = 'INBOUND' | 'OUTBOUND';

export interface SalesProduct {
  id: string;
  name: string;
  slug: string;              // 'fsi-digital' | 'twingenie'
  status: ProductStatus;
  salesEnabled: boolean;
  description: string;
  websiteUrl: string;
  storeUrl?: string;         // Google Play URL for TwinGenie
  defaultCurrency: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductKnowledgeEntry {
  id: string;
  productId: string;
  url: string;
  title: string;
  contentType: ProductContentType;
  topic: string;
  country?: string;
  provinceState?: string;
  industry?: string;
  eligibility?: string;
  pricing?: string;
  freeOrPaid: 'FREE' | 'PAID';
  callToAction?: string;
  contentSummary?: string;
  sourceEvidence?: string;
  /** Crawled data requires owner approval before agent may quote it. */
  approvalStatus: ApprovalStatus;
  crawledAt: string;
  updatedAt: string;
}

// ─── Agent Capability Permissions ────────────────────────────────

/**
 * Server-side capability registry. The LLM does NOT decide its own permissions.
 * Every agent action is checked: requested_action → registry → allowed? → execute.
 */
export const AGENT_CAPABILITIES = {
  ALLOWED: [
    'EXPLAIN_PRODUCTS',
    'ANSWER_QUESTIONS',
    'QUALIFY_LEADS',
    'RECOMMEND_PRODUCTS',
    'FOLLOW_UP',
    'SEND_CHECKOUT_LINKS',
    'RECORD_CONVERSATIONS',
    'COLLECT_INTEREST',
  ] as const,
  FORBIDDEN: [
    'CHANGE_PRICE',
    'INVENT_DISCOUNTS',
    'ISSUE_REFUNDS',
    'CHANGE_PAYMENT_DESTINATION',
    'MODIFY_FINANCIAL_LEDGER',
    'PROMISE_OUTCOMES',
    'ALTER_TERMS',
    'CREATE_LEGAL_COMMITMENTS',
    'APPROVE_PRODUCT_FACTS',
    'MODIFY_AGENT_PERMISSIONS',
  ] as const,
} as const;

export type AllowedCapability = typeof AGENT_CAPABILITIES.ALLOWED[number];
export type ForbiddenCapability = typeof AGENT_CAPABILITIES.FORBIDDEN[number];

// ─── Prospect Types ──────────────────────────────────────────────

export type ConsentStatus = 'OPTED_IN' | 'IMPLICIT' | 'OPTED_OUT' | 'DO_NOT_CONTACT';

export type ProspectSource =
  | 'WEBSITE_CHAT'
  | 'CONTACT_FORM'
  | 'EMAIL_OPTIN'
  | 'PARTNER_REFERRAL'
  | 'SOCIAL_PERMITTED'
  | 'INBOUND_LEAD'
  | 'NEWSLETTER'
  | 'MANUAL';

export interface Prospect {
  id: string;
  source: ProspectSource;
  consentStatus: ConsentStatus;
  email?: string;
  name?: string;
  company?: string;
  country?: string;
  industry?: string;
  companySize?: string;
  need?: string;
  productInterest?: string;
  intentScore: number;
  qualificationScore: number;
  salesScore: number;
  conversationState: ConversationState;
  lastContactAt?: string;
  nextFollowupAt?: string;
  totalFollowups: number;
  maxFollowupsReached: boolean;
  createdAt: string;
  updatedAt: string;
}

// ─── Conversation Types ──────────────────────────────────────────

export type ConversationState =
  | 'NEW'
  | 'ENGAGED'
  | 'QUALIFYING'
  | 'QUALIFIED'
  | 'PRODUCT_RECOMMENDED'
  | 'OBJECTION'
  | 'CHECKOUT_INTENT'
  | 'CHECKOUT_STARTED'
  | 'CHECKOUT_ABANDONED'
  | 'PURCHASE_PENDING'
  | 'PURCHASE_CONFIRMED'
  | 'POST_PURCHASE'
  | 'LOST'
  | 'UNQUALIFIED'
  | 'DO_NOT_CONTACT';

export type FunnelStage =
  | 'DISCOVER'
  | 'QUALIFY'
  | 'ENGAGE'
  | 'UNDERSTAND_NEED'
  | 'RECOMMEND'
  | 'EDUCATE'
  | 'HANDLE_OBJECTION'
  | 'CALL_TO_ACTION'
  | 'CHECKOUT'
  | 'PAYMENT'
  | 'CONFIRM'
  | 'FOLLOW_UP'
  | 'RETENTION';

export type MessageRole = 'AGENT' | 'PROSPECT' | 'SYSTEM';

export interface Conversation {
  id: string;
  prospectId: string;
  productId?: string;
  channel: ChannelType;
  state: ConversationState;
  funnelStage: FunnelStage;
  messageCount: number;
  lastMessageAt: string;
  agentSessionId: string;
  summary?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationMessage {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

// ─── Sales Opportunity Types ─────────────────────────────────────

export type SalesOpportunityStatus =
  | 'IDENTIFIED'
  | 'QUALIFIED'
  | 'ENGAGED'
  | 'RECOMMENDED'
  | 'CHECKOUT_STARTED'
  | 'CHECKOUT_ABANDONED'
  | 'CONVERTED'
  | 'LOST'
  | 'DISQUALIFIED';

export interface SalesOpportunity {
  id: string;
  prospectId: string;
  productId: string;
  conversationId?: string;
  intentScore: number;
  fitScore: number;
  urgencyScore: number;
  purchaseProbability: number;
  frictionScore: number;
  salesScore: number;
  recommendedOffer?: string;
  status: SalesOpportunityStatus;
  createdAt: string;
  updatedAt: string;
}

// ─── Order & Payment Types ───────────────────────────────────────

export type PaymentProvider = 'PAYPAL' | 'STRIPE' | 'GOOGLE_PLAY' | 'MANUAL';

export type PaymentStatus =
  | 'CHECKOUT_STARTED'
  | 'CHECKOUT_ABANDONED'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_CONFIRMED'     // ← ONLY this counts as revenue
  | 'PAYMENT_FAILED'
  | 'REFUNDED'
  | 'CHARGEBACK';

export type OrderStatus =
  | 'CREATED'
  | 'CHECKOUT_STARTED'
  | 'CHECKOUT_ABANDONED'
  | 'PAYMENT_PENDING'
  | 'COMPLETED'
  | 'REFUNDED'
  | 'CHARGEBACK'
  | 'CANCELLED';

export interface SalesOrder {
  id: string;
  prospectId: string;
  productId: string;
  conversationId?: string;
  opportunityId?: string;
  provider: PaymentProvider;
  providerTransactionId?: string;
  providerOrderId?: string;
  productName: string;
  amount: number;
  currency: string;
  fees: number;
  netAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  checkoutUrl?: string;
  // Attribution
  firstTouchSource?: ChannelType;
  lastTouchSource?: ChannelType;
  sourceConversationId?: string;
  agentSessionId?: string;
  sourceCampaign?: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string;
  refundedAt?: string;
}

// ─── Revenue Ledger Types (Immutable, Event-Sourced) ─────────────

/**
 * Revenue events are NEVER updated. Net revenue is always DERIVED from
 * the event history. This makes financial auditing much stronger.
 *
 * Net Revenue = SUM(CONFIRMED_REVENUE) - SUM(REFUND) - SUM(CHARGEBACK) ± SUM(ADJUSTMENT)
 */
export type RevenueEventType =
  | 'CONFIRMED_REVENUE'
  | 'REFUND'
  | 'CHARGEBACK'
  | 'ADJUSTMENT';

export interface SalesRevenueEvent {
  id: string;
  orderId: string;
  productId: string;
  provider: PaymentProvider;
  providerTransactionId: string;
  /** Unique: (provider, providerTransactionId, eventType) — DB enforced */
  eventType: RevenueEventType;
  amount: number;
  fees: number;
  netAmount: number;
  currency: string;
  // Attribution
  prospectId?: string;
  conversationId?: string;
  agentSessionId?: string;
  channel?: ChannelType;
  campaign?: string;
  // Verification
  verifiedAt: string;
  verificationMethod: 'WEBHOOK' | 'API_POLL' | 'MANUAL';
  webhookEventId?: string;     // PayPal event ID for idempotency
  notes?: string;
  createdAt: string;
}

export interface SalesRevenueSummary {
  grossRevenue: number;
  totalFees: number;
  totalRefunds: number;
  totalChargebacks: number;
  netRevenue: number;
  fsiDigitalRevenue: number;
  twinGenieRevenue: number;
  orderCount: number;
  refundCount: number;
  chargebackCount: number;
}

// ─── Channel Types ───────────────────────────────────────────────

export type ChannelType =
  | 'WEBSITE_CHAT'
  | 'EMAIL'
  | 'CONTACT_FORM'
  | 'OPTIN_LEADS'
  | 'PARTNER_LEADS'
  | 'SOCIAL_PERMITTED'
  | 'FUTURE';

export interface ChannelConfig {
  id: string;
  channelType: ChannelType;
  name: string;
  enabled: boolean;
  canDiscover: boolean;
  canContact: boolean;
  canFollowUp: boolean;
  automationAllowed: boolean;
  rateLimit: number;
  consentRequirement: 'OPT_IN' | 'IMPLICIT' | 'EXPLICIT';
  createdAt: string;
  updatedAt: string;
}

// ─── Follow-up Types (Configurable, Policy-Driven) ───────────────

export type FollowUpStatus = 'SCHEDULED' | 'SENT' | 'SKIPPED' | 'CANCELLED';

export interface FollowUpPolicy {
  id: string;
  productId?: string;
  /** Days after last contact for each follow-up step, e.g. [0, 1, 3, 7] */
  sequence: number[];
  maxFollowups: number;
  cooldownHours: number;
  immediateFollowupEnabled: boolean;
}

export interface FollowUp {
  id: string;
  prospectId: string;
  conversationId?: string;
  channel: ChannelType;
  scheduledAt: string;
  sentAt?: string;
  status: FollowUpStatus;
  sequenceStep: number;
  messageVariantId?: string;
  subject?: string;
  content: string;
  createdAt: string;
}

// ─── Objection Types ─────────────────────────────────────────────

export type ObjectionCategory =
  | 'TOO_EXPENSIVE'
  | 'NOT_SURE_IT_WORKS'
  | 'NEED_MORE_INFORMATION'
  | 'NEED_TO_COMPARE'
  | 'NOT_ELIGIBLE'
  | 'NOT_NOW'
  | 'TRUST_CONCERN'
  | 'PRIVACY_CONCERN'
  | 'FEATURE_CONCERN'
  | 'PAYMENT_CONCERN';

export interface Objection {
  id: string;
  conversationId: string;
  prospectId: string;
  category: ObjectionCategory;
  originalMessage: string;
  agentResponse: string;
  resolved: boolean;
  createdAt: string;
}

// ─── Sales Settings Types ────────────────────────────────────────

export interface SalesSettings {
  id: string;
  // Product enables
  fsiDigitalEnabled: boolean;
  twinGenieEnabled: boolean;
  twinGeniePublicStatus: ProductStatus;
  // Mode: DRY_RUN → INBOUND_LIVE → LIVE
  salesMode: SalesMode;
  acquisitionMode: AcquisitionMode;
  salesAgentPaused: boolean;
  // Operating limits
  maxNewProspectsPerDay: number;
  maxOutboundConversationsPerDay: number;
  maxFollowupsPerDay: number;
  maxMessagesPerProspect: number;
  maxAiSpendPerDay: number;
  // Follow-up (deferred activation — only after proven conversion)
  followupEnabled: boolean;
  // Cost governor
  costGovernorEnabled: boolean;
  costGovernorMinSampleSize: number;
  costGovernorMinObservationDays: number;
  // Alerts
  alertWebhookUrl?: string;
  updatedAt: string;
}

// ─── Daily Metrics Types ─────────────────────────────────────────

export interface SalesDailyMetrics {
  date: string;
  prospectsDiscovered: number;
  prospectsQualified: number;
  conversations: number;
  productRecommendations: number;
  checkoutStarts: number;
  checkoutAbandoned: number;
  purchases: number;
  refunds: number;
  chargebacks: number;
  grossRevenue: number;
  fees: number;
  netRevenue: number;
  aiCost: number;
  totalCost: number;
  netContribution: number;
}

// ─── AI Cost Tracking Types ──────────────────────────────────────

export interface AiCostEntry {
  id: string;
  timestamp: string;
  model: string;
  tokensInput: number;
  tokensOutput: number;
  cost: number;
  purpose: string;
  prospectId?: string;
  conversationId?: string;
}

// ─── Alert Types ─────────────────────────────────────────────────

export type AlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export type AlertType =
  | 'HIGH_INTENT_PROSPECT'
  | 'CUSTOMER_PURCHASE'
  | 'REFUND'
  | 'CHARGEBACK'
  | 'SALES_AGENT_ERROR'
  | 'PAYMENT_WEBHOOK_FAILURE'
  | 'DAILY_LIMIT_REACHED'
  | 'AI_BUDGET_EXCEEDED'
  | 'CHANNEL_NEGATIVE_ROI';

export interface SalesAlert {
  id: string;
  timestamp: string;
  severity: AlertSeverity;
  alertType: AlertType;
  title: string;
  details: string;
  productId?: string;
  prospectId?: string;
  orderId?: string;
  acknowledged: boolean;
  acknowledgedAt?: string;
}

// ─── Strategy Types ──────────────────────────────────────────────

export interface ProductStrategy {
  productId: string;
  targetCustomer: string;
  problems: string[];
  valueProposition: string;
  qualificationRules: string[];
  approvedClaims: string[];
  approvedProducts: string[];
  pricing: string;
  checkoutUrl: string;
  followupPolicy: FollowUpPolicy;
  successMetrics: string[];
}

// ─── Intent Classification ──────────────────────────────────────

export type IntentClassification =
  | 'VERY_LOW'   // 0-20
  | 'LOW'        // 21-40
  | 'MODERATE'   // 41-60
  | 'HIGH'       // 61-80
  | 'VERY_HIGH'; // 81-100

export interface IntentResult {
  score: number;
  classification: IntentClassification;
  signals: string[];
}

export interface QualificationFactors {
  problem: number;
  goal: number;
  urgency: number;
  budget: number;
  geography: number;
  industry: number;
  companySize: number;
  useCase: number;
  existingSolution: number;
  purchaseReadiness: number;
}

export interface QualificationResult {
  score: number;
  factors: QualificationFactors;
  nextQuestion?: string;
  isQualified: boolean;
}

export interface RoutingResult {
  productId: string | null;
  confidence: number;
  reason: string;
  offer?: string;
}
