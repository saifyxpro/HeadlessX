export interface JobCaller {
    isInternal?: boolean;
    apiKeyId?: string | null;
}

export function canAccessJob(ownerApiKeyId: string | null | undefined, caller: JobCaller): boolean {
    if (caller.isInternal === true) {
        return true;
    }

    if (!caller.apiKeyId) {
        return false;
    }

    return (ownerApiKeyId ?? null) === caller.apiKeyId;
}
