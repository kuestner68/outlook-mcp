/**
 * Summarize pasted or structured LinkedIn feed items.
 */
const { parseItems, summarizeToMarkdown } = require('./summarize');

/**
 * @param {object} args
 * @returns {object}
 */
async function handleLinkedInSummarizeFeed(args = {}) {
  const language = args.language === 'en' ? 'en' : 'de';
  const items = parseItems(args);

  if (items.length === 0) {
    const text = language === 'en'
      ? 'No feed items found. Pass `items` as a JSON array (author, text, company, date) or paste posts in `text` (separate items with a blank line or ---).'
      : 'Keine Feed-Einträge gefunden. `items` als JSON-Array (author, text, company, date) übergeben oder Beiträge in `text` einfügen (Einträge durch Leerzeile oder --- trennen).';
    return {
      content: [{ type: 'text', text }]
    };
  }

  const sourceNote = language === 'en'
    ? 'Source: items you provided. Use this when you want the real home-feed conversation, not only LinkedIn notification email.'
    : 'Quelle: von dir übergebene Einträge. So erfasst du die echte Home-Feed-Diskussion, nicht nur LinkedIn-Benachrichtigungsmails.';

  const markdown = summarizeToMarkdown(args, {
    items,
    source: 'pasted-feed',
    sourceNote
  });

  return {
    content: [{ type: 'text', text: markdown }]
  };
}

module.exports = handleLinkedInSummarizeFeed;
