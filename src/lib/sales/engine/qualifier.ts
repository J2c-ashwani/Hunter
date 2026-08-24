import { Prospect, ConversationMessage, QualificationResult, QualificationFactors } from '@/types/sales';

const FUNDING_KEYWORDS = ['grant', 'subsidy', 'government', 'funding', 'cdap', 'program'];
const COUNTRY_MENTIONS = ['canada', 'us', 'usa', 'uk', 'australia', 'ontario', 'alberta', 'bc'];
const INDUSTRY_TERMS = ['retail', 'tech', 'software', 'construction', 'healthcare', 'manufacturing'];
const URGENCY_SIGNALS = ['asap', 'soon', 'immediately', 'urgent', 'now', 'this month'];
const BUDGET_MENTIONS = ['budget', 'cost', '$', 'dollars', 'expensive', 'cheap', 'price'];

/**
 * Evaluates the prospect and conversation history to determine qualification.
 */
export function qualifyProspect(
  prospect: Prospect,
  conversationHistory: ConversationMessage[]
): QualificationResult {
  const factors: QualificationFactors = {
    problem: 0,
    goal: 0,
    urgency: 0,
    budget: 0,
    geography: 0,
    industry: 0,
    companySize: 0,
    useCase: 0,
    existingSolution: 0,
    purchaseReadiness: 0
  };

  const allText = conversationHistory
    .filter(m => m.role === 'PROSPECT')
    .map(m => m.content.toLowerCase())
    .join(' ');
  
  // Baseline extraction from prospect data
  if (prospect.need) {
    factors.problem = 50;
    factors.goal = 50;
  }
  if (prospect.country) factors.geography = 100;
  if (prospect.industry) factors.industry = 100;
  if (prospect.companySize) factors.companySize = 100;

  // Extraction from conversation
  if (FUNDING_KEYWORDS.some(k => allText.includes(k))) {
    factors.problem = Math.max(factors.problem, 80);
    factors.goal = Math.max(factors.goal, 80);
  }
  if (COUNTRY_MENTIONS.some(k => allText.includes(k))) factors.geography = 100;
  if (INDUSTRY_TERMS.some(k => allText.includes(k))) factors.industry = 100;
  if (URGENCY_SIGNALS.some(k => allText.includes(k))) factors.urgency = 80;
  if (BUDGET_MENTIONS.some(k => allText.includes(k))) factors.budget = 70;
  
  // Estimate readiness based on depth of conversation
  const prospectMsgCount = conversationHistory.filter(m => m.role === 'PROSPECT').length;
  factors.purchaseReadiness = Math.min(prospectMsgCount * 10, 80);
  
  const intentScore = prospect.intentScore || 0;
  
  const scoreRaw = 
    (factors.problem + factors.goal) / 2 * 0.3 +
    factors.geography * 0.15 +
    factors.urgency * 0.2 +
    factors.budget * 0.15 +
    factors.purchaseReadiness * 0.2;
    
  const fit = (factors.problem + factors.geography + factors.industry) / 3;
  const productMatch = fit; // simplified
  const friction = 10;
  
  // Combined sales score
  // salesScore = (intent*0.25 + fit*0.2 + urgency*0.15 + productMatch*0.2 + purchaseReadiness*0.15 - friction*0.05)
  const salesScore = (
    intentScore * 0.25 + 
    fit * 0.2 + 
    factors.urgency * 0.15 + 
    productMatch * 0.2 + 
    factors.purchaseReadiness * 0.15 - 
    friction * 0.05
  );

  const finalScore = Math.max(Math.min(Math.round(scoreRaw), 100), 0);
  const isQualified = finalScore >= 60 && factors.problem > 0 && factors.geography > 0;
  
  // Determine next question adaptively
  let nextQuestion: string | undefined;
  if (factors.problem === 0) {
    nextQuestion = "What specific challenges are you facing right now?";
  } else if (factors.geography === 0) {
    nextQuestion = "Where is your business currently located?";
  } else if (factors.urgency === 0) {
    nextQuestion = "When are you hoping to have a solution in place by?";
  } else if (factors.budget === 0) {
    nextQuestion = "Do you have a budget allocated for this initiative?";
  }

  return {
    score: finalScore,
    factors,
    isQualified,
    nextQuestion
  };
}
