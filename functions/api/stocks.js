/**
 * Cloudflare Pages Function: /api/stocks  [v2 – crumb/cookie session fix]
 *
 * Root cause of 0 results: Yahoo Finance blocks plain Cloudflare server IPs.
 * Fix:
 *   1. Obtain a Yahoo session crumb + cookies via fc.yahoo.com
 *   2. Use them for all v7/finance/quote requests
 *   3. If still blocked, return serverBlocked:true → browser falls back
 *      to client-side Yahoo Finance fetching automatically.
 */

const US_STOCKS = [
  'AAPL','MSFT','GOOGL','AMZN','META','NVDA','TSLA','JPM','JNJ','V',
  'PG','XOM','UNH','HD','MA','BAC','CVX','ABBV','PFE','COST',
  'AVGO','DIS','TMO','ACN','MRK','LLY','CSCO','DHR','VZ','INTC',
  'TXN','WMT','NFLX','ABT','CRM','NEE','QCOM','AMD','HON','LOW',
  'AMGN','MS','IBM','CAT','GS','RTX','MDT','BA','SPGI','BLK',
  'ISRG','GILD','SYK','ADP','CI','MO','T','F','GM','ORCL',
  'SBUX','GE','WFC','C','AXP','KO','PEP','NKE','PYPL','SNOW'
];

const IN_STOCKS = [
  'RELIANCE.NS','TCS.NS','HDFCBANK.NS','INFY.NS','ICICIBANK.NS',
  'HINDUNILVR.NS','BAJFINANCE.NS','BHARTIARTL.NS','KOTAKBANK.NS','ASIANPAINT.NS',
  'AXISBANK.NS','ITC.NS','MARUTI.NS','LT.NS','SUNPHARMA.NS',
  'ULTRACEMCO.NS','HCLTECH.NS','WIPRO.NS','TITAN.NS','ONGC.NS',
  'NTPC.NS','NESTLEIND.NS','POWERGRID.NS','TECHM.NS','DIVISLAB.NS',
  'TATAMOTORS.NS','ADANIPORTS.NS','JSWSTEEL.NS','BAJAJFINSV.NS','HINDALCO.NS',
  'TATASTEEL.NS','DRREDDY.NS','SBILIFE.NS','BAJAJ-AUTO.NS','INDUSINDBK.NS',
  'CIPLA.NS','EICHERMOT.NS','COALINDIA.NS','BPCL.NS','HDFCLIFE.NS',
  'GRASIM.NS','BRITANNIA.NS','APOLLOHOSP.NS','SBIN.NS','TATACONSUM.NS',
  'M%26M.NS','HEROMOTOCO.NS','PIDILITIND.NS','PERSISTENT.NS','COFORGE.NS',
  'MPHASIS.NS','LTIM.NS','KPITTECH.NS','BANKBARODA.NS','RECLTD.NS'
];

// In-memory session (lives as long as this Worker isolate = up to ~30 mins)
let SESSION = { crumb: null, cookies: '', ts: 0 };
const SESSION_TTL = 20 * 60 * 1000;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function extractCookies(resp) {
  try {
    if (typeof resp.headers.getAll === 'function') {
      return resp.headers.getAll('set-cookie').map(c => c.split(';')[0]).join('; ');
    }
    const raw = resp.headers.get('set-cookie') || '';
    return raw.split(',').map(c => c.trim().split(';')[0]).join('; ');
  } catch { return ''; }
}

async function getSession() {
  if (SESSION.crumb && Date.now() - SESSION.ts < SESSION_TTL) return SESSION;

  let cookies = '';
  try {
    const r1 = await fetch('https://fc.yahoo.com', {
      redirect: 'follow',
      headers: { 'User-Agent': UA, 'Accept': 'text/html,*/*', 'Accept-Language': 'en-US,en;q=0.9' }
    });
    cookies = extractCookies(r1);
  } catch (e) { console.warn('fc.yahoo.com failed:', e.message); }

  try {
    const r2 = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', {
      headers: {
        'User-Agent': UA,
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': 'https://finance.yahoo.com/',
        ...(cookies ? { Cookie: cookies } : {})
      }
    });
    if (r2.ok) {
      const crumb = (await r2.text()).trim();
      if (crumb && crumb.length < 30 && !crumb.includes('<')) {
        SESSION = { crumb, cookies, ts: Date.now() };
        console.log('[session] crumb obtained:', crumb.slice(0,5) + '…');
        return SESSION;
      }
    }
  } catch (e) { console.warn('crumb fetch failed:', e.message); }

  return SESSION; // return whatever exists (might be null)
}

async function batchQuote(symbols, crumb, cookies) {
  const sym = symbols.join(',');
  const crumbQ = crumb ? `&crumb=${encodeURIComponent(crumb)}` : '';
  const hdrs = {
    'User-Agent': UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://finance.yahoo.com/',
    ...(cookies ? { Cookie: cookies } : {})
  };

  for (const host of ['query2', 'query1']) {
    try {
      const url = `https://${host}.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(sym)}&formatted=false&lang=en-US&region=US&corsDomain=finance.yahoo.com${crumbQ}`;
      const r = await fetch(url, { headers: hdrs });
      if (!r.ok) { console.warn(`${host} returned ${r.status}`); continue; }
      const json = await r.json();
      const result = json?.quoteResponse?.result;
      if (result?.length) return result;
    } catch (e) { console.warn(`${host} error:`, e.message); }
  }
  return [];
}

async function fetchAll(symbols) {
  const { crumb, cookies } = await getSession();
  const CHUNK = 20;
  const chunks = [];
  for (let i = 0; i < symbols.length; i += CHUNK) chunks.push(symbols.slice(i, i + CHUNK));
  const rows = await Promise.all(chunks.map(c => batchQuote(c, crumb, cookies)));
  return rows.flat();
}

function mapStock(q) {
  const isIN = q.symbol?.endsWith('.NS') || q.symbol?.endsWith('.BO');
  const price = q.regularMarketPrice;
  const target = q.targetMeanPrice;
  return {
    symbol: q.symbol,
    name: q.shortName || q.longName || q.symbol,
    market: isIN ? 'IN' : 'US',
    currency: isIN ? '₹' : '$',
    price,
    change: q.regularMarketChangePercent,
    pegRatio: q.pegRatio,
    trailingPE: q.trailingPE,
    forwardPE: q.forwardPE,
    priceToBook: q.priceToBook,
    evToEbitda: q.enterpriseToEbitda,
    marketCap: q.marketCap,
    targetPrice: target,
    upside: (target && price) ? (target - price) / price * 100 : null,
    dividendYield: q.trailingAnnualDividendYield,
    ratingKey: q.recommendationKey,
    rating: q.averageAnalystRating,
    analystCount: q.numberOfAnalystOpinions,
    beta: q.beta,
    eps: q.epsTrailingTwelveMonths,
    fiftyTwoWeekLow: q.fiftyTwoWeekLow,
    fiftyTwoWeekHigh: q.fiftyTwoWeekHigh,
  };
}

// ── Route: /api/stocks/crumb ── lets the browser get a crumb for client-side fetching
async function handleCrumb() {
  const { crumb, cookies } = await getSession();
  return { crumb, cookies };
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const CORS = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'public, max-age=180',
  };

  // Sub-route: /api/stocks/crumb
  if (url.pathname.includes('/crumb')) {
    const data = await handleCrumb();
    return new Response(JSON.stringify(data), { headers: CORS });
  }

  const market = url.searchParams.get('market') || 'US';
  const maxPeg = parseFloat(url.searchParams.get('maxPeg') || '1.0');

  try {
    const symbols =
      market === 'US'  ? US_STOCKS :
      market === 'IN'  ? IN_STOCKS :
      [...US_STOCKS, ...IN_STOCKS];

    const raw = await fetchAll(symbols);

    // If Yahoo Finance returned nothing at all → tell browser to use fallback
    if (raw.length === 0) {
      return new Response(JSON.stringify({
        error: true, serverBlocked: true,
        message: 'Server IP blocked by Yahoo Finance. Browser fallback will activate.',
        stocks: [], meta: {}
      }), { status: 503, headers: CORS });
    }

    const all = raw.filter(q => q?.price).map(mapStock);
    const withPeg = all.filter(s => s.pegRatio != null && !isNaN(s.pegRatio) && s.pegRatio > 0);
    const filtered = withPeg.filter(s => s.pegRatio < maxPeg).sort((a, b) => a.pegRatio - b.pegRatio);
    const buyCount = filtered.filter(s => ['strong_buy','buy'].includes(s.ratingKey)).length;
    const avgPeg = withPeg.length ? (withPeg.reduce((s, x) => s + x.pegRatio, 0) / withPeg.length).toFixed(2) : null;

    return new Response(JSON.stringify({
      stocks: filtered,
      meta: { source: 'server', totalScreened: all.length, withPegData: withPeg.length, pegUnderOne: filtered.length, avgPeg, buyCount, market, fetchedAt: new Date().toISOString() }
    }), { headers: CORS });

  } catch (err) {
    console.error('[main]', err.message);
    return new Response(JSON.stringify({
      error: true, serverBlocked: true,
      message: err.message, stocks: [], meta: {}
    }), { status: 503, headers: CORS });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }
  });
}
