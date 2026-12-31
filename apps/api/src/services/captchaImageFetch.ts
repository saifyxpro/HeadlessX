import axios from 'axios';
import http from 'node:http';
import https from 'node:https';
import { assertSafeUrlSync, createSafeLookup, resolveRecaptchaImageUrl } from '../utils/urlGuard';

const captchaImageLookup = createSafeLookup();
const captchaImageHttpAgent = new http.Agent({ keepAlive: true, lookup: captchaImageLookup });
const captchaImageHttpsAgent = new https.Agent({ keepAlive: true, lookup: captchaImageLookup });

export function assertAllowedRecaptchaImageRedirect(target: string): void {
  if (!resolveRecaptchaImageUrl(target)) {
    throw new Error('reCAPTCHA image redirect left the allowed host list');
  }
  assertSafeUrlSync(target);
}

export async function fetchValidatedCaptchaImage(imageUrl: string): Promise<Buffer | null> {
  try {
    assertSafeUrlSync(imageUrl);
    const response = await axios.get<ArrayBuffer>(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 15000,
      httpAgent: captchaImageHttpAgent,
      httpsAgent: captchaImageHttpsAgent,
      maxRedirects: 3,
      beforeRedirect: (options) => {
        const target =
          typeof options.href === 'string'
            ? options.href
            : `${options.protocol}//${options.hostname ?? options.host}${options.path ?? ''}`;
        assertAllowedRecaptchaImageRedirect(target);
      },
      validateStatus: (status) => status >= 200 && status < 300,
    });
    return Buffer.from(response.data);
  } catch {
    return null;
  }
}
