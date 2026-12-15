import { Request, Response } from 'express';
import { scraperService } from '../../services/scrape/ScraperService';
import { browserService } from '../../services/scrape/BrowserService';
import { z } from 'zod';
import { assertSafeUrl, describeUnsafeUrlError, isUnsafeUrlError, safeHttpUrl } from '../../utils/urlGuard';
import { installPageUrlGuard } from '../../services/scrape/pageUrlGuard';

function sendScrapeError(res: Response, error: unknown, code: string) {
    res.locals.errorMessage = (error as Error).message;
    if (isUnsafeUrlError(error)) {
        return res.status(400).json(describeUnsafeUrlError(error));
    }
    res.status(500).json({ success: false, error: { code, message: (error as Error).message } });
}

// Validation Schema
const ScrapeSchema = z.object({
    url: safeHttpUrl,
    waitForSelector: z.string().optional(),
    proxy: z.string().optional(),
    stealth: z.boolean().optional(),
    screenshotOnError: z.boolean().optional()
});

export class ScrapeController {

    static async getHtml(req: Request, res: Response) {
        try {
            const options = ScrapeSchema.parse(req.body);
            const result = await scraperService.scrape(options.url, {
                waitForSelector: options.waitForSelector,
                apiKeyId: req.apiKeyId,
                screenshotOnError: options.screenshotOnError
            });
            res.json({ success: true, ...result });
        } catch (error) {
            sendScrapeError(res, error, 'SCRAPE_FAILED');
        }
    }

    static async getHtmlJs(req: Request, res: Response) {
        try {
            const options = ScrapeSchema.parse(req.body);
            const result = await scraperService.scrape(options.url, {
                waitForSelector: options.waitForSelector,
                jsEnabled: true,
                apiKeyId: req.apiKeyId,
                screenshotOnError: options.screenshotOnError
            });
            res.json({ success: true, ...result });
        } catch (error) {
            sendScrapeError(res, error, 'JS_SCRAPE_FAILED');
        }
    }


    static async gptContent(req: Request, res: Response) {
        try {
            const options = ScrapeSchema.parse(req.body);
            const result = await scraperService.scrapeContent(options.url, {
                waitForSelector: options.waitForSelector,
                apiKeyId: req.apiKeyId,
                screenshotOnError: options.screenshotOnError
            });
            res.json({ success: true, ...result });
        } catch (error) {
            sendScrapeError(res, error, 'CONTENT_EXTRACT_FAILED');
        }
    }

    static async screenshot(req: Request, res: Response) {
        try {
            const { url, waitForSelector } = ScrapeSchema.parse(req.body);
            await assertSafeUrl(url);
            const { page, context } = await browserService.getPage();

            try {
                const urlGuard = await installPageUrlGuard(page);
                await urlGuard.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
                if (waitForSelector) await page.waitForSelector(waitForSelector);
                await urlGuard.assertPageSafe();

                const buffer = await page.screenshot({ fullPage: true, type: 'jpeg', quality: 80 });

                res.setHeader('Content-Type', 'image/jpeg');
                res.send(buffer);
            } finally {
                await browserService.release(context, page);
            }
        } catch (error) {
            sendScrapeError(res, error, 'SCREENSHOT_FAILED');
        }
    }
}
