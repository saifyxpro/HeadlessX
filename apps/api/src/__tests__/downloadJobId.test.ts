import { describe, expect, it } from 'vitest';

const { DownloadJobIdSchema } = await import('../utils/downloadJobId');

describe('DownloadJobIdSchema', () => {
  it('accepts a uuid4 hex job id', () => {
    expect(DownloadJobIdSchema.safeParse('a3f2c1e0b4d54f7890abcdef12345678').success).toBe(true);
    expect(DownloadJobIdSchema.safeParse('0123456789abcdef0123456789abcdef').success).toBe(true);
  });

  it.each([
    '..\\..\\victim',
    '..%5C..%5Cvictim',
    '..',
    '%2e%2e',
    '../..',
    'a3f2c1e0b4d54f7890abcdef12345678/extra',
    'a3f2c1e0b4d54f7890abcdef1234567',
    'a3f2c1e0b4d54f7890abcdef123456789',
    'A3F2C1E0B4D54F7890ABCDEF12345678',
    'g3f2c1e0b4d54f7890abcdef12345678',
    'a3f2c1e0-b4d5-4f78-90ab-cdef12345678',
    '',
    'not-a-job',
  ])('rejects %s', (candidate) => {
    expect(DownloadJobIdSchema.safeParse(candidate).success).toBe(false);
  });
});
