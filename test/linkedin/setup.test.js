const handleLinkedInSetupInbox = require('../../linkedin/setup');
const { callGraphAPI } = require('../../utils/graph-api');
const { ensureAuthenticated } = require('../../auth');
const { getFolderIdByName } = require('../../email/folder-utils');
const { getInboxRules } = require('../../rules/list');

jest.mock('../../utils/graph-api');
jest.mock('../../auth');
jest.mock('../../email/folder-utils');
jest.mock('../../rules/list', () => ({
  getInboxRules: jest.fn()
}));

describe('handleLinkedInSetupInbox', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    ensureAuthenticated.mockResolvedValue('token');
  });

  afterEach(() => {
    console.error.mockRestore();
  });

  test('creates folder and rule when missing', async () => {
    getFolderIdByName.mockResolvedValue(null);
    getInboxRules.mockResolvedValue([]);
    callGraphAPI
      .mockResolvedValueOnce({ id: 'folder-1', displayName: 'LinkedIn' })
      .mockResolvedValueOnce({ id: 'rule-1' });

    const result = await handleLinkedInSetupInbox({ language: 'de' });
    const text = result.content[0].text;

    expect(text).toMatch(/Created folder "LinkedIn"/);
    expect(text).toMatch(/Created rule "LinkedIn digest"/);
    expect(text).toMatch(/linkedin-email-digest/);
    expect(callGraphAPI).toHaveBeenNthCalledWith(
      2,
      'token',
      'POST',
      'me/mailFolders/inbox/messageRules',
      expect.objectContaining({
        conditions: { senderContains: ['linkedin.com'] },
        actions: { moveToFolder: 'folder-1' }
      })
    );
  });

  test('is idempotent when folder and rule exist', async () => {
    getFolderIdByName.mockResolvedValue('folder-1');
    getInboxRules.mockResolvedValue([{ displayName: 'LinkedIn digest', sequence: 100 }]);

    const result = await handleLinkedInSetupInbox({ language: 'en' });
    expect(result.content[0].text).toMatch(/already exists/);
    expect(callGraphAPI).not.toHaveBeenCalled();
  });
});
