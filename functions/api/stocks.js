/**
 * ValuScope — Cloudflare Pages Function
 * File: functions/api/stocks.js
 *
 * This Worker proxies requests to Financial Modeling Prep (FMP) free tier
 * and Yahoo Finance, keeping your API key secret server-side.
 *
 * SETUP:
 * 1. Go to https://financialmodelingprep.com/developer/docs/
 * 2. Sign up free → get API key (250 requests/day)
 * 3. In Cloudflare Pages dashboard → Settings → Environment Variables
 *    Add: FMP_API_KEY = your_key_here
 *
 * DEPLOY:
 *   npx wrangler pages deploy public --project-name valuscope
 */

export async function onRequest(context) {
  const { request, env } = context;

  // CORS headers
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'public, max-age=300', // Cache 5 mins
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers });
  }

  const url = new URL(request.url);
  const tickersParam = url.searchParams.get('tickers');

  if (!tickersParam) {
    return new Response(JSON.stringify({ error: 'No tickers provided' }), { status: 400, headers });
  }

  const tickers = tickersParam.split(',').slice(0, 60); // max 60
  const FMP_KEY = env.FMP_API_KEY || '';

  if (!FMP_KEY) {
    // Return empty so frontend falls back to Yahoo Finance public endpoints
    return new Response(JSON.stringify({}), { headers });
  }

  // Separate US and Indian tickers
  const usTickers = tickers.filter(t => !t.includes('.NS') && !t.includes('.BO'));
  const inTickers = tickers.filter(t => t.includes('.NS') || t.includes('.BO'));

  const results = {};

  // ── FMP: US Stocks ─────────────────────────────────────────────
  if (usTickers.length > 0) {
    try {
      // Batch ratios call
      const ratiosUrl = `https://financialmodelingprep.com/api/v3/ratios-ttm/${usTickers.join(',')}?apikey=${FMP_KEY}`;
      const ratiosRes = await fetch(ratiosUrl);
      const ratiosData = await ratiosRes.json();

      // Quote call for current prices
      const quoteUrl = `https://financialmodelingprep.com/api/v3/quote/${usTickers.join(',')}?apikey=${FMP_KEY}`;
      const quoteRes = await fetch(quoteUrl);
      const quoteData = await quoteRes.json();

      // Analyst ratings
      for (const ticker of usTickers.slice(0, 20)) {
        const ratingUrl = `https://financialmodelingprep.com/api/v3/rating/${ticker}?apikey=${FMP_KEY}`;
        const ratingRes = await fetch(ratingUrl);
        const ratingData = await ratingRes.json();

        const ratio = Array.isArray(ratiosData)
          ? ratiosData.find(r => r.symbol === ticker)
          : null;
        const quote = Array.isArray(quoteData)
          ? quoteData.find(q => q.symbol === ticker)
          : null;
        const rating = Array.isArray(ratingData) && ratingData.length > 0
          ? ratingData[0]
          : null;

        results[ticker] = {
          pe: ratio?.peRatioTTM ?? quote?.pe ?? null,
          peg: ratio?.pegRatioTTM ?? null,
          pb: ratio?.priceToBookRatioTTM ?? null,
          ps: ratio?.priceToSalesRatioTTM ?? null,
          roe: ratio?.returnOnEquityTTM != null ? ratio.returnOnEquityTTM * 100 : null,
          epsGrowth: null, // FMP needs separate growth endpoint
          revenueGrowth: null,
          divYield: ratio?.dividendYieldTTM != null ? ratio.dividendYieldTTM * 100 : null,
          debtToEquity: ratio?.debtEquityRatioTTM ?? null,
          currentRatio: ratio?.currentRatioTTM ?? null,
          analystRating: rating?.ratingRecommendation ?? null,
          targetPrice: null,
          currentPrice: quote?.price ?? null,
        };
      }
    } catch (e) {
      console.error('FMP US error:', e);
    }
  }

  // ── FMP: Indian Stocks via Yahoo Finance from Worker ────────────
  // FMP doesn't cover Indian stocks on free tier, so we pass through
  // and let the frontend handle them via Yahoo Finance CORS proxy

  return new Response(JSON.stringify(results), { headers });
}
