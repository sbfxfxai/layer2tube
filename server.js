const express = require('express');
const path = require('path');
const { SITES } = require('./sites');
const { searchAllSites, closeBrowser } = require('./scraper');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/**
 * List all 12 configured platforms with metadata and default approval state.
 */
app.get('/api/sites', (req, res) => {
  const sites = SITES.map(({ id, name, bestFor, description, tags, color, approved, note }) => ({
    id,
    name,
    bestFor,
    description,
    tags,
    color,
    approved,
    note: note || null,
  }));
  res.json({ sites });
});

/**
 * Search across all approved sites using Puppeteer and return the Premiere Mix.
 */
app.post('/api/search', async (req, res) => {
  const query = (req.body?.query || '').trim();
  const approvedIds = Array.isArray(req.body?.approvedIds) ? req.body.approvedIds : null;

  if (!query) {
    return res.status(400).json({ error: 'Search query is required.' });
  }

  try {
    const data = await searchAllSites(query, approvedIds);
    res.json(data);
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Failed to execute Puppeteer search.', details: err.message });
  }
});

if (!process.env.VERCEL) {
  const server = app.listen(PORT, () => {
    console.log(`Premiere Video Aggregator running at http://localhost:${PORT}`);
  });

  async function shutdown() {
    await closeBrowser();
    server.close(() => process.exit(0));
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = app;
