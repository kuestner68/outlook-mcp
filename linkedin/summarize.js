/**
 * Normalize feed/email items and build a structured digest.
 */
const { classifyType, classifyThemes, extractPerson } = require('./classify');

const TYPE_LABELS = {
  de: {
    comment: 'Kommentare',
    mention: 'Erwähnungen',
    reaction: 'Reaktionen',
    message: 'Nachrichten',
    invitation: 'Einladungen',
    connection: 'Neue Verbindungen',
    share: 'Shares / Reposts',
    post: 'Beiträge im Netzwerk',
    job: 'Jobs',
    profile_view: 'Profilaufrufe',
    news: 'News / Daily Rundown',
    newsletter: 'Newsletter',
    other: 'Sonstiges'
  },
  en: {
    comment: 'Comments',
    mention: 'Mentions',
    reaction: 'Reactions',
    message: 'Messages',
    invitation: 'Invitations',
    connection: 'New connections',
    share: 'Shares / reposts',
    post: 'Network posts',
    job: 'Jobs',
    profile_view: 'Profile views',
    news: 'News / Daily Rundown',
    newsletter: 'Newsletters',
    other: 'Other'
  }
};

const THEME_LABELS = {
  de: {
    ai: 'KI / AI',
    leadership: 'Führung',
    transformation: 'Transformation',
    industry: 'Industrie / Mittelstand',
    sap: 'SAP / ERP',
    careers: 'Karriere / Hiring',
    regulation: 'Regulierung / Governance'
  },
  en: {
    ai: 'AI',
    leadership: 'Leadership',
    transformation: 'Transformation',
    industry: 'Industry / Mittelstand',
    sap: 'SAP / ERP',
    careers: 'Careers / hiring',
    regulation: 'Regulation / governance'
  }
};

/**
 * Parse tool input into a list of item objects.
 * Accepts an array, a JSON string, or a raw text dump.
 * @param {object} args
 * @returns {object[]}
 */
function parseItems(args = {}) {
  if (Array.isArray(args.items)) {
    return args.items.map(normalizeItem).filter(Boolean);
  }

  if (typeof args.items === 'string' && args.items.trim()) {
    try {
      const parsed = JSON.parse(args.items);
      if (Array.isArray(parsed)) {
        return parsed.map(normalizeItem).filter(Boolean);
      }
      if (parsed && typeof parsed === 'object') {
        const item = normalizeItem(parsed);
        return item ? [item] : [];
      }
    } catch {
      return parseTextDump(args.items);
    }
  }

  if (typeof args.text === 'string' && args.text.trim()) {
    return parseTextDump(args.text);
  }

  return [];
}

/**
 * Split a pasted feed dump into items (blank-line or --- separated).
 * @param {string} text
 * @returns {object[]}
 */
function parseTextDump(text) {
  const chunks = String(text)
    .split(/\n\s*(?:---|\*\*\*)\s*\n|\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  return chunks.map((chunk) => {
    const lines = chunk.split('\n').map((line) => line.trim()).filter(Boolean);
    const first = lines[0] || chunk;
    const authorMatch = first.match(/^(?:[-*]\s*)?([^:|–—-]+?)\s*(?:[:|–—-]\s+)(.+)$/);
    if (authorMatch && authorMatch[1].length < 80) {
      return normalizeItem({
        author: authorMatch[1].trim(),
        text: [authorMatch[2], ...lines.slice(1)].join(' ')
      });
    }
    return normalizeItem({ subject: first, text: lines.slice(1).join(' ') || first });
  }).filter(Boolean);
}

/**
 * @param {object} raw
 * @returns {object|null}
 */
function normalizeItem(raw) {
  if (raw == null) return null;
  if (typeof raw === 'string') {
    const text = raw.trim();
    return text ? decorateItem({ text, subject: text }) : null;
  }
  if (typeof raw !== 'object') return null;

  const item = {
    id: raw.id || null,
    subject: raw.subject || raw.title || '',
    text: raw.text || raw.body || raw.bodyPreview || raw.content || '',
    bodyPreview: raw.bodyPreview || '',
    author: raw.author || raw.name || raw.person || '',
    company: raw.company || '',
    from: raw.from || raw.sender || '',
    date: raw.date || raw.receivedDateTime || raw.publishedAt || null,
    url: raw.url || raw.link || null,
    type: raw.type || null
  };

  if (!item.subject && !item.text && !item.bodyPreview) {
    return null;
  }

  return decorateItem(item);
}

/**
 * @param {object} item
 * @returns {object}
 */
function decorateItem(item) {
  const type = classifyType(item);
  const themes = classifyThemes(item);
  const person = extractPerson(item);
  return {
    ...item,
    type,
    themes,
    person
  };
}

/**
 * Build a digest object from normalized items.
 * @param {object[]} items
 * @param {object} options
 * @returns {object}
 */
function buildDigest(items, options = {}) {
  const language = options.language === 'en' ? 'en' : 'de';
  const hours = Number.isFinite(options.hours) ? options.hours : null;
  const source = options.source || 'manual';

  const byType = {};
  const byTheme = {};
  const people = {};

  for (const item of items) {
    if (!byType[item.type]) byType[item.type] = [];
    byType[item.type].push(item);

    for (const theme of item.themes) {
      if (!byTheme[theme]) byTheme[theme] = [];
      byTheme[theme].push(item);
    }

    if (item.person) {
      people[item.person] = (people[item.person] || 0) + 1;
    }
  }

  const actions = suggestActions(items, language);

  return {
    language,
    hours,
    source,
    generatedAt: new Date().toISOString(),
    itemCount: items.length,
    byType,
    byTheme,
    people,
    actions,
    items
  };
}

/**
 * Lightweight, deterministic next-step hints. The MCP host can refine these.
 * @param {object[]} items
 * @param {string} language
 * @returns {string[]}
 */
function suggestActions(items, language) {
  const de = language !== 'en';
  const actions = [];
  const count = (type) => items.filter((item) => item.type === type).length;

  if (count('comment') > 0 || count('mention') > 0) {
    actions.push(de
      ? 'Kommentare und Erwähnungen zuerst beantworten — das sind echte Gesprächsfäden.'
      : 'Reply to comments and mentions first — those are real conversation threads.');
  }
  if (count('message') > 0) {
    actions.push(de
      ? 'Ungelesene LinkedIn-Nachrichten prüfen; Digests fassen oft mehrere Threads zusammen.'
      : 'Check unread LinkedIn messages; digests often collapse several threads.');
  }
  if (count('invitation') > 0) {
    actions.push(de
      ? 'Einladungen sichten: nur annehmen, wenn Kontext oder gemeinsames Thema klar ist.'
      : 'Review invitations; accept only when context or a shared topic is clear.');
  }
  if (count('job') > 0) {
    actions.push(de
      ? 'Job-Alerts nur öffnen, wenn sie zu aktueller Suche oder Marktbeobachtung passen.'
      : 'Open job alerts only if they match an active search or market scan.');
  }
  if (count('news') > 0 || count('newsletter') > 0) {
    actions.push(de
      ? 'News/Newsletter auf 2–3 übernehmbare Thesen für den nächsten eigenen Post reduzieren.'
      : 'Reduce news/newsletters to 2–3 reusable theses for your next post.');
  }
  if (items.some((item) => item.themes.includes('ai') || item.themes.includes('leadership'))) {
    actions.push(de
      ? 'KI- und Führungsbeiträge im Feed eignen sich als Anknüpfung an deine bestehende Linie (Tasks vs. Jobs, Governance).'
      : 'AI and leadership posts are natural hooks for your existing line (tasks vs jobs, governance).');
  }
  if (actions.length === 0 && items.length > 0) {
    actions.push(de
      ? 'Keine klaren Handlungspunkte — Feed als Themenradar nutzen, nicht alles beantworten.'
      : 'No clear action items — treat the feed as a topic radar, not a to-do list.');
  }
  return actions;
}

/**
 * Render digest as markdown.
 * @param {object} digest
 * @param {object} options
 * @returns {string}
 */
function formatDigest(digest, options = {}) {
  const de = digest.language !== 'en';
  const typeLabels = TYPE_LABELS[de ? 'de' : 'en'];
  const themeLabels = THEME_LABELS[de ? 'de' : 'en'];
  const lines = [];

  const windowLabel = digest.hours
    ? (de ? `letzte ${digest.hours}h` : `last ${digest.hours}h`)
    : (de ? 'übergebener Ausschnitt' : 'provided slice');

  lines.push(de
    ? `# LinkedIn-Digest (${windowLabel})`
    : `# LinkedIn digest (${windowLabel})`);
  lines.push('');
  lines.push(de
    ? `Erzeugt: ${digest.generatedAt} · Einträge: ${digest.itemCount} · Quelle: ${digest.source}`
    : `Generated: ${digest.generatedAt} · Items: ${digest.itemCount} · Source: ${digest.source}`);

  if (options.sourceNote) {
    lines.push('');
    lines.push(options.sourceNote);
  }

  if (digest.itemCount === 0) {
    lines.push('');
    lines.push(de
      ? 'Keine Einträge im gewählten Zeitraum. Prüfe LinkedIn-E-Mail-Benachrichtigungen (Einstellungen → Kommunikation) oder füge Feed-Text in `linkedin-summarize-feed` ein.'
      : 'No items in the selected window. Check LinkedIn email notifications (Settings → Communications) or paste feed text into `linkedin-summarize-feed`.');
    return lines.join('\n');
  }

  lines.push('');
  lines.push(de ? '## Nach Typ' : '## By type');
  const typeOrder = Object.keys(typeLabels);
  for (const type of typeOrder) {
    const group = digest.byType[type];
    if (!group || group.length === 0) continue;
    lines.push(`- **${typeLabels[type]}:** ${group.length}`);
  }

  const themeKeys = Object.keys(digest.byTheme);
  if (themeKeys.length > 0) {
    lines.push('');
    lines.push(de ? '## Themen' : '## Themes');
    for (const theme of themeKeys.sort((a, b) => digest.byTheme[b].length - digest.byTheme[a].length)) {
      lines.push(`- **${themeLabels[theme] || theme}:** ${digest.byTheme[theme].length}`);
    }
  }

  const peopleEntries = Object.entries(digest.people)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);
  if (peopleEntries.length > 0) {
    lines.push('');
    lines.push(de ? '## Personen' : '## People');
    for (const [name, count] of peopleEntries) {
      lines.push(`- ${name} (${count})`);
    }
  }

  lines.push('');
  lines.push(de ? '## Einträge' : '## Items');
  digest.items.slice(0, options.maxItems || 40).forEach((item, index) => {
    const who = item.person || item.author || item.from || (de ? 'Unbekannt' : 'Unknown');
    const title = item.subject || item.text.slice(0, 140);
    const when = item.date ? ` · ${item.date}` : '';
    lines.push(`${index + 1}. [${item.type}] ${who} — ${title}${when}`);
  });

  if (digest.actions.length > 0) {
    lines.push('');
    lines.push(de ? '## Nächste Schritte' : '## Next steps');
    digest.actions.forEach((action, index) => {
      lines.push(`${index + 1}. ${action}`);
    });
  }

  return lines.join('\n');
}

/**
 * End-to-end: parse args, build and format a digest.
 * @param {object} args
 * @param {object} extra
 * @returns {string}
 */
function summarizeToMarkdown(args, extra = {}) {
  const items = extra.items || parseItems(args);
  const language = args.language === 'en' ? 'en' : 'de';
  const digest = buildDigest(items, {
    language,
    hours: extra.hours,
    source: extra.source || 'manual'
  });
  return formatDigest(digest, {
    sourceNote: extra.sourceNote,
    maxItems: args.maxItems
  });
}

module.exports = {
  parseItems,
  parseTextDump,
  normalizeItem,
  decorateItem,
  buildDigest,
  suggestActions,
  formatDigest,
  summarizeToMarkdown,
  TYPE_LABELS,
  THEME_LABELS
};
