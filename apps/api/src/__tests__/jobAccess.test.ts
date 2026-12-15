import { describe, expect, it } from 'vitest';
import { canAccessJob } from '../utils/jobAccess';

describe('canAccessJob', () => {
    it('allows the owning API key', () => {
        expect(canAccessJob('key-1', { isInternal: false, apiKeyId: 'key-1' })).toBe(true);
    });

    it('denies a different API key', () => {
        expect(canAccessJob('key-1', { isInternal: false, apiKeyId: 'key-2' })).toBe(false);
    });

    it('denies operator keys access to dashboard-owned jobs', () => {
        expect(canAccessJob(null, { isInternal: false, apiKeyId: 'key-2' })).toBe(false);
        expect(canAccessJob(undefined, { apiKeyId: 'key-2' })).toBe(false);
    });

    it('denies callers without an API key id', () => {
        expect(canAccessJob(null, { isInternal: false })).toBe(false);
        expect(canAccessJob(null, {})).toBe(false);
    });

    it('allows the internal dashboard to access any job', () => {
        expect(canAccessJob('key-1', { isInternal: true })).toBe(true);
        expect(canAccessJob(null, { isInternal: true })).toBe(true);
    });
});
