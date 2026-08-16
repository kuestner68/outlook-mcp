/**
 * LinkedIn digest module.
 *
 * LinkedIn does not expose a personal home-feed API. This module
 * summarizes LinkedIn notification email in Outlook and pasted feed items.
 */
const handleLinkedInEmailDigest = require('./digest-from-email');
const handleLinkedInSummarizeFeed = require('./summarize-feed');
const handleLinkedInSetupInbox = require('./setup');

const linkedinTools = [
  {
    name: 'linkedin-setup-inbox',
    description: 'Create a LinkedIn mail folder and an Outlook rule that files mail from linkedin.com. First step for a daily LinkedIn digest. Does not log into LinkedIn and does not need a LinkedIn password.',
    inputSchema: {
      type: 'object',
      properties: {
        folder: {
          type: 'string',
          description: 'Mail folder name (default: LinkedIn)'
        },
        language: {
          type: 'string',
          description: 'Response language: de (default) or en',
          enum: ['de', 'en']
        }
      },
      required: []
    },
    handler: handleLinkedInSetupInbox
  },
  {
    name: 'linkedin-email-digest',
    description: 'Summarize recent LinkedIn notification, message, job, and news emails from Outlook. Use this for a continuous digest. This is not the algorithmic LinkedIn home feed (LinkedIn does not offer that via a public API).',
    inputSchema: {
      type: 'object',
      properties: {
        hours: {
          type: 'number',
          description: 'Look-back window in hours (default: 24, max: 168)'
        },
        folder: {
          type: 'string',
          description: 'Mail folder to read (default: LinkedIn). Falls back to inbox search if empty.'
        },
        count: {
          type: 'number',
          description: 'Maximum emails to include (default: 40, max: 50)'
        },
        language: {
          type: 'string',
          description: 'Digest language: de (default) or en',
          enum: ['de', 'en']
        },
        includeBodies: {
          type: 'boolean',
          description: 'Fetch full sanitized bodies for up to 10 emails (useful for newsletters). Default: false'
        },
        fallbackToInbox: {
          type: 'boolean',
          description: 'If the LinkedIn folder is empty, search inbox for from:linkedin.com (default: true)'
        },
        maxItems: {
          type: 'number',
          description: 'Maximum items to list in the digest (default: 40)'
        }
      },
      required: []
    },
    handler: handleLinkedInEmailDigest
  },
  {
    name: 'linkedin-summarize-feed',
    description: 'Summarize LinkedIn posts or feed items you paste in. Use this for the real home feed, which cannot be fetched via API. Separate items with a blank line or ---, or pass a JSON array.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'Pasted posts or notifications, separated by a blank line or ---'
        },
        items: {
          description: 'JSON array or JSON string of items with author, text, company, date, type, url'
        },
        language: {
          type: 'string',
          description: 'Digest language: de (default) or en',
          enum: ['de', 'en']
        },
        maxItems: {
          type: 'number',
          description: 'Maximum items to list in the digest (default: 40)'
        }
      },
      required: []
    },
    handler: handleLinkedInSummarizeFeed
  }
];

module.exports = {
  linkedinTools,
  handleLinkedInEmailDigest,
  handleLinkedInSummarizeFeed,
  handleLinkedInSetupInbox
};
