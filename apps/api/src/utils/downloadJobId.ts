import { z } from 'zod';

export const DownloadJobIdSchema = z.string().regex(/^[0-9a-f]{32}$/, 'Invalid download job id');
