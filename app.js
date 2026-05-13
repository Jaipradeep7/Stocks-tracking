/* ===========================
   PEG Screener Pro – app.js
   =========================== */

const app = (() => {
  // ── State ──
  let state = {
    market: 'US',
    stocks: [],
    meta: {},
    loading: false,
    counts: { US: null, IN: null, ALL: null }
  };

  // ── DOM refs ──
  const $ = id => document.getElementById(id);

  // ── Format helpers ──
  function fmt(val, decimals = 2, fallback = '—') {
    if (val == null || isNaN(val)) return fallback;
    return Number(val).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }

  function fmtCap(n) {
    if (!n) return '—';
    if (n >= 1e12) return (n / 1e12).toFixed(2) + 'T';
    if (n >= 1e9)  return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6)  return (n / 1e6).toFixed(1) + 'M';
    return n.toLocaleString();
  }

  function pegClass(peg) {
    if (peg <= 0.3) return 'peg-excellent';
    if (peg <= 0.6) return 'peg-good';
    if (peg <= 1.0) return 'peg-fair';
    return 'peg-high';
  }

  function ratingClass(key) {
    const map = { strong_buy: 'r-strong_buy', buy: 'r-buy', hold: 'r-hold', sell: 'r-sell', strong_sell: 'r-strong_sell' };
    return map[key] || 'r-na';
  }

  function ratingLabel(key, rating) {
    if (key === 'strong_buy') return 'Strong Buy';
    if (key === 'buy')        return 'Buy';
    if (key === 'hold')       return 'Hold';
    if (key === 'sell')       return 'Sell';
    if (key === 'strong_sell')return 'Strong Sell';
    if (rating) {
      // Yahoo sometimes returns "1.5 - Buy" style
      const match = rating.match(/\d\.\d\s*[-–]\s*(.+)/);
      if (match) return match[1].trim();
      return rating;
    }
    return 'N/A';
  }

  function yahooLink(symbol) {
    return `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}`;
  }

  // ── Filter & sort stocks ──
  function filtered() {
    const maxPeg  = parseFloat($('filterMaxPeg').value || '1.0');
    const rating  = $('filterRating').value;
    const sort    = $('filterSort').value;
    const search  = $('filterSearch').value.toLowerCase().trim();

    const buySet      = new Set(['strong_buy', 'buy']);
    const buyAboveSet = new Set(['strong_buy', 'buy', 'hold']);
    const holdSet     = new Set(['strong_buy', 'buy', 'hold', 'sell', 'strong_sell']);

    let list = state.stocks.filter(s => s.pegRatio > 0 && s.pegRatio < maxPeg);

    if (rating === 'strong_buy') list = list.filter(s => s.ratingKey === 'strong_buy');
    else if (rating === 'buy_up')  list = list.filter(s => buySet.has(s.ratingKey));
    else if (rating === 'hold_up') list = list.filter(s => buyAboveSet.has(s.ratingKey));

    if (search) {
      list = list.filter(s =>
        s.symbol.toLowerCase().includes(search) ||
        (s.name && s.name.toLowerCase().includes(search))
      );
    }

    if (sort === 'peg_asc')       list.sort((a, b) => a.pegRatio - b.pegRatio);
    else if (sort === 'upside_desc') list.sort((a, b) => (b.upside || -999) - (a.upside || -999));
    else if (sort === 'mktcap_desc') list.sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0));
    else if (sort === 'pe_asc')    list.sort((a, b) => (a.trailingPE || 9999) - (b.trailingPE || 9999));

    return list;
  }

  // ── Render table ──
  function render() {
    const list = filtered();
    const tbody = $('tableBody');
    $('resultCount').textContent = `${list.length} result${list.length !== 1 ? 's' : ''}`;

    if (list.length === 0) {
      $('tableWrapper').style.display = 'none';
      $('emptyState').style.display = 'block';
      return;
    }

    $('emptyState').style.display = 'none';
    $('tableWrapper').style.display = 'block';

    tbody.innerHTML = list.map((s, i) => {
      const chgCls  = s.change >= 0 ? 'change-pos' : 'change-neg';
      const chgSign = s.change >= 0 ? '+' : '';
      const upsideCls = s.upside == null ? '' : s.upside >= 0 ? 'upside-pos' : 'upside-neg';
      const upsideSign = s.upside >= 0 ? '+' : '';

      return `
      <tr>
        <td class="td-rank">${i + 1}</td>
        <td class="td-sym"><a href="${yahooLink(s.symbol)}" target="_blank" rel="noopener">${s.symbol.replace('.NS','').replace('.BO','')}</a></td>
        <td class="td-name" title="${s.name || ''}">${s.name ? s.name.substring(0, 30) + (s.name.length > 30 ? '…' : '') : '—'}</td>
        <td class="td-mkt"><span class="mkt-badge ${s.market === 'IN' ? 'mkt-in' : 'mkt-us'}">${s.market === 'IN' ? '🇮🇳 IN' : '🇺🇸 US'}</span></td>
        <td class="num">${s.currency}${fmt(s.price)}</td>
        <td class="num ${chgCls}">${s.change != null ? chgSign + fmt(s.change, 2) + '%' : '—'}</td>
        <td class="td-peg"><span class="peg-pill ${pegClass(s.pegRatio)}">${fmt(s.pegRatio, 2)}</span></td>
        <td class="num ${s.trailingPE ? '' : 'na'}">${s.trailingPE ? fmt(s.trailingPE, 1) : '—'}</td>
        <td class="num ${s.forwardPE ? '' : 'na'}">${s.forwardPE ? fmt(s.forwardPE, 1) : '—'}</td>
        <td class="num ${s.priceToBook ? '' : 'na'}">${s.priceToBook ? fmt(s.priceToBook, 2) : '—'}</td>
        <td class="num ${s.evToEbitda ? '' : 'na'}">${s.evToEbitda ? fmt(s.evToEbitda, 1) : '—'}</td>
        <td class="num">${fmtCap(s.marketCap)}</td>
        <td class="num ${s.targetPrice ? '' : 'na'}">${s.targetPrice ? s.currency + fmt(s.targetPrice) : '—'}</td>
        <td class="${upsideCls}">${s.upside != null ? upsideSign + fmt(s.upside, 1) + '%' : '—'}</td>
        <td class="num ${s.dividendYield ? '' : 'na'}">${s.dividendYield ? fmt(s.dividendYield * 100, 2) + '%' : '—'}</td>
        <td class="td-rating">
          <span class="rating-chip ${ratingClass(s.ratingKey)}">
            ${ratingLabel(s.ratingKey, s.rating)}
          </span>
          ${s.analystCount ? `<br><small style="color:var(--text-muted);font-size:10px">${s.analystCount} analysts</small>` : ''}
        </td>
      </tr>`;
    }).join('');
  }

  // ── Update stats ──
  function updateStats(meta, stocks) {
    $('statScreened').textContent = meta.totalScreened || '—';
    $('statPegCount').textContent = meta.pegUnderOne || '—';
    $('statAvgPeg').textContent   = meta.avgPeg ? meta.avgPeg : '—';
    $('statBuyCount').textContent = meta.buyCount || 0;

    const withUpside = stocks.filter(s => s.upside != null);
    if (withUpside.length > 0) {
      const avg = withUpside.reduce((s, x) => s + x.upside, 0) / withUpside.length;
      $('statAvgUpside').textContent = (avg >= 0 ? '+' : '') + avg.toFixed(1) + '%';
      $('statAvgUpside').className = 'stat-num ' + (avg >= 0 ? 'green' : 'red');
    } else {
      $('statAvgUpside').textContent = '—';
    }

    if (!state.counts[state.market]) {
      state.counts[state.market] = meta.pegUnderOne;
      $('count' + state.market).textContent = meta.pegUnderOne || '—';
    }
  }

  // ── Fetch from Cloudflare Function ──
  async function load() {
    if (state.loading) return;
    state.loading = true;

    // UI: loading state
    $('loadingState').style.display = 'flex';
    $('tableWrapper').style.display = 'none';
    $('emptyState').style.display   = 'none';
    $('errorState').style.display   = 'none';
    $('refreshBtn').classList.add('loading');
    $('lastUpdated').textContent = 'Loading…';

    const maxPeg = $('filterMaxPeg').value || '1.0';

    try {
      const url = `/api/stocks?market=${state.market}&maxPeg=${maxPeg}`;
      const res = await fetch(url);
      const data = await res.json();

      if (data.error) throw new Error(data.message || 'API error');

      state.stocks = data.stocks || [];
      state.meta   = data.meta   || {};

      updateStats(state.meta, state.stocks);
      render();

      const d = new Date(state.meta.fetchedAt || Date.now());
      $('lastUpdated').textContent = 'Updated ' + d.toLocaleTimeString();
      $('loadingState').style.display = 'none';

    } catch (err) {
      console.error('Failed to load stocks:', err);
      $('loadingState').style.display = 'none';
      $('errorState').style.display   = 'flex';
      $('errorMsg').textContent = err.message || 'Network error. Make sure you\'re accessing the deployed Cloudflare Pages URL.';
    } finally {
      state.loading = false;
      $('refreshBtn').classList.remove('loading');
    }
  }

  // ── Market tab switching ──
  function setMarket(market) {
    if (state.market === market && state.stocks.length > 0) return;
    state.market = market;
    state.stocks = [];

    // Update tab UI
    document.querySelectorAll('.mktab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.market === market);
      btn.setAttribute('aria-selected', btn.dataset.market === market);
    });

    load();
  }

  // ── Reset filters ──
  function resetFilters() {
    $('filterMaxPeg').value  = '1.0';
    $('filterRating').value  = 'all';
    $('filterSort').value    = 'peg_asc';
    $('filterSearch').value  = '';
    render();
  }

  // ── Export CSV ──
  function exportCSV() {
    const list = filtered();
    if (!list.length) return alert('No data to export.');

    const headers = [
      'Symbol','Company','Market','Price','Change%','PEG',
      'P/E Trail','P/E Fwd','P/B','EV/EBITDA',
      'Market Cap','Target Price','Upside%','Dividend%','Rating','Analysts'
    ];

    const rows = list.map(s => [
      s.symbol, `"${(s.name||'').replace(/"/g,'""')}"`, s.market,
      s.price, s.change?.toFixed(2), s.pegRatio?.toFixed(2),
      s.trailingPE?.toFixed(1), s.forwardPE?.toFixed(1),
      s.priceToBook?.toFixed(2), s.evToEbitda?.toFixed(1),
      s.marketCap, s.targetPrice?.toFixed(2),
      s.upside?.toFixed(1), s.dividendYield ? (s.dividendYield*100).toFixed(2) : '',
      ratingLabel(s.ratingKey, s.rating), s.analystCount
    ].map(v => v == null ? '' : v));

    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `peg-screener-${state.market}-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
  }

  // ── Auto-refresh every 5 minutes ──
  setInterval(() => {
    if (!state.loading && state.stocks.length > 0) load();
  }, 5 * 60 * 1000);

  // ── Init ──
  document.addEventListener('DOMContentLoaded', () => load());

  return { load, setMarket, render, resetFilters, exportCSV };
})();
