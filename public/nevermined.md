# Nevermined x402 Integration Guide: Hunter PR Audit API

Hunter exposes an autonomous pull-request analysis engine designed for developer tools, AI coding agents, and CI pipelines.

## Endpoints

- **Dedicated Nevermined Endpoint**: `POST https://pasteur-hunter-service.onrender.com/api/paid/pr-audit/nevermined`
- **Central Multi-Rail Router**: `POST https://pasteur-hunter-service.onrender.com/api/paid/pr-audit`

---

## How to Call the Service Programmatically

### 1. Requesting Access (HTTP 402 Challenge)
Make a POST request without a payment header to receive the payment specification:

```bash
curl -i -X POST https://pasteur-hunter-service.onrender.com/api/paid/pr-audit/nevermined \
  -H "Content-Type: application/json" \
  -d '{"repoUrl": "https://github.com/example/project", "prNumber": 42}'
```

Response:
```http
HTTP/1.1 402 Payment Required
X-402-Price: 2.00 USD
X-402-Asset: USDC
X-Payment-Required: payment-signature

{
  "error": "Payment Required",
  "paymentRequirement": {
    "protocol": "nevermined-x402",
    "amount": 2.0,
    "currency": "USD",
    "paymentHeader": "payment-signature",
    "neverminedPlanId": "did:nv:plan-hunter-pr-audit-v1",
    "endpoint": "https://pasteur-hunter-service.onrender.com/api/paid/pr-audit/nevermined"
  }
}
```

### 2. Settling via Nevermined Payments SDK
In TypeScript / Node.js using `@nevermined-io/payments`:

```typescript
import { Payments } from '@nevermined-io/payments';

const payments = Payments.getInstance({
  nvmApiKey: process.env.NVM_API_KEY,
  environment: 'live',
});

// Obtain x402 access token for Hunter PR Audit Plan
const token = await payments.plans.getAccessToken('did:nv:plan-hunter-pr-audit-v1');

// Call Hunter PR Audit endpoint
const response = await fetch('https://pasteur-hunter-service.onrender.com/api/paid/pr-audit/nevermined', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'payment-signature': token,
  },
  body: JSON.stringify({
    repoUrl: 'https://github.com/example/project',
    prNumber: 42,
  }),
});

const auditResult = await response.json();
console.log('Audit Findings:', auditResult.audit);
console.log('Settlement Receipt:', auditResult.settlement.settlementReference);
```

### 3. Idempotency & Retries
Hunter provides strict server-side idempotency. If your network connection drops after payment authorization, re-sending the same `payment-signature` token with the same repository and PR number returns the cached audit result and receipt instantly without double-charging or re-running compute.
