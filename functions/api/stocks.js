/**
 * Cloudflare Pages Function: /api/stocks
 * Proxies Yahoo Finance to fetch live stock data with PEG ratios
 *
 * FIX: Uses v8 endpoint + query2 fallback + better headers to avoid Yahoo blocks
 */

const US_STOCKS = [
  'AAPL','MSFT','GOOGL','AMZN','META','NVDA','TSLA','JPM','JNJ','V',
  'PG','XOM','UNH','HD','MA','BAC','CVX','ABBV','PFE','COST',
  'AVGO','DIS','TMO','ACN','MRK','LLY','CSCO','DHR','VZ','INTC',
  'TXN','WMT','NFLX','ABT','CRM','NEE','QCOM','AMD','HON','LOW',
  'AMGN','MS','IBM','CAT','GS','RTX','MDT','BA','SPGI','BLK',
  'ISRG','GILD','SYK','ADP','CI','MO','T','F','GM','ORCL',
  'SBUX','MMM','GE','WFC','C','USB','AXP','BX','KO','PEP'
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
  'M&M.NS','HEROMOTOCO.NS','PIDILITIND.NS','PERSISTENT.NS','COFORGE.NS',
  'MPHASIS.NS','LTIM.NS','HAPPSTMNDS.NS','KPITTECH.NS','BANKBARODA.NS',
  'CANBK.NS','PNB.NS','RECLTD.NS','PFC.NS','IRFC.NS'
];

const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Origin': 'https://finance.yahoo.com',
  'Referer': 'https://finance.yahoo.com/',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-site',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache'
};

async function fetchYahooQuotes(symbols) {
  const symbolStr = symbols.join(',');

  const endpoints = [
    `https://query1.finance.yahoo.com/v8/finance/quote?symbols=${encodeURIComponent(symbolStr)}&formatted=false&lang=en-US&region=US`,
    `https://query2.finance.yahoo.com/v8/finance/quote?symbols=${encodeURIComponent(symbolStr)}&formatted=false&lang=en-US&region=US`,
    `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbolStr)}&formatted=false&lang=en-US&region=US&corsDomain=finance.yahoo.com`,
  ];

  let lastError = null;

  for (const url of endpoints) {
    try {
      const response = await fetch(url, {
        headers: YAHOO_HEADERS,
        cf: { cacheTtl: 300, cacheEverything: false }
      });

      if (response.status === 429) {
        lastError = new Error(`Rate limited (429) on ${url}`);
        continue;
      }

      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status} from ${url}`);
        continue;
      }

      const data = await response.json();
      const results = data?.quoteResponse?.result;

      if (!results || results.length === 0) {
        lastError = new Error(`Empty result from ${url}`);
        continue;
      }

      return results;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('All Yahoo Finance endpoints failed');
}

async function fetchBatch(allSymbols, chunkSize = 10) {
  const results = [];
  const chunks = [];
  for (let i = 0; i < allSymbols.length; i += chunkSize) {
    chunks.push(allSymbols.slice(i, i + chunkSize));
  }

  const responses = await Promise.allSettled(chunks.map(chunk => fetchYahooQuotes(chunk)));
  let failCount = 0;
  for (const r of responses) {
    if (r.status === 'fulfilled') {
      results.push(...r.value);
    } else {
      failCount++;
      console.error('Chunk failed:', r.reason?.message);
    }
  }

  if (failCount === chunks.length) {
    throw new Error('Yahoo Finance is currently unavailable. All requests were blocked or failed.');
  }

  return results;
}

function formatStock(q) {
  const price = q.regularMarketPrice;
  const target = q.targetMeanPrice;
  const upside = target && price ? ((target - price) / price * 100) : null;
  const isIndian = q.symbol?.endsWith('.NS') || q.symbol?.endsWith('.BO');
  const currency = isIndian ? '₹' : '$';

  return {
    symbol: q.symbol,
    name: q.shortName || q.longName || q.symbol,
    market: isIndian ? 'IN' : 'US',
    currency,
    price,
    change: q.regularMarketChangePercent,
    pegRatio: q.pegRatio,
    trailingPE: q.trailingPE,
    forwardPE: q.forwardPE,
    priceToBook: q.priceToBook,
    priceToSales: q.priceToSalesTrailing12Months,
    evToEbitda: q.enterpriseToEbitda,
    marketCap: q.marketCap,
    targetPrice: target,
    upside,
    dividendYield: q.trailingAnnualDividendYield,
    rating: q.averageAnalystRating || null,
    ratingKey: q.recommendationKey,
    analystCount: q.numberOfAnalystOpinions,
    eps: q.epsTrailingTwelveMonths,
    epsForward: q.epsForward,
    beta: q.beta,
    fiftyTwoWeekLow: q.fiftyTwoWeekLow,
    fiftyTwoWeekHigh: q.fiftyTwoWeekHigh,
    exchange: q.fullExchangeName
  };
}

export async function onRequestGet(context) {
  const { request } = context;
  const url = new URL(request.url);
  const market = url.searchParams.get('market') || 'US';
  const maxPeg = parseFloat(url.searchParams.get('maxPeg') || '1.0');

  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'public, max-age=300'
  };

  try {
    let symbols = [];
    if (market === 'US') symbols = US_STOCKS;
    else if (market === 'IN') symbols = IN_STOCKS;
    else symbols = [...US_STOCKS, ...IN_STOCKS];

    const raw = await fetchBatch(symbols, 10);

    const all = raw
      .filter(q => q && q.regularMarketPrice)
      .map(formatStock);

    const withPeg = all.filter(s => s.pegRatio !== null && s.pegRatio !== undefined && !isNaN(s.pegRatio));
    const filtered = withPeg.filter(s => s.pegRatio > 0 && s.pegRatio < maxPeg);

    filtered.sort((a, b) => a.pegRatio - b.pegRatio);

    const buyRatings = ['strong_buy', 'buy'];
    const buyCount = filtered.filter(s => buyRatings.includes(s.ratingKey)).length;
    const avgPeg = withPeg.length > 0
      ? (withPeg.reduce((sum, s) => sum + s.pegRatio, 0) / withPeg.length).toFixed(2)
      : null;

    return new Response(JSON.stringify({
      stocks: filtered,
      meta: {
        totalScreened: all.length,
        withPegData: withPeg.length,
        pegUnderOne: filtered.length,
        avgPeg,
        buyCount,
        fetchedAt: new Date().toISOString(),
        market
      }
    }), { headers });

  } catch (err) {
    return new Response(JSON.stringify({
      error: true,
      message: err.message || 'Failed to fetch stock data',
      stocks: [],
      meta: {}
    }), { status: 500, headers });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}
