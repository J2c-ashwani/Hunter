/**
 * BazaarMetadataBuilder (Wave 2, P0-3)
 * System: Autonomous Revenue Operating System
 *
 * Constructs the canonical Bazaar discovery extension metadata for x402 v2 endpoints.
 * Conforms to the official x402 extension specification (info + schema)
 * recognized by the Coinbase Developer Platform Bazaar and Agentic.Market indexer.
 */

export interface BazaarInfoExtension {
  title: string;
  description: string;
  category: string;
  version?: string;
  author?: string;
  tags?: string[];
}

export interface BazaarSchemaExtension {
  input: {
    type: 'object';
    required: string[];
    properties: Record<string, {
      type: string;
      description: string;
      example?: any;
    }>;
  };
  output: {
    type: 'object';
    properties: Record<string, {
      type: string;
      description: string;
    }>;
  };
}

export interface BazaarExtensionPayload {
  info: BazaarInfoExtension;
  schema: BazaarSchemaExtension;
}

export class BazaarMetadataBuilder {
  /**
   * Build the canonical Bazaar discovery extension declaration for the PR Audit endpoint.
   */
  public static buildPRAuditExtension(): { bazaar: BazaarExtensionPayload } {
    return {
      bazaar: {
        info: {
          title: 'Hunter Autonomous PR Security & Regression Audit',
          description: 'Autonomous AI-powered engineering audit that verifies GitHub pull requests for regressions, contract breaking changes, test coverage gaps, and security vulnerabilities before merge.',
          category: 'developer-tools',
          version: '2.0.0',
          author: 'Hunter Revenue OS',
          tags: ['github', 'code-review', 'security', 'regression-testing', 'pr-audit'],
        },
        schema: {
          input: {
            type: 'object',
            required: ['repoUrl', 'prNumber'],
            properties: {
              repoUrl: {
                type: 'string',
                description: 'The target GitHub repository URL (e.g. https://github.com/owner/repo)',
                example: 'https://github.com/facebook/react',
              },
              prNumber: {
                type: 'integer',
                description: 'Pull request number',
                example: 28000,
              },
              prUrl: {
                type: 'string',
                description: 'The target GitHub pull request URL (e.g. https://github.com/owner/repo/pull/123)',
                example: 'https://github.com/facebook/react/pull/28000',
              },
            },
          },
          output: {
            type: 'object',
            properties: {
              auditId: {
                type: 'string',
                description: 'Unique cryptographic identifier of the completed audit record.',
              },
              qualityScore: {
                type: 'number',
                description: 'Overall code health score (0 to 100).',
              },
              findings: {
                type: 'object',
                description: 'Categorized security risks, regression concerns, missing tests, and actionable fixes.',
              },
              economics: {
                type: 'object',
                description: 'Verified settlement and compute expenditure breakdown.',
              },
            },
          },
        },
      },
    };
  }

  /**
   * Wrap the extension payload into the standard x402 v2 extensions object.
   */
  public static buildExtensionsObject(): { extensions: { bazaar: BazaarExtensionPayload } } {
    return {
      extensions: this.buildPRAuditExtension(),
    };
  }

  /**
   * Alias for buildExtensionsObject().
   */
  public static buildExtension(): { extensions: { bazaar: BazaarExtensionPayload } } {
    return this.buildExtensionsObject();
  }
}
