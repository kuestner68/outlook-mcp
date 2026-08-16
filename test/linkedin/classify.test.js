const {
  classifyType,
  classifyThemes,
  extractPerson,
  isLinkedInSender
} = require('../../linkedin/classify');

describe('classifyType', () => {
  test('detects German and English comments', () => {
    expect(classifyType({ subject: 'Anna Müller hat kommentiert' })).toBe('comment');
    expect(classifyType({ subject: 'Sam Lee commented on your post' })).toBe('comment');
  });

  test('detects reactions, messages, jobs, and news', () => {
    expect(classifyType({ subject: 'Chris reacted to your post' })).toBe('reaction');
    expect(classifyType({ subject: 'You have 3 new messages' })).toBe('message');
    expect(classifyType({ subject: 'Job alerts: AI Lead, Hagen' })).toBe('job');
    expect(classifyType({ subject: 'Your Daily Rundown is ready' })).toBe('news');
  });

  test('falls back to other', () => {
    expect(classifyType({ subject: 'Weekly security notice' })).toBe('other');
  });
});

describe('classifyThemes', () => {
  test('tags AI and leadership language', () => {
    const themes = classifyThemes({
      text: 'Agentic AI and the Aufsichtsrat incentive problem'
    });
    expect(themes).toEqual(expect.arrayContaining(['ai', 'leadership']));
  });
});

describe('extractPerson', () => {
  test('uses explicit author', () => {
    expect(extractPerson({ author: 'Frank Kuestner', subject: 'ignored' })).toBe('Frank Kuestner');
  });

  test('parses a notification subject', () => {
    expect(extractPerson({ subject: 'Lydia Bröer hat kommentiert' })).toBe('Lydia Bröer');
    expect(extractPerson({ subject: 'Jeff Bezos commented on your post' })).toBe('Jeff Bezos');
  });
});

describe('isLinkedInSender', () => {
  test('accepts LinkedIn domains only', () => {
    expect(isLinkedInSender('notifications-noreply@linkedin.com')).toBe(true);
    expect(isLinkedInSender('frank@fnfl.de')).toBe(false);
    expect(isLinkedInSender('')).toBe(false);
  });
});
