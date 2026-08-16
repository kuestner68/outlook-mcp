/**
 * Classify LinkedIn notification emails and pasted feed items.
 * Covers German and English LinkedIn notification copy.
 */

const TYPE_PATTERNS = [
  { type: 'comment', patterns: [/commented/i, /hat kommentiert/i, /neuen kommentar/i, /replied to/i, /hat geantwortet/i] },
  { type: 'mention', patterns: [/mentioned you/i, /hat dich erwähnt/i, /hat sie erwähnt/i, /you were mentioned/i] },
  { type: 'reaction', patterns: [/reacted/i, /liked your/i, /gefällt das/i, /hat reagiert/i, /celebrated/i, /supported/i] },
  { type: 'message', patterns: [/sent you a message/i, /hat dir eine nachricht/i, /neue nachricht/i, /messaging digest/i, /you have \d+ new messages/i] },
  { type: 'invitation', patterns: [/invitation/i, /einladung/i, /wants to connect/i, /möchte sich mit dir/i, /connect with you/i] },
  { type: 'connection', patterns: [/accepted your invitation/i, /hat deine einladung angenommen/i, /is now a connection/i, /ist jetzt mit dir verbunden/i] },
  { type: 'share', patterns: [/shared/i, /hat geteilt/i, /reposted/i, /hat erneut gepostet/i] },
  { type: 'post', patterns: [/posted/i, /hat etwas gepostet/i, /published/i, /hat einen beitrag/i] },
  { type: 'job', patterns: [/job alert/i, /stellenempfehlung/i, /jobs for you/i, /neue stellen/i, /jobalert/i, /hiring/i] },
  { type: 'profile_view', patterns: [/viewed your profile/i, /hat dein profil angesehen/i, /profilaufruf/i, /who viewed/i] },
  { type: 'news', patterns: [/daily rundown/i, /linkedin news/i, /editors' picks/i, /nachrichten für dich/i] },
  { type: 'newsletter', patterns: [/newsletter/i, /just published/i, /new edition/i, /neue ausgabe/i] }
];

const THEME_KEYWORDS = {
  ai: [/\bai\b/i, /künstliche intelligenz/i, /agentic/i, /genai/i, /llm/i, /copilot/i, /machine learning/i],
  leadership: [/leadership/i, /führung/i, /management/i, /aufsichtsrat/i, /board/i, /c-level/i, /caio/i],
  transformation: [/transformation/i, /digitalisierung/i, /change/i, /organisation/i],
  industry: [/industrie/i, /manufactur/i, /mittelstand/i, /hidden champion/i, /produktion/i, /ot\b/i],
  sap: [/\bsap\b/i, /s\/4/i, /erp/i],
  careers: [/hiring/i, /job/i, /karriere/i, /recruit/i, /stelle/i],
  regulation: [/eu ai act/i, /compliance/i, /governance/i, /dsgvo/i, /gdpr/i, /regulation/i]
};

const LINKEDIN_SENDER_RE = /linkedin\.com$/i;

/**
 * @param {object} item
 * @returns {string}
 */
function classifyType(item) {
  const haystack = `${item.subject || ''} ${item.text || ''} ${item.bodyPreview || ''} ${item.type || ''}`;
  for (const { type, patterns } of TYPE_PATTERNS) {
    if (patterns.some((re) => re.test(haystack))) {
      return type;
    }
  }
  if (item.type && typeof item.type === 'string') {
    return item.type.toLowerCase();
  }
  return 'other';
}

/**
 * @param {object} item
 * @returns {string[]}
 */
function classifyThemes(item) {
  const haystack = `${item.subject || ''} ${item.text || ''} ${item.bodyPreview || ''} ${item.author || ''}`;
  return Object.entries(THEME_KEYWORDS)
    .filter(([, patterns]) => patterns.some((re) => re.test(haystack)))
    .map(([theme]) => theme);
}

/**
 * Best-effort person name from LinkedIn notification subjects.
 * @param {object} item
 * @returns {string|null}
 */
function extractPerson(item) {
  if (item.author && String(item.author).trim()) {
    return String(item.author).trim();
  }

  const subject = (item.subject || '').trim();
  if (!subject) return null;

  const match = subject.match(
    /^([A-ZÄÖÜ][\wÄÖÜäöüß.'-]+(?:\s+[A-ZÄÖÜ][\wÄÖÜäöüß.'-]+){0,3})(?:\s|,| und | and | hat | commented| reacted| liked| shared| posted| mentioned| viewed| sent| wants)/
  );
  return match ? match[1].trim() : null;
}

/**
 * @param {string} address
 * @returns {boolean}
 */
function isLinkedInSender(address) {
  if (!address) return false;
  return LINKEDIN_SENDER_RE.test(String(address).toLowerCase());
}

module.exports = {
  TYPE_PATTERNS,
  THEME_KEYWORDS,
  classifyType,
  classifyThemes,
  extractPerson,
  isLinkedInSender
};
