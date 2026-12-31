import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const { assertAllowedRecaptchaImageRedirect, fetchValidatedCaptchaImage } = await import(
  '../services/captchaImageFetch'
);

interface TestServer {
  server: http.Server;
  port: number;
  hits: string[];
  close: () => Promise<void>;
}

async function startServer(handler: http.RequestListener): Promise<TestServer> {
  const hits: string[] = [];
  const server = http.createServer((req, res) => {
    hits.push(req.url ?? '/');
    handler(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    server,
    port,
    hits,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

beforeEach(() => {
  delete process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK;
});

afterEach(() => {
  delete process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK;
});

describe('assertAllowedRecaptchaImageRedirect', () => {
  it.each([
    'http://127.0.0.1:18080/internal-probe',
    'https://127.0.0.1/internal-probe',
    'http://169.254.169.254/latest/meta-data',
    'https://169.254.169.254/latest/meta-data',
    'http://[::1]/internal',
    'http://2130706433/internal',
    'https://evil.example.com/x.png',
    'https://notgoogle.com/x.png',
    'http://www.google.com/x.png',
    'https://www.google.com@127.0.0.1/x.png',
  ])('rejects %s', (target) => {
    expect(() => assertAllowedRecaptchaImageRedirect(target)).toThrow();
  });

  it.each([
    'https://www.gstatic.com/recaptcha/image.png',
    'https://www.google.com/recaptcha/image.png',
    'https://www.recaptcha.net/recaptcha/image.png',
  ])('allows %s', (target) => {
    expect(() => assertAllowedRecaptchaImageRedirect(target)).not.toThrow();
  });
});

describe('fetchValidatedCaptchaImage', () => {
  it('refuses to connect to loopback at all when private networks are not allowed', async () => {
    const target = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(Buffer.from('fake-image'));
    });
    try {
      const result = await fetchValidatedCaptchaImage(`http://127.0.0.1:${target.port}/image.png`);
      expect(result).toBeNull();
      expect(target.hits).toHaveLength(0);
    } finally {
      await target.close();
    }
  });

  it('never issues the redirected request when the redirect target leaves the allowlist', async () => {
    process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK = 'true';

    const internal = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('internal-only');
    });
    const redirector = await startServer((_req, res) => {
      res.writeHead(302, { Location: `http://127.0.0.1:${internal.port}/internal-probe` });
      res.end();
    });

    try {
      const result = await fetchValidatedCaptchaImage(
        `http://127.0.0.1:${redirector.port}/image.png`,
      );
      expect(result).toBeNull();
      expect(redirector.hits).toHaveLength(1);
      expect(internal.hits).toHaveLength(0);
    } finally {
      await redirector.close();
      await internal.close();
    }
  });

  it('blocks https redirect targets that are off the allowlist even when they are valid hosts', async () => {
    process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK = 'true';

    const redirector = await startServer((_req, res) => {
      res.writeHead(302, { Location: 'https://example.com/image.png' });
      res.end();
    });

    try {
      const result = await fetchValidatedCaptchaImage(
        `http://127.0.0.1:${redirector.port}/image.png`,
      );
      expect(result).toBeNull();
      expect(redirector.hits).toHaveLength(1);
    } finally {
      await redirector.close();
    }
  });

  it('returns the image bytes when the server responds directly', async () => {
    process.env.HEADLESSX_ALLOW_PRIVATE_NETWORK = 'true';

    const imageBytes = Buffer.from('png-bytes-here');
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(imageBytes);
    });

    try {
      const result = await fetchValidatedCaptchaImage(`http://127.0.0.1:${server.port}/image.png`);
      expect(result).not.toBeNull();
      expect(result?.equals(imageBytes)).toBe(true);
      expect(server.hits).toHaveLength(1);
    } finally {
      await server.close();
    }
  });
});
