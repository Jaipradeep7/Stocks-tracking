// ── ValuScope App ────────────────────────────────────────────────
// Fetches data from /api/stocks (Cloudflare Worker) which proxies FMP + Yahoo

const CONFIG = {
  WORKER_ENDPOINT: '/api/stocks',
  REFRESH_INTERVAL: 5 * 60 * 1000, // 5 min
};

// Pre-curated watchlist of undervalued candidates
// These are screened on load; real metrics come from API
const WATCHLIST = {
  IN: [
    // Financials
    { ticker: 'KOTAKBANK.NS', name: 'Kotak Mahindra Bank', sector: 'Financials' },
    { ticker: 'SBIN.NS', name: 'State Bank of India', sector: 'Financials' },
    { ticker: 'AXISBANK.NS', name: 'Axis Bank', sector: 'Financials' },
    { ticker: 'HDFCBANK.NS', name: 'HDFC Bank', sector: 'Financials' },
    { ticker: 'KARURVYSYA.NS', name: 'Karur Vysya Bank', sector: 'Financials' },
    { ticker: 'CANBK.NS', name: 'Canara Bank', sector: 'Financials' },
    // IT
    { ticker: 'INFY.NS', name: 'Infosys', sector: 'Technology' },
    { ticker: 'WIPRO.NS', name: 'Wipro', sector: 'Technology' },
    { ticker: 'HCLTECH.NS', name: 'HCL Technologies', sector: 'Technology' },
    { ticker: 'TECHM.NS', name: 'Tech Mahindra', sector: 'Technology' },
    { ticker: 'LTIM.NS', name: 'LTIMindtree', sector: 'Technology' },
    // Energy
    { ticker: 'NTPC.NS', name: 'NTPC', sector: 'Energy' },
    { ticker: 'POWERGRID.NS', name: 'Power Grid Corp', sector: 'Energy' },
    { ticker: 'ONGC.NS', name: 'ONGC', sector: 'Energy' },
    { ticker: 'WAAREEENER.NS', name: 'Waaree Energies', sector: 'Energy' },
    // Consumer
    { ticker: 'ITC.NS', name: 'ITC', sector: 'Consumer' },
    { ticker: 'HINDUNILVR.NS', name: 'Hindustan Unilever', sector: 'Consumer' },
    { ticker: 'NESTLEIND.NS', name: 'Nestle India', sector: 'Consumer' },
    { ticker: 'MARICO.NS', name: 'Marico', sector: 'Consumer' },
    // Pharma
    { ticker: 'SUNPHARMA.NS', name: 'Sun Pharmaceutical', sector: 'Pharma' },
    { ticker: 'DRREDDY.NS', name: "Dr. Reddy's Labs", sector: 'Pharma' },
    { ticker: 'CIPLA.NS', name: 'Cipla', sector: 'Pharma' },
    { ticker: 'DIVISLAB.NS', name: "Divi's Laboratories", sector: 'Pharma' },
    // Industrials / Infra
    { ticker: 'LT.NS', name: 'Larsen & Toubro', sector: 'Industrials' },
    { ticker: 'DIXON.NS', name: 'Dixon Technologies', sector: 'Industrials' },
    { ticker: 'POLYCAB.NS', name: 'Polycab India', sector: 'Industrials' },
    { ticker: 'TATAPOWER.NS', name: 'Tata Power', sector: 'Energy' },
  ],
  US: [
    // Tech
    { ticker: 'AAPL', name: 'Apple Inc.', sector: 'Technology' },
    { ticker: 'GOOGL', name: 'Alphabet Inc.', sector: 'Technology' },
    { ticker: 'META', name: 'Meta Platforms', sector: 'Technology' },
    { ticker: 'MSFT', name: 'Microsoft', sector: 'Technology' },
    { ticker: 'INTC', name: 'Intel Corp', sector: 'Technology' },
    { ticker: 'CSCO', name: 'Cisco Systems', sector: 'Technology' },
    // Financials
    { ticker: 'JPM', name: 'JPMorgan Chase', sector: 'Financials' },
    { ticker: 'BAC', name: 'Bank of America', sector: 'Financials' },
    { ticker: 'WFC', name: 'Wells Fargo', sector: 'Financials' },
    { ticker: 'GS', name: 'Goldman Sachs', sector: 'Financials' },
    { ticker: 'C', name: 'Citigroup', sector: 'Financials' },
    // Healthcare
    { ticker: 'JNJ', name: 'Johnson & Johnson', sector: 'Healthcare' },
    { ticker: 'PFE', name: 'Pfizer', sector: 'Healthcare' },
    { ticker: 'ABBV', name: 'AbbVie', sector: 'Healthcare' },
    { ticker: 'MRK', name: 'Merck & Co.', sector: 'Healthcare' },
    { ticker: 'CVS', name: 'CVS Health', sector: 'Healthcare' },
    // Energy
    { ticker: 'XOM', name: 'ExxonMobil', sector: 'Energy' },
    { ticker: 'CVX', name: 'Chevron', sector: 'Energy' },
    { ticker: 'OXY', name: 'Occidental Petroleum', sector: 'Energy' },
    // Consumer
    { ticker: 'KO', name: 'Coca-Cola', sector: 'Consumer' },
    { ticker: 'PG', name: 'Procter & Gamble', sector: 'Consumer' },
    { ticker: 'WMT', name: 'Walmart', sector: 'Consumer' },
    { ticker: 'MCD', name: "McDonald's", sector: 'Consumer' },
    { ticker: 'T', name: 'AT&T', sector: 'Telecom' },
    // Industrials
    { ticker: 'GE', name: 'GE Aerospace', sector: 'Industrials' },
    { ticker: 'CAT', name: 'Caterpillar', sector: 'Industrials' },
    { ticker: 'MMM', name: '3M Company', sector: 'Industrials' },
  ]
};

// ── State ────────────────────────────────────────────────────────
let state = {
  stocks: [],
  filtered: [],
  market: 'all',
  ratingFilter: 'all',
  sortCol: 'score',
  sortDir: 'desc',
  loading: false,
  searchQuery: '',
};

// ── Utility helpers ──────────────────────────────────────────────

function fmtNum(v, dec = 1) {
  if (v == null || isNaN(v)) return '<span class="val-na">N/A</span>';
  return Number(v).toFixed(dec);
}

function peColor(pe) {
  if (pe == null || isNaN(pe)) return 'val-na';
  if (pe < 15) return 'val-good';
  if (pe < 25) return 'val-ok';
  return 'val-bad';
}

function pegColor(peg) {
  if (peg == null || isNaN(peg)) return 'val-na';
  if (peg < 0.5) return 'val-good';
  if (peg < 1.0) return 'val-ok';
  return 'val-bad';
}

function pbColor(pb) {
  if (pb == null || isNaN(pb)) return 'val-na';
  if (pb < 1.5) return 'val-good';
  if (pb < 3) return 'val-ok';
  return 'val-bad';
}

function ratingTag(r) {
  if (!r) return '<span class="tag tag-hold">N/A</span>';
  const rl = r.toLowerCase();
  if (rl.includes('strong buy')) return '<span class="tag tag-buy">Strong Buy</span>';
  if (rl.includes('buy')) return '<span class="tag tag-buy">Buy</span>';
  if (rl.includes('sell')) return '<span class="tag tag-sell">Sell</span>';
  return '<span class="tag tag-hold">Hold</span>';
}

function ratingText(r) {
  if (!r) return 'N/A';
  const rl = r.toLowerCase();
  if (rl.includes('strong buy')) return 'Strong Buy';
  if (rl.includes('buy')) return 'Buy';
  if (rl.includes('sell')) return 'Sell';
  return 'Hold';
}

function scoreBar(score) {
  const pct = Math.min(100, Math.max(0, score * 10));
  const color = score >= 7 ? 'var(--green)' : score >= 4 ? 'var(--yellow)' : 'var(--red)';
  return `<div class="score-bar-wrap">
    <div class="score-bar-bg"><div class="score-bar-fill" style="width:${pct}%;background:${color}"></div></div>
    <span class="score-num" style="color:${color}">${score.toFixed(1)}</span>
  </div>`;
}

function computeScore(s) {
  let score = 5;
  const pe = parseFloat(s.pe);
  const peg = parseFloat(s.peg);
  const pb = parseFloat(s.pb);
  const roe = parseFloat(s.roe);
  const divYield = parseFloat(s.divYield);

  if (!isNaN(pe)) {
    if (pe < 10) score += 2;
    else if (pe < 15) score += 1.5;
    else if (pe < 25) score += 0.5;
    else if (pe > 40) score -= 1.5;
    else score -= 0.5;
  }

  if (!isNaN(peg)) {
    if (peg < 0.5) score += 2;
    else if (peg < 1.0) score += 1;
    else if (peg > 2) score -= 1;
  }

  if (!isNaN(pb)) {
    if (pb < 1) score += 1;
    else if (pb > 5) score -= 0.5;
  }

  if (!isNaN(roe) && roe > 15) score += 0.5;
  if (!isNaN(divYield) && divYield > 2) score += 0.3;

  const r = ratingText(s.analystRating);
  if (r === 'Strong Buy') score += 1;
  else if (r === 'Buy') score += 0.5;
  else if (r === 'Sell') score -= 1;

  return Math.min(10, Math.max(0, score));
}

function marketFlag(ticker) {
  return ticker.endsWith('.NS') || ticker.endsWith('.BO') ? '🇮🇳' : '🇺🇸';
}

// ── API Calls ─────────────────────────────────────────────────────

async function fetchStocksFromWorker() {
  try {
    const tickers = [
      ...WATCHLIST.IN.map(s => s.ticker),
      ...WATCHLIST.US.map(s => s.ticker),
    ];
    const res = await fetch(`${CONFIG.WORKER_ENDPOINT}?tickers=${tickers.join(',')}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn('Worker fetch failed, using fallback:', e.message);
    return null;
  }
}

// Fallback: Yahoo Finance via allorigins CORS proxy (public, no key needed)
async function fetchYahooFallback(ticker) {
  try {
    const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${ticker}?modules=summaryDetail,defaultKeyStatistics,financialData,recommendationTrend`;
    const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`;
    const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const outer = await res.json();
    const data = JSON.parse(outer.contents);
    const qs = data?.quoteSummary?.result?.[0];
    if (!qs) return null;

    const sd = qs.summaryDetail || {};
    const ks = qs.defaultKeyStatistics || {};
    const fd = qs.financialData || {};
    const rt = qs.recommendationTrend?.trend || [];

    // Derive analyst rating from buy/sell/hold counts
    let analystRating = null;
    if (rt.length > 0) {
      const t = rt[0];
      const buys = (t.strongBuy || 0) + (t.buy || 0);
      const sells = (t.strongSell || 0) + (t.sell || 0);
      const holds = t.hold || 0;
      const total = buys + sells + holds;
      if (total > 0) {
        const buyPct = buys / total;
        if (buyPct > 0.6) analystRating = (t.strongBuy || 0) > buys * 0.5 ? 'Strong Buy' : 'Buy';
        else if (sells > holds && sells > buys) analystRating = 'Sell';
        else analystRating = 'Hold';
      }
    }

    return {
      pe: sd.trailingPE?.raw ?? sd.forwardPE?.raw ?? null,
      peg: ks.pegRatio?.raw ?? null,
      pb: sd.priceToBook?.raw ?? null,
      ps: ks.priceToSalesTrailingTwelveMonths?.raw ?? null,
      roe: fd.returnOnEquity?.raw != null ? fd.returnOnEquity.raw * 100 : null,
      epsGrowth: ks.earningsQuarterlyGrowth?.raw != null ? ks.earningsQuarterlyGrowth.raw * 100 : null,
      revenueGrowth: fd.revenueGrowth?.raw != null ? fd.revenueGrowth.raw * 100 : null,
      divYield: sd.dividendYield?.raw != null ? sd.dividendYield.raw * 100 : null,
      debtToEquity: fd.debtToEquity?.raw ?? null,
      currentRatio: fd.currentRatio?.raw ?? null,
      analystRating,
      targetPrice: fd.targetMeanPrice?.raw ?? null,
      currentPrice: fd.currentPrice?.raw ?? sd.regularMarketPrice?.raw ?? null,
    };
  } catch (e) {
    console.warn(`Yahoo fallback failed for ${ticker}:`, e.message);
    return null;
  }
}

async function loadAllStocks() {
  if (state.loading) return;
  state.loading = true;
  setRefreshBtnState(true);
  showLoading();

  const allItems = [...WATCHLIST.IN, ...WATCHLIST.US];

  // Try worker first
  let workerData = await fetchStocksFromWorker();

  const results = [];

  // Batch Yahoo calls in groups of 5 to avoid hammering
  const batchSize = 5;
  for (let i = 0; i < allItems.length; i += batchSize) {
    const batch = allItems.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map(async (item) => {
      let metrics = workerData?.[item.ticker] || null;
      if (!metrics) {
        metrics = await fetchYahooFallback(item.ticker);
      }
      const stock = {
        ...item,
        market: item.ticker.endsWith('.NS') || item.ticker.endsWith('.BO') ? 'IN' : 'US',
        pe: metrics?.pe ?? null,
        peg: metrics?.peg ?? null,
        pb: metrics?.pb ?? null,
        ps: metrics?.ps ?? null,
        roe: metrics?.roe ?? null,
        epsGrowth: metrics?.epsGrowth ?? null,
        revenueGrowth: metrics?.revenueGrowth ?? null,
        divYield: metrics?.divYield ?? null,
        debtToEquity: metrics?.debtToEquity ?? null,
        currentRatio: metrics?.currentRatio ?? null,
        analystRating: metrics?.analystRating ?? null,
        targetPrice: metrics?.targetPrice ?? null,
        currentPrice: metrics?.currentPrice ?? null,
      };
      stock.score = computeScore(stock);
      return stock;
    }));
    results.push(...batchResults);
    // Partial render
    state.stocks = [...results];
    applyFilters();
    renderTable();
  }

  state.loading = false;
  setRefreshBtnState(false);
  updateStats();
  document.getElementById('lastUpdated').textContent =
    'Updated ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

// ── Render ────────────────────────────────────────────────────────

function showLoading() {
  document.getElementById('tableContainer').innerHTML = `
    <div class="loading-overlay">
      <div class="spinner"></div>
      <span class="loading-text">Fetching valuations from Yahoo Finance…</span>
    </div>`;
}

function renderTable() {
  const data = state.filtered;
  if (!data.length) {
    document.getElementById('tableContainer').innerHTML = `
      <div class="loading-overlay">
        <span class="loading-text">No stocks match current filters.</span>
      </div>`;
    return;
  }

  const html = `<table>
    <thead>
      <tr>
        <th data-sort="name">Company</th>
        <th data-sort="pe" class="num ${state.sortCol === 'pe' ? 'sorted' : ''}">P/E Ratio</th>
        <th data-sort="peg" class="num ${state.sortCol === 'peg' ? 'sorted' : ''}">PEG</th>
        <th data-sort="pb" class="num ${state.sortCol === 'pb' ? 'sorted' : ''}">P/B</th>
        <th data-sort="ps" class="num">P/S</th>
        <th data-sort="roe" class="num">ROE %</th>
        <th data-sort="epsGrowth" class="num">EPS Growth</th>
        <th data-sort="divYield" class="num">Div Yield</th>
        <th data-sort="analystRating">Rating</th>
        <th data-sort="score" class="num ${state.sortCol === 'score' ? 'sorted' : ''}">Score</th>
      </tr>
    </thead>
    <tbody>
      ${data.map(s => {
        const upside = s.targetPrice && s.currentPrice
          ? ((s.targetPrice - s.currentPrice) / s.currentPrice * 100).toFixed(1)
          : null;
        return `<tr onclick="openTicker('${s.ticker}')">
          <td class="td-company">
            <span class="flag">${marketFlag(s.ticker)}</span>
            <div class="company-name">${s.name}</div>
            <div class="company-ticker">${s.ticker.replace('.NS','').replace('.BO','')}</div>
            <div class="company-sector">${s.sector}</div>
          </td>
          <td class="num"><span class="${peColor(s.pe)}">${isNaN(parseFloat(s.pe)) ? 'N/A' : fmtNum(s.pe)}</span></td>
          <td class="num"><span class="${pegColor(s.peg)}" data-tip="PEG < 0.5 = deep value">${isNaN(parseFloat(s.peg)) ? 'N/A' : fmtNum(s.peg)}</span></td>
          <td class="num"><span class="${pbColor(s.pb)}">${isNaN(parseFloat(s.pb)) ? 'N/A' : fmtNum(s.pb)}</span></td>
          <td class="num">${isNaN(parseFloat(s.ps)) ? '<span class="val-na">N/A</span>' : fmtNum(s.ps)}</td>
          <td class="num">${isNaN(parseFloat(s.roe)) ? '<span class="val-na">N/A</span>' : '<span class="' + (s.roe > 15 ? 'val-good' : s.roe > 8 ? 'val-ok' : 'val-bad') + '">' + fmtNum(s.roe) + '%</span>'}</td>
          <td class="num">${isNaN(parseFloat(s.epsGrowth)) ? '<span class="val-na">N/A</span>' : '<span class="' + (s.epsGrowth > 0 ? 'val-good' : 'val-bad') + '">' + fmtNum(s.epsGrowth) + '%</span>'}</td>
          <td class="num">${isNaN(parseFloat(s.divYield)) ? '<span class="val-na">N/A</span>' : '<span class="val-ok">' + fmtNum(s.divYield) + '%</span>'}</td>
          <td>${ratingTag(s.analystRating)}${upside ? '<br><span style="font-size:9px;color:var(--text-dim)">Target: +' + upside + '%</span>' : ''}</td>
          <td class="num">${scoreBar(s.score)}</td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>`;

  document.getElementById('tableContainer').innerHTML = html;

  // Re-attach sort headers
  document.querySelectorAll('thead th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      if (state.sortCol === col) {
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortCol = col;
        state.sortDir = 'desc';
      }
      applyFilters();
      renderTable();
    });
  });
}

function updateStats() {
  const stocks = state.stocks;
  const strongBuys = stocks.filter(s => {
    const r = ratingText(s.analystRating);
    return r === 'Strong Buy' || r === 'Buy';
  }).length;

  const validPEGs = stocks.map(s => parseFloat(s.peg)).filter(v => !isNaN(v) && v > 0 && v < 10);
  const avgPEG = validPEGs.length ? (validPEGs.reduce((a, b) => a + b, 0) / validPEGs.length) : null;

  const validPEs = stocks.map(s => parseFloat(s.pe)).filter(v => !isNaN(v) && v > 0 && v < 100);
  const medianPE = validPEs.length ? validPEs.sort((a, b) => a - b)[Math.floor(validPEs.length / 2)] : null;

  document.getElementById('statBuy').textContent = strongBuys || '—';
  document.getElementById('statPEG').textContent = avgPEG ? avgPEG.toFixed(2) : '—';
  document.getElementById('statTotal').textContent = stocks.length || '—';
  document.getElementById('statPE').textContent = medianPE ? medianPE.toFixed(1) : '—';
}

function applyFilters() {
  let data = [...state.stocks];

  if (state.market !== 'all') {
    data = data.filter(s => s.market === state.market);
  }

  if (state.ratingFilter !== 'all') {
    data = data.filter(s => ratingText(s.analystRating) === state.ratingFilter);
  }

  if (state.searchQuery) {
    const q = state.searchQuery.toLowerCase();
    data = data.filter(s =>
      s.name.toLowerCase().includes(q) ||
      s.ticker.toLowerCase().includes(q) ||
      s.sector.toLowerCase().includes(q)
    );
  }

  // Sort
  data.sort((a, b) => {
    let av = a[state.sortCol], bv = b[state.sortCol];
    if (av == null) av = state.sortDir === 'asc' ? Infinity : -Infinity;
    if (bv == null) bv = state.sortDir === 'asc' ? Infinity : -Infinity;
    if (typeof av === 'string') av = av.toLowerCase();
    if (typeof bv === 'string') bv = bv.toLowerCase();
    return state.sortDir === 'asc' ? (av > bv ? 1 : -1) : (av < bv ? 1 : -1);
  });

  state.filtered = data;
}

function openTicker(ticker) {
  const cleanTicker = ticker.replace('.NS', '.NS').replace('.BO', '.BO');
  const url = ticker.includes('.NS') || ticker.includes('.BO')
    ? `https://finance.yahoo.com/quote/${cleanTicker}/`
    : `https://finance.yahoo.com/quote/${cleanTicker}/`;
  window.open(url, '_blank');
}

function setRefreshBtnState(loading) {
  const btn = document.getElementById('refreshBtn');
  btn.classList.toggle('loading', loading);
  btn.querySelector('span').textContent = loading ? '…' : '↻';
}

// ── Event Wiring ──────────────────────────────────────────────────

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    state.market = btn.dataset.market;
    applyFilters();
    renderTable();
  });
});

document.querySelectorAll('.chip').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    state.ratingFilter = btn.dataset.filter;
    applyFilters();
    renderTable();
  });
});

document.getElementById('refreshBtn').addEventListener('click', () => {
  if (!state.loading) loadAllStocks();
});

document.getElementById('searchInput').addEventListener('input', (e) => {
  state.searchQuery = e.target.value.trim();
  applyFilters();
  renderTable();
});

// ── Boot ──────────────────────────────────────────────────────────
loadAllStocks();
