/**
 * Registry of all 12 video platforms with metadata, search URL templates,
 * and platform-specific Puppeteer extraction selectors.
 */

const SITES = [
  {
    id: 'vimeo',
    name: 'Vimeo',
    bestFor: 'PROFESSIONALS & FILMMAKERS',
    description:
      'Premium, ad-free hosting with exceptional quality, deep customization, privacy controls, and detailed analytics, built for portfolios, films, and business video.',
    tags: ['AD-FREE', '4K QUALITY', 'ANALYTICS'],
    color: '#1ab7ea',
    approved: true,
    searchUrl: (q) => `https://vimeo.com/search?q=${encodeURIComponent(q)}`,
    waitFor: 'a[href*="/"]',
    extract: () => {
      const results = [];
      const seen = new Set();
      const cards = document.querySelectorAll(
        '[data-testid="search-result"], .iris_video-vital, article, [class*="VideoCard"], a[href*="vimeo.com/"]'
      );
      for (const el of cards) {
        const link = el.tagName === 'A' ? el : el.querySelector('a[href]');
        if (!link) continue;
        const href = link.href || '';
        if (!/vimeo\.com\/\d+/.test(href) || seen.has(href)) continue;
        seen.add(href);
        const img = el.querySelector('img');
        const titleEl =
          el.querySelector('h2, h3, [class*="title"], [data-testid*="title"]') || link;
        const title = (titleEl.textContent || img?.alt || '').trim();
        if (!title || title.length < 2) continue;
        const channelEl = el.querySelector('[class*="author"], [class*="user"], [class*="owner"]');
        const durationEl = el.querySelector('[class*="duration"], time');
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: img?.src || img?.getAttribute('data-src') || '',
          channel: channelEl ? channelEl.textContent.trim().slice(0, 60) : 'Vimeo Creator',
          duration: durationEl ? durationEl.textContent.trim() : '',
        });
        if (results.length >= 12) break;
      }
      return results;
    },
  },
  {
    id: 'dailymotion',
    name: 'Dailymotion',
    bestFor: 'GLOBAL, DIVERSE AUDIENCES',
    description:
      'The closest mainstream YouTube-style platform; France-based with strong reach across Europe and Asia, familiar layout, and ad monetization.',
    tags: ['MONETIZE', 'GLOBAL', 'HD'],
    color: '#0066dc',
    approved: true,
    searchUrl: (q) => `https://www.dailymotion.com/search/${encodeURIComponent(q)}/videos`,
    waitFor: 'a[href*="/video/"]',
    extract: () => {
      const results = [];
      const seen = new Set();
      const links = document.querySelectorAll('a[href*="/video/"]');
      for (const link of links) {
        const href = link.href;
        if (!href || seen.has(href)) continue;
        const card = link.closest('article, [class*="VideoCard"], [class*="video"], div') || link;
        const img = card.querySelector('img');
        const title = (
          card.querySelector('h2, h3, [class*="title"]')?.textContent ||
          link.getAttribute('title') ||
          link.textContent ||
          img?.alt ||
          ''
        ).trim();
        if (!title || title.length < 3) continue;
        seen.add(href);
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: img?.src || img?.getAttribute('data-src') || '',
          channel:
            card.querySelector('[class*="channel"], [class*="owner"], [class*="author"]')
              ?.textContent?.trim()
              .slice(0, 60) || 'Dailymotion',
          duration: card.querySelector('[class*="duration"]')?.textContent?.trim() || '',
        });
        if (results.length >= 12) break;
      }
      return results;
    },
  },
  {
    id: 'twitch',
    name: 'Twitch',
    bestFor: 'LIVE STREAMING & COMMUNITY',
    description:
      'The home of live content, gaming, music, IRL, and just chatting, with deep real-time community, subscriptions, and bits.',
    tags: ['LIVE', 'SUBS', 'CHAT'],
    color: '#9146ff',
    approved: true,
    searchUrl: (q) => `https://www.twitch.tv/search?term=${encodeURIComponent(q)}`,
    waitFor: 'a[href*="/videos/"], [data-a-target="search-result-card"]',
    extract: () => {
      const results = [];
      const seen = new Set();
      const cards = document.querySelectorAll(
        '[data-a-target="search-result-card"], article, a[href*="/videos/"], a[data-a-target="preview-card-title-link"]'
      );
      for (const el of cards) {
        const link = el.tagName === 'A' ? el : el.querySelector('a[href]');
        if (!link) continue;
        const href = link.href;
        if (!href || seen.has(href) || !href.includes('twitch.tv/')) continue;
        const title = (
          el.querySelector('h3, h2, [data-a-target="preview-card-title-link"]')?.textContent ||
          link.textContent ||
          ''
        ).trim();
        if (!title || title.length < 2) continue;
        seen.add(href);
        const img = el.querySelector('img');
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: img?.src || '',
          channel:
            el.querySelector('[data-a-target="preview-card-channel-link"]')?.textContent?.trim() ||
            'Twitch',
          duration: el.querySelector('[class*="duration"], [class*="live"]')?.textContent?.trim() || '',
        });
        if (results.length >= 12) break;
      }
      return results;
    },
  },
  {
    id: 'odysee',
    name: 'Odysee',
    bestFor: 'DECENTRALIZED, CREATOR-OWNED',
    description:
      'Built on the LBRY protocol; creators keep full ownership and control with crypto-based rewards and a free-expression ethos.',
    tags: ['WEB3', 'OWNERSHIP', 'CRYPTO'],
    color: '#ef1970',
    approved: true,
    searchUrl: (q) => `https://odysee.com/$/search?q=${encodeURIComponent(q)}`,
    waitFor: '.claim-preview, a.claim-preview__title',
    extract: () => {
      const results = [];
      const seen = new Set();
      const cards = document.querySelectorAll('.claim-preview, li.claim-preview--tile, [class*="claim-preview"]');
      for (const el of cards) {
        const link = el.querySelector('a[href]');
        if (!link) continue;
        const href = link.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);
        const title = (
          el.querySelector('.claim-preview__title, h2, h3')?.textContent ||
          link.textContent ||
          ''
        ).trim();
        if (!title || title.length < 2) continue;
        const img = el.querySelector('img');
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: img?.src || '',
          channel:
            el.querySelector('.channel-name, [class*="channel"]')?.textContent?.trim() || 'Odysee',
          duration: el.querySelector('.claim-preview__overlay-properties')?.textContent?.trim() || '',
        });
        if (results.length >= 12) break;
      }
      return results;
    },
  },
  {
    id: 'peertube',
    name: 'PeerTube',
    bestFor: 'SELF-HOSTING & FEDERATION',
    description:
      'Decentralized, federated (ActivityPub) video: host your own instance and connect across a network, with no ads and no tracking.',
    tags: ['SELF-HOST', 'FEDERATED', 'NO ADS'],
    color: '#f1680d',
    approved: true,
    searchUrl: (q) => `https://sepiasearch.org/search?search=${encodeURIComponent(q)}`,
    waitFor: '.video-miniature, .video-card, a[href*="/w/"]',
    extract: () => {
      const results = [];
      const seen = new Set();
      const cards = document.querySelectorAll('.video-miniature, .video, [class*="video-card"]');
      for (const el of cards) {
        const link = el.querySelector('a[href]');
        if (!link) continue;
        const href = link.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);
        const title = (
          el.querySelector('.video-miniature-name, h2, h3, [class*="title"]')?.textContent ||
          link.textContent ||
          ''
        ).trim();
        if (!title || title.length < 2) continue;
        const img = el.querySelector('img');
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: img?.src || '',
          channel:
            el.querySelector('.video-miniature-account, [class*="account"]')?.textContent?.trim() ||
            'PeerTube',
          duration: el.querySelector('.video-thumbnail-duration-overlay')?.textContent?.trim() || '',
        });
        if (results.length >= 12) break;
      }
      return results;
    },
  },
  {
    id: 'nebula',
    name: 'Nebula',
    bestFor: 'EDUCATIONAL, CREATOR-OWNED',
    description:
      'Subscription, creator-owned home for deep-dive, thoughtful, educational content, partnered with CuriosityStream.',
    tags: ['SUBSCRIPTION', 'EDUCATION', 'AD-FREE'],
    color: '#4f7cff',
    approved: true,
    searchUrl: (q) => `https://nebula.tv/search?q=${encodeURIComponent(q)}`,
    waitFor: 'a[href*="/videos/"], img',
    extract: () => {
      const results = [];
      const seen = new Set();
      const links = document.querySelectorAll('a[href*="/videos/"]');
      for (const link of links) {
        const href = link.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);
        const card = link.closest('article, div') || link;
        const img = card.querySelector('img');
        const title = (
          card.querySelector('h2, h3, [class*="title"]')?.textContent ||
          link.textContent ||
          img?.alt ||
          ''
        ).trim();
        if (!title || title.length < 2) continue;
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: img?.src || '',
          channel: 'Nebula',
          duration: '',
        });
        if (results.length >= 12) break;
      }
      return results;
    },
  },
  {
    id: 'bitchute',
    name: 'BitChute',
    bestFor: 'UNCENSORED, PEER-TO-PEER',
    description:
      'Peer-to-peer hosting for content often restricted elsewhere; brands itself around free speech and decentralization.',
    tags: ['P2P', 'UNCENSORED'],
    color: '#ef4136',
    approved: true,
    searchUrl: (q) => `https://www.bitchute.com/search/?query=${encodeURIComponent(q)}&kind=video`,
    waitFor: '.video-result-container, a[href*="/video/"]',
    extract: () => {
      const results = [];
      const seen = new Set();
      const cards = document.querySelectorAll('.video-result-container, .channel-videos-container, a[href*="/video/"]');
      for (const el of cards) {
        const link = el.tagName === 'A' ? el : el.querySelector('a[href*="/video/"]');
        if (!link) continue;
        const href = link.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);
        const title = (
          el.querySelector('.video-result-title, h3, h2')?.textContent ||
          link.textContent ||
          ''
        ).trim();
        if (!title || title.length < 2) continue;
        const img = el.querySelector('img');
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: img?.src || img?.getAttribute('data-src') || '',
          channel:
            el.querySelector('.video-result-channel, [class*="channel"]')?.textContent?.trim() ||
            'BitChute',
          duration: el.querySelector('.video-duration')?.textContent?.trim() || '',
        });
        if (results.length >= 12) break;
      }
      return results;
    },
  },
  {
    id: 'vevo',
    name: 'Vevo',
    bestFor: 'OFFICIAL MUSIC VIDEOS',
    description:
      'Top-tier music-video platform for artists and labels, with high production value and exclusive official releases.',
    tags: ['MUSIC', 'OFFICIAL', 'HIGH-PROD'],
    color: '#ff0040',
    approved: true,
    searchUrl: (q) => `https://www.vevo.com/search?q=${encodeURIComponent(q)}`,
    waitFor: 'a[href*="/watch/"], a[href*="/artist/"]',
    extract: () => {
      const results = [];
      const seen = new Set();
      const links = document.querySelectorAll('a[href*="/watch/"], a[href*="/artist/"]');
      for (const link of links) {
        const href = link.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);
        const card = link.closest('article, div') || link;
        const img = card.querySelector('img');
        const title = (
          card.querySelector('h2, h3, [class*="title"]')?.textContent ||
          link.textContent ||
          img?.alt ||
          ''
        ).trim();
        if (!title || title.length < 2) continue;
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: img?.src || '',
          channel: 'Vevo',
          duration: '',
        });
        if (results.length >= 12) break;
      }
      return results;
    },
  },
  {
    id: 'elai',
    name: 'Elai.io',
    bestFor: 'AI TEXT-TO-VIDEO',
    description:
      'AI platform that turns text scripts into professional videos with customizable avatars, ideal for training, L&D, and marketing.',
    tags: ['AI', 'AVATARS', 'TEXT-TO-VIDEO'],
    color: '#6c5ce7',
    approved: false,
    note: 'AI video generator (no public video search index)',
    searchUrl: (q) => `https://elai.io/?s=${encodeURIComponent(q)}`,
    waitFor: 'body',
    extract: () => {
      const results = [];
      const seen = new Set();
      const links = document.querySelectorAll('article a[href], h2 a[href], h3 a[href]');
      for (const link of links) {
        const href = link.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);
        const title = link.textContent.trim();
        if (!title || title.length < 3) continue;
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: '',
          channel: 'Elai.io',
          duration: '',
        });
        if (results.length >= 6) break;
      }
      return results;
    },
  },
  {
    id: 'sproutvideo',
    name: 'SproutVideo',
    bestFor: 'BUSINESS & PRIVACY',
    description:
      'Professional hosting for businesses that prioritize privacy, branding, and viewer analytics, great for internal comms and marketing.',
    tags: ['PRIVACY', 'BRANDING', 'ANALYTICS'],
    color: '#2ecc71',
    approved: false,
    note: 'B2B private hosting (no public video search index)',
    searchUrl: (q) => `https://sproutvideo.com/?s=${encodeURIComponent(q)}`,
    waitFor: 'body',
    extract: () => [],
  },
  {
    id: 'playeur',
    name: 'Playeur',
    bestFor: 'MODERN, CREATOR-FIRST',
    description:
      'Reimagines the YouTube experience with a modern UI, smart content discovery, and creator-friendly policies (formerly Utreon).',
    tags: ['CREATOR-FIRST', 'DISCOVERY'],
    color: '#00d2d3',
    approved: true,
    searchUrl: (q) => `https://playeur.com/search?q=${encodeURIComponent(q)}`,
    waitFor: 'a[href*="/v/"], a[href*="/watch"]',
    extract: () => {
      const results = [];
      const seen = new Set();
      const links = document.querySelectorAll('a[href*="/v/"], a[href*="/watch"]');
      for (const link of links) {
        const href = link.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);
        const card = link.closest('article, div') || link;
        const img = card.querySelector('img');
        const title = (
          card.querySelector('h2, h3, [class*="title"]')?.textContent ||
          link.textContent ||
          img?.alt ||
          ''
        ).trim();
        if (!title || title.length < 2) continue;
        results.push({
          title: title.slice(0, 140),
          url: href,
          thumbnail: img?.src || '',
          channel: 'Playeur',
          duration: '',
        });
        if (results.length >= 12) break;
      }
      return results;
    },
  },
];

module.exports = { SITES };
