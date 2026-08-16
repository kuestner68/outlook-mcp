/**
 * Build a LinkedIn digest from Outlook emails sent by LinkedIn.
 *
 * LinkedIn does not offer a personal home-feed API. Notification and
 * news emails are the supported continuous source in this server.
 */
const config = require('../config');
const { callGraphAPI, callGraphAPIPaginated } = require('../utils/graph-api');
const { ensureAuthenticated } = require('../auth');
const { resolveFolderPath } = require('../email/folder-utils');
const { processHtmlEmail } = require('../utils/html-sanitizer');
const { isLinkedInSender } = require('./classify');
const { normalizeItem, summarizeToMarkdown } = require('./summarize');

const DEFAULT_HOURS = 24;
const MAX_HOURS = 168;
const DEFAULT_COUNT = 40;

/**
 * @param {object} args
 * @returns {object}
 */
async function handleLinkedInEmailDigest(args = {}) {
  const hours = clampHours(args.hours);
  const count = clampCount(args.count);
  const folder = args.folder || config.LINKEDIN_FOLDER_NAME;
  const language = args.language === 'en' ? 'en' : 'de';
  const includeBodies = args.includeBodies === true;
  const fallbackToInbox = args.fallbackToInbox !== false;

  try {
    const accessToken = await ensureAuthenticated();
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    let emails = await fetchLinkedInEmails(accessToken, folder, since, count);

    if (emails.length === 0 && fallbackToInbox && folder.toLowerCase() !== 'inbox') {
      console.error(`No LinkedIn emails in "${folder}", falling back to inbox search`);
      emails = await fetchLinkedInEmails(accessToken, 'inbox', since, count);
    }

    if (includeBodies && emails.length > 0) {
      emails = await attachBodies(accessToken, emails);
    }

    const items = emails.map(emailToItem).filter(Boolean);
    const sourceNote = language === 'en'
      ? 'Source: Outlook emails from LinkedIn (notifications, messages, jobs, news). This is not the algorithmic home feed. LinkedIn does not provide that feed via a public API. For a richer slice, paste posts into `linkedin-summarize-feed`.'
      : 'Quelle: Outlook-Mails von LinkedIn (Benachrichtigungen, Nachrichten, Jobs, News). Das ist nicht der algorithmische Home-Feed. LinkedIn stellt diesen Feed nicht über eine öffentliche API bereit. Für einen dichteren Ausschnitt Beiträge in `linkedin-summarize-feed` einfügen.';

    const markdown = summarizeToMarkdown(
      { language, maxItems: args.maxItems },
      {
        items,
        hours,
        source: `outlook:${folder}`,
        sourceNote
      }
    );

    return {
      content: [{ type: 'text', text: markdown }]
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
        text: `Error building LinkedIn email digest: ${error.message}`
      }]
    };
  }
}

/**
 * @param {string} accessToken
 * @param {string} folder
 * @param {Date} since
 * @param {number} count
 * @returns {Promise<object[]>}
 */
async function fetchLinkedInEmails(accessToken, folder, since, count) {
  const endpoint = await resolveFolderPath(accessToken, folder);
  const sinceIso = since.toISOString();

  if (folder.toLowerCase() === 'inbox') {
    const params = {
      $top: Math.min(50, count),
      $select: config.EMAIL_SELECT_FIELDS,
      $search: '"from:linkedin.com"'
    };
    const response = await callGraphAPIPaginated(accessToken, 'GET', endpoint, params, count);
    return filterSince(response.value || [], since);
  }

  const params = {
    $top: Math.min(50, count),
    $select: config.EMAIL_SELECT_FIELDS,
    $orderby: 'receivedDateTime desc',
    $filter: `receivedDateTime ge ${sinceIso}`
  };

  try {
    const response = await callGraphAPIPaginated(accessToken, 'GET', endpoint, params, count);
    return (response.value || []).filter((email) => {
      const address = email.from?.emailAddress?.address;
      return !address || isLinkedInSender(address);
    });
  } catch (error) {
    console.error(`Folder date filter failed (${error.message}), retrying without $filter`);
    const fallback = {
      $top: Math.min(50, count),
      $select: config.EMAIL_SELECT_FIELDS,
      $orderby: 'receivedDateTime desc'
    };
    const response = await callGraphAPIPaginated(accessToken, 'GET', endpoint, fallback, count);
    return filterSince(response.value || [], since).filter((email) => {
      const address = email.from?.emailAddress?.address;
      return !address || isLinkedInSender(address);
    });
  }
}

/**
 * @param {object[]} emails
 * @param {Date} since
 * @returns {object[]}
 */
function filterSince(emails, since) {
  return emails.filter((email) => {
    if (!email.receivedDateTime) return true;
    return new Date(email.receivedDateTime) >= since;
  });
}

/**
 * Fetch sanitized bodies for a small subset (newsletters / news).
 * @param {string} accessToken
 * @param {object[]} emails
 * @returns {Promise<object[]>}
 */
async function attachBodies(accessToken, emails) {
  const limit = Math.min(emails.length, 10);
  const enriched = [];

  for (let i = 0; i < emails.length; i += 1) {
    const email = emails[i];
    if (i >= limit) {
      enriched.push(email);
      continue;
    }
    try {
      const detail = await callGraphAPI(
        accessToken,
        'GET',
        `me/messages/${encodeURIComponent(email.id)}`,
        null,
        { $select: config.EMAIL_DETAIL_FIELDS }
      );
      enriched.push({ ...email, ...detail });
    } catch (error) {
      console.error(`Could not read LinkedIn email ${email.id}: ${error.message}`);
      enriched.push(email);
    }
  }

  return enriched;
}

/**
 * @param {object} email
 * @returns {object|null}
 */
function emailToItem(email) {
  const from = email.from?.emailAddress || {};
  let text = email.bodyPreview || '';

  if (email.body?.content) {
    if (email.body.contentType === 'html') {
      text = processHtmlEmail(email.body.content, {
        addBoundary: false,
        metadata: {
          from: from.address,
          subject: email.subject,
          date: email.receivedDateTime
        }
      });
    } else {
      text = email.body.content;
    }
  }

  return normalizeItem({
    id: email.id,
    subject: email.subject,
    text,
    bodyPreview: email.bodyPreview,
    from: from.address,
    author: from.name && !/linkedin/i.test(from.name) ? from.name : '',
    date: email.receivedDateTime
  });
}

function clampHours(value) {
  const hours = Number(value);
  if (!Number.isFinite(hours) || hours <= 0) return DEFAULT_HOURS;
  return Math.min(MAX_HOURS, Math.floor(hours));
}

function clampCount(value) {
  const count = Number(value);
  if (!Number.isFinite(count) || count <= 0) return DEFAULT_COUNT;
  return Math.min(config.MAX_RESULT_COUNT, Math.floor(count));
}

module.exports = handleLinkedInEmailDigest;
module.exports.fetchLinkedInEmails = fetchLinkedInEmails;
module.exports.emailToItem = emailToItem;
module.exports.clampHours = clampHours;
module.exports.clampCount = clampCount;
