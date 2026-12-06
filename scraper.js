const isVercel = Boolean(process.env.VERCEL);
let puppeteer;
let chromium;

if (isVercel) {
  chromium = require('@sparticuz/chromium');
} else {
  puppeteer = require('puppeteer-extra');
  const StealthPlugin = require('puppeteer-extra-plugin-stealth');
  puppeteer.use(StealthPlugin());
}

const { SITES } = require('./sites');

let browserPromise = null;
let browserCreatedAt = 0;
let searchCount = 0;
const MAX_SEARCHES = 50;
const MAX_AGE_MS = 30 * 60 * 1000;

/**
 * Reuse a single headless Chromium instance across searches,
 * rotating it periodically to prevent memory leaks.
 */
async function getBrowser() {
  const isExpired =
    browserPromise &&
    (searchCount >= MAX_SEARCHES || Date.now() - browserCreatedAt >= MAX_AGE_MS);

  if (isExpired) {
    await closeBrowser();
  }

  if (!browserPromise) {
    browserCreatedAt = Date.now();
    searchCount = 0;

    if (isVercel && !puppeteer) {
      const mod = await import('puppeteer-core');
      puppeteer = mod.default || mod;
    }

    const launchOptions = isVercel
      ? {
          args: chromium.args,
          defaultViewport: chromium.defaultViewport,
          executablePath: await chromium.executablePath(),
          headless: chromium.headless,
        }
      : {
          headless: true,
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--no-first-run',
          ],
        };

    browserPromise = puppeteer.launch(launchOptions).catch((err) => {
        browserPromise = null;
        throw err;
      });
  }

  searchCount += 1;
  return browserPromise;
}

/**
 * Gracefully close the shared Chromium instance.
 */
async function closeBrowser() {
  if (!browserPromise) return;
  const current = browserPromise;
  browserPromise = null;
  try {
    const browser = await current;
    await browser.close();
  } catch {
    // Ignore errors during shutdown
  }
}

/**
 * Search a single site using Puppeteer with a strict timeout.
 */
async function searchSite(browser, site, query, timeoutMs = 12000) {
  const start = Date.now();
  let page;

  try {
    page = await browser.newPage();
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    );
    await page.setViewport({ width: 1280, height: 800 });

    // Block heavy assets (media, fonts, stylesheets) to speed up search scraping
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const type = req.resourceType();
      if (type === 'media' || type === 'font' || type === 'stylesheet') {
        req.abort();
      } else {
        req.continue();
      }
    });

    const url = site.searchUrl(query);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });

    // Wait briefly for dynamic client-side search results to render
    try {
      await page.waitForSelector(site.waitFor, { timeout: 4500 });
    } catch {
      // Proceed to extract whatever rendered
    }

    const rawResults = await page.evaluate(site.extract);
    const results = (rawResults || [])
      .filter((item) => {
        const thumb = (item.thumbnail || '').trim();
        return thumb.startsWith('http://') || thumb.startsWith('https://');
      })
      .map((item, index) => ({
        ...item,
        platformId: site.id,
        platformName: site.name,
        platformColor: site.color,
        platformRank: index + 1,
      }));

    return {
      id: site.id,
      name: site.name,
      color: site.color,
      status: results.length > 0 ? 'ok' : 'empty',
      count: results.length,
      durationMs: Date.now() - start,
      searchUrl: url,
      results,
    };
  } catch (err) {
    return {
      id: site.id,
      name: site.name,
      color: site.color,
      status: 'error',
      error: err.message.split('\n')[0],
      count: 0,
      durationMs: Date.now() - start,
      searchUrl: site.searchUrl(query),
      results: [],
    };
  } finally {
    if (page) {
      await page.close().catch(() => {});
    }
  }
}

/**
 * Score and interleave results from all approved sites into a "Premiere Mix".
 * Rewards query term matches in the title, presence of thumbnails/metadata,
 * and platform diversity so top results represent a true cross-platform mix.
 */
function buildPremiereMix(siteStatuses, query) {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 1);

  const seenUrls = new Set();
  const scored = [];

  for (const site of siteStatuses) {
    for (const item of site.results) {
      if (!item.url || seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);

      const titleLower = (item.title || '').toLowerCase();
      let score = 100 - item.platformRank * 5; // Higher rank on source site = higher base score

      for (const term of terms) {
        if (titleLower.includes(term)) score += 25;
      }
      if (item.thumbnail) score += 15;
      if (item.duration) score += 5;
      if (item.channel && item.channel !== item.platformName) score += 5;

      scored.push({ ...item, score });
    }
  }

  // Sort by score descending, then apply light diversity interleaving
  scored.sort((a, b) => b.score - a.score);

  const mixed = [];
  const platformCounts = {};
  const deferred = [];

  for (const item of scored) {
    const count = platformCounts[item.platformId] || 0;
    if (count < 3) {
      mixed.push(item);
      platformCounts[item.platformId] = count + 1;
    } else {
      deferred.push(item);
    }
  }

  return [...mixed, ...deferred];
}

const MAX_CONCURRENCY = 4;

/**
 * Run async task factories with a bounded concurrency limit.
 */
async function runWithConcurrency(taskFactories, limit = MAX_CONCURRENCY) {
  const results = new Array(taskFactories.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < taskFactories.length) {
      const current = nextIndex++;
      results[current] = await taskFactories[current]();
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, taskFactories.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

/**
 * Run Puppeteer search across all approved sites with bounded concurrency.
 */
async function searchAllSites(query, approvedIds) {
  const activeSites = SITES.filter((s) =>
    Array.isArray(approvedIds) && approvedIds.length > 0
      ? approvedIds.includes(s.id)
      : s.approved
  );

  const browser = await getBrowser();
  const siteStatuses = await runWithConcurrency(
    activeSites.map((site) => () => searchSite(browser, site, query)),
    MAX_CONCURRENCY
  );

  const premiereMix = buildPremiereMix(siteStatuses, query);

  return {
    query,
    totalResults: premiereMix.length,
    sitesQueried: activeSites.length,
    premiereMix,
    sites: siteStatuses,
  };
}

module.exports = { searchAllSites, closeBrowser };
