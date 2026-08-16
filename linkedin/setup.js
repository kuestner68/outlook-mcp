/**
 * Create a LinkedIn mail folder and an inbox rule that files LinkedIn mail.
 */
const config = require('../config');
const { callGraphAPI } = require('../utils/graph-api');
const { ensureAuthenticated } = require('../auth');
const { getFolderIdByName } = require('../email/folder-utils');
const { getInboxRules } = require('../rules/list');

const DEFAULT_FOLDER = () => config.LINKEDIN_FOLDER_NAME;
const RULE_NAME = 'LinkedIn digest';

/**
 * @param {object} args
 * @returns {object}
 */
async function handleLinkedInSetupInbox(args = {}) {
  const folderName = (args.folder && String(args.folder).trim()) || DEFAULT_FOLDER();
  const language = args.language === 'en' ? 'en' : 'de';

  try {
    const accessToken = await ensureAuthenticated();
    const steps = [];

    const folderId = await ensureFolder(accessToken, folderName, steps);
    await ensureRule(accessToken, folderName, folderId, steps);

    const next = language === 'en'
      ? [
          'In LinkedIn: Settings → Communications → Email — keep notifications on (or weekly digest at minimum).',
          `Daily: call \`linkedin-email-digest\` with folder="${folderName}" and hours=24.`,
          'The algorithmic home feed is not available via API. Paste notable posts into `linkedin-summarize-feed` when you want that layer too.'
        ]
      : [
          'In LinkedIn: Einstellungen → Kommunikation → E-Mail — Benachrichtigungen anlassen (mindestens Wochen-Digest).',
          `Täglich: \`linkedin-email-digest\` mit folder="${folderName}" und hours=24 aufrufen.`,
          'Den algorithmischen Home-Feed gibt es nicht per API. Wichtige Beiträge zusätzlich in `linkedin-summarize-feed` einfügen.'
        ];

    const text = [
      language === 'en' ? 'LinkedIn inbox setup' : 'LinkedIn-Posteingang eingerichtet',
      '',
      ...steps.map((step) => `- ${step}`),
      '',
      language === 'en' ? 'Next:' : 'Als Nächstes:',
      ...next.map((line) => `- ${line}`)
    ].join('\n');

    return {
      content: [{ type: 'text', text }]
    };
  } catch (error) {
    if (error.message === 'Authentication required') {
      return {
        content: [{
          type: 'text',
          text: language === 'en'
            ? 'Authentication required. Use the authenticate tool first.'
            : 'Authentifizierung erforderlich. Bitte zuerst das Tool `authenticate` verwenden.'
        }]
      };
    }

    return {
      content: [{
        type: 'text',
        text: `Error setting up LinkedIn inbox: ${error.message}`
      }]
    };
  }
}

/**
 * @param {string} accessToken
 * @param {string} folderName
 * @param {string[]} steps
 * @returns {Promise<string>}
 */
async function ensureFolder(accessToken, folderName, steps) {
  const existing = await getFolderIdByName(accessToken, folderName);
  if (existing) {
    steps.push(`Folder "${folderName}" already exists.`);
    return existing;
  }

  const created = await callGraphAPI(accessToken, 'POST', 'me/mailFolders', {
    displayName: folderName
  });

  if (!created || !created.id) {
    throw new Error(`Could not create folder "${folderName}".`);
  }

  steps.push(`Created folder "${folderName}".`);
  return created.id;
}

/**
 * @param {string} accessToken
 * @param {string} folderName
 * @param {string} folderId
 * @param {string[]} steps
 */
async function ensureRule(accessToken, folderName, folderId, steps) {
  const rules = await getInboxRules(accessToken);
  const already = (rules || []).find((rule) => {
    const name = (rule.displayName || '').toLowerCase();
    return name === RULE_NAME.toLowerCase() || name === `linkedin → ${folderName}`.toLowerCase();
  });

  if (already) {
    steps.push(`Rule "${already.displayName}" already exists.`);
    return;
  }

  const highest = (rules || []).reduce((max, rule) => Math.max(max, rule.sequence || 0), 0);
  const sequence = Math.max(highest + 1, 100);

  const created = await callGraphAPI(
    accessToken,
    'POST',
    'me/mailFolders/inbox/messageRules',
    {
      displayName: RULE_NAME,
      isEnabled: true,
      sequence,
      conditions: {
        senderContains: ['linkedin.com']
      },
      actions: {
        moveToFolder: folderId
      }
    }
  );

  if (!created || !created.id) {
    throw new Error('Could not create the LinkedIn inbox rule.');
  }

  steps.push(`Created rule "${RULE_NAME}" (sender contains linkedin.com → ${folderName}).`);
}

module.exports = handleLinkedInSetupInbox;
module.exports.ensureFolder = ensureFolder;
module.exports.ensureRule = ensureRule;
