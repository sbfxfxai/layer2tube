const sitesGrid = document.getElementById('sites-grid');
const approvedCountEl = document.getElementById('approved-count');
const sitesDrawer = document.getElementById('sites-drawer');
const toggleSitesBtn = document.getElementById('toggle-sites-btn');
const selectAllBtn = document.getElementById('select-all-btn');
const selectDefaultBtn = document.getElementById('select-default-btn');
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const statusBar = document.getElementById('status-bar');
const platformTabs = document.getElementById('platform-tabs');
const emptyState = document.getElementById('empty-state');
const loadingState = document.getElementById('loading-state');
const loadingText = document.getElementById('loading-text');
const resultsGrid = document.getElementById('results-grid');

let allSites = [];
let approvedIds = new Set();
let lastSearchData = null;
let activeTab = 'premiere';

async function loadSites() {
  try {
    const res = await fetch('/api/sites');
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`);
    }
    const data = await res.json();
    allSites = data.sites || [];
    approvedIds = new Set(allSites.filter((s) => s.approved).map((s) => s.id));
    renderSites();
  } catch (err) {
    sitesGrid.innerHTML = `<p style="color:#ef4444">Failed to load sources: ${err.message}</p>`;
  }
}

function renderSites() {
  approvedCountEl.textContent = approvedIds.size;
  sitesGrid.innerHTML = '';

  for (const site of allSites) {
    const isActive = approvedIds.has(site.id);
    const card = document.createElement('div');
    card.className = `site-card ${isActive ? 'active' : ''}`;
    card.innerHTML = `
      <div class="site-card-top">
        <span class="site-name">
          <span class="site-dot" style="background:${site.color}"></span>
          ${site.name}
        </span>
        <input type="checkbox" ${isActive ? 'checked' : ''} aria-label="Approve ${site.name}" />
      </div>
      <div class="site-best-for">${site.bestFor}</div>
      <div class="site-desc">${site.description}</div>
      ${site.note ? `<div class="site-desc" style="color:#f59e0b">Note: ${site.note}</div>` : ''}
      <div class="site-tags">
        ${site.tags.map((t) => `<span class="tag">${t}</span>`).join('')}
      </div>
    `;

    card.addEventListener('click', () => {
      if (approvedIds.has(site.id)) {
        approvedIds.delete(site.id);
      } else {
        approvedIds.add(site.id);
      }
      renderSites();
    });

    sitesGrid.appendChild(card);
  }
}

toggleSitesBtn.addEventListener('click', () => {
  sitesDrawer.classList.toggle('hidden');
});

selectAllBtn.addEventListener('click', () => {
  approvedIds = new Set(allSites.map((s) => s.id));
  renderSites();
});

selectDefaultBtn.addEventListener('click', () => {
  approvedIds = new Set(allSites.filter((s) => s.approved).map((s) => s.id));
  renderSites();
});

searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const query = searchInput.value.trim();
  if (!query) return;

  if (approvedIds.size === 0) {
    alert('Please approve at least one platform in Sources.');
    return;
  }

  emptyState.classList.add('hidden');
  resultsGrid.innerHTML = '';
  statusBar.classList.add('hidden');
  platformTabs.classList.add('hidden');
  loadingState.classList.remove('hidden');
  loadingText.textContent = `Dispatching "${query}" across ${approvedIds.size} approved platforms via Puppeteer...`;

  try {
    const res = await fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, approvedIds: Array.from(approvedIds) }),
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Server returned non-JSON (${res.status}): ${text.slice(0, 140)}`);
    }
    if (!res.ok) throw new Error(data.error || 'Search failed');

    lastSearchData = data;
    activeTab = 'premiere';
    renderSearchResults();
  } catch (err) {
    resultsGrid.innerHTML = `<p style="color:#ef4444">Search failed: ${err.message}</p>`;
  } finally {
    loadingState.classList.add('hidden');
  }
});

function renderSearchResults() {
  if (!lastSearchData) return;

  // Render status pills
  statusBar.innerHTML = '';
  for (const s of lastSearchData.sites) {
    const pill = document.createElement('span');
    pill.className = `status-pill ${s.status}`;
    pill.textContent =
      s.status === 'error'
        ? `${s.name}: blocked/timeout`
        : `${s.name}: ${s.count} (${(s.durationMs / 1000).toFixed(1)}s)`;
    statusBar.appendChild(pill);
  }
  statusBar.classList.remove('hidden');

  // Render tabs
  platformTabs.innerHTML = '';
  const tabs = [
    { id: 'premiere', label: `Premiere Mix (${lastSearchData.totalResults})` },
    ...lastSearchData.sites
      .filter((s) => s.count > 0)
      .map((s) => ({ id: s.id, label: `${s.name} (${s.count})` })),
  ];

  for (const tab of tabs) {
    const btn = document.createElement('button');
    btn.className = `tab-btn ${activeTab === tab.id ? 'active' : ''}`;
    btn.textContent = tab.label;
    btn.addEventListener('click', () => {
      activeTab = tab.id;
      renderSearchResults();
    });
    platformTabs.appendChild(btn);
  }
  platformTabs.classList.remove('hidden');

  // Render video cards
  const items =
    activeTab === 'premiere'
      ? lastSearchData.premiereMix
      : lastSearchData.sites.find((s) => s.id === activeTab)?.results || [];

  resultsGrid.innerHTML = '';
  if (items.length === 0) {
    resultsGrid.innerHTML =
      '<p style="color:var(--muted)">No results found for this selection. Try another query or approve more platforms.</p>';
    return;
  }

  for (const item of items) {
    const card = document.createElement('a');
    card.className = 'video-card';
    card.href = item.url;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';

    card.innerHTML = `
      <div class="thumb-wrap">
        <img src="${item.thumbnail}" alt="" loading="lazy" onerror="this.closest('.video-card').remove()" />
        <span class="platform-badge" style="border-left: 3px solid ${item.platformColor}">
          ${item.platformName}
        </span>
        ${item.duration ? `<span class="duration-badge">${item.duration}</span>` : ''}
      </div>
      <div class="video-info">
        <div class="video-title">${escapeHtml(item.title)}</div>
        <div class="video-meta">${escapeHtml(item.channel || item.platformName)}</div>
      </div>
    `;
    resultsGrid.appendChild(card);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

loadSites();
