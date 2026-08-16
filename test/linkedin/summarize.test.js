const {
  parseItems,
  buildDigest,
  summarizeToMarkdown
} = require('../../linkedin/summarize');
const handleLinkedInSummarizeFeed = require('../../linkedin/summarize-feed');

describe('parseItems', () => {
  test('accepts a JSON array', () => {
    const items = parseItems({
      items: [
        { author: 'Ada Lovelace', text: 'EU AI Act compliance is the unglamorous part.' }
      ]
    });
    expect(items).toHaveLength(1);
    expect(items[0].person).toBe('Ada Lovelace');
    expect(items[0].themes).toEqual(expect.arrayContaining(['ai', 'regulation']));
  });

  test('parses a text dump separated by ---', () => {
    const items = parseItems({
      text: 'Ada: Agentic workflows in Mittelstand\n---\nSam commented on your post about governance'
    });
    expect(items).toHaveLength(2);
    expect(items[0].author).toBe('Ada');
    expect(items[1].type).toBe('comment');
  });

  test('returns empty for missing input', () => {
    expect(parseItems({})).toEqual([]);
  });
});

describe('buildDigest', () => {
  test('groups types, people, and actions', () => {
    const items = parseItems({
      items: [
        { subject: 'Ada Lovelace commented on your post', text: 'AI governance' },
        { subject: 'You have 2 new messages' }
      ]
    });
    const digest = buildDigest(items, { language: 'de', hours: 24, source: 'test' });
    expect(digest.itemCount).toBe(2);
    expect(digest.byType.comment).toHaveLength(1);
    expect(digest.byType.message).toHaveLength(1);
    expect(digest.people['Ada Lovelace']).toBe(1);
    expect(digest.actions.length).toBeGreaterThan(0);
  });
});

describe('handleLinkedInSummarizeFeed', () => {
  test('explains empty input', async () => {
    const result = await handleLinkedInSummarizeFeed({ language: 'de' });
    expect(result.content[0].text).toMatch(/Keine Feed-Einträge/);
  });

  test('returns a German digest for pasted items', async () => {
    const result = await handleLinkedInSummarizeFeed({
      language: 'de',
      text: 'Lydia Bröer: Hidden Champion braucht IT und KI unter einem Dach'
    });
    const text = result.content[0].text;
    expect(text).toMatch(/LinkedIn-Digest/);
    expect(text).toMatch(/Lydia Bröer/);
    expect(text).toMatch(/Quelle: von dir übergebene Einträge/);
  });
});

describe('summarizeToMarkdown', () => {
  test('mentions empty-window guidance', () => {
    const markdown = summarizeToMarkdown({ language: 'en' }, { items: [], hours: 24, source: 'test' });
    expect(markdown).toMatch(/No items in the selected window/);
  });
});
