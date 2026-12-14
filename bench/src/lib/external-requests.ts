import type { Browser, BrowserContext } from 'playwright';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Returns the URL without query/fragment when it leaves the local benchmark server, otherwise null. */
export function externalRequestUrl(url: string): string | null {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return null;
    }
    if (!/^(https?|wss?):$/.test(parsed.protocol) || LOCAL_HOSTS.has(parsed.hostname)) return null;
    return `${parsed.origin}${parsed.pathname}`;
}

function watchContext(context: BrowserContext, sink: Set<string>): void {
    // Passive listeners: routing every request would add interception latency to the measurements.
    context.on('request', request => {
        const url = externalRequestUrl(request.url());
        if (url) sink.add(url);
    });
    context.on('page', page => page.on('websocket', ws => {
        const url = externalRequestUrl(ws.url());
        if (url) sink.add(url);
    }));
}

/** Records every non-local request made by contexts created from this browser into `sink`. */
export function recordExternalRequests(browser: Browser, sink: Set<string>): Browser {
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (...args: Parameters<Browser['newContext']>) => {
        const context = await newContext(...args);
        watchContext(context, sink);
        return context;
    };
    return browser;
}

export interface ExternalRequestError extends Error {
    externalUrls: string[];
}

export function externalRequestError(urls: Iterable<string>): ExternalRequestError {
    const externalUrls = [...urls].sort();
    const error = new Error(`App requested non-local resources (benchmarks must be offline): ${externalUrls.join(', ')}`);
    return Object.assign(error, { externalUrls });
}

export function isExternalRequestError(error: unknown): error is ExternalRequestError {
    return error instanceof Error && Array.isArray((error as Partial<ExternalRequestError>).externalUrls);
}
