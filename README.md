# ValuScope — Free Stock Valuation Screener

A beautiful, deployable stock screener for Indian (NSE/BSE) and US (NYSE/NASDAQ) markets.
Shows P/E, PEG, P/B, P/S, ROE, EPS growth, dividend yield, and analyst ratings — all from **free APIs**.

## 📊 What It Shows
- **P/E Ratio** — Price-to-Earnings (< 15 = cheap, > 25 = expensive)
- **PEG Ratio** — P/E ÷ Growth Rate (< 0.5 = deep value, < 1.0 = fair)
- **P/B Ratio** — Price-to-Book (< 1.5 = undervalued)
- **P/S Ratio** — Price-to-Sales
- **ROE %** — Return on Equity
- **EPS Growth** — Earnings growth
- **Dividend Yield** — Income return
- **Analyst Rating** — Strong Buy / Buy / Hold / Sell
- **ValuScore (0-10)** — Composite valuation score

## 🔌 Free APIs Used
| API | Coverage | Free Limit |
|-----|----------|------------|
| Yahoo Finance (via allorigins proxy) | IN + US stocks | Unlimited (public) |
| Financial Modeling Prep (FMP) | US stocks (deep data) | 250 req/day |

## 🚀 Deploy to Cloudflare Pages (Free)

### Option A: GitHub + Cloudflare Pages (Recommended)

1. **Push to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial ValuScope"
   git remote add origin https://github.com/YOUR_USERNAME/valuscope
   git push -u origin main
   ```

2. **Connect to Cloudflare Pages**
   - Go to https://pages.cloudflare.com
   - Click "Create a project" → "Connect to Git"
   - Select your repo
   - Build settings:
     - **Framework preset**: None
     - **Build command**: (leave empty)
     - **Build output directory**: `public`
   - Click "Save and Deploy"

3. **Add FMP API Key** (optional, but improves US data)
   - Get free key: https://financialmodelingprep.com/developer/docs/
   - Cloudflare Pages → Settings → Environment Variables
   - Add: `FMP_API_KEY` = `your_key_here`
   - Redeploy

### Option B: Wrangler CLI

```bash
# Install wrangler
npm install -g wrangler

# Login
wrangler login

# Deploy
wrangler pages deploy public --project-name valuscope
```

## 📁 Project Structure

```
valuscope/
├── public/
│   ├── index.html          # Main UI
│   └── app.js              # Frontend logic + Yahoo Finance calls
├── functions/
│   └── api/
│       └── stocks.js       # Cloudflare Worker (FMP proxy)
├── wrangler.toml           # Cloudflare config
└── README.md
```

## 🔧 Customizing the Watchlist

Edit `public/app.js` → `WATCHLIST` object:

```js
const WATCHLIST = {
  IN: [
    { ticker: 'RELIANCE.NS', name: 'Reliance Industries', sector: 'Conglomerate' },
    // Add more NSE stocks with .NS suffix
  ],
  US: [
    { ticker: 'NVDA', name: 'NVIDIA', sector: 'Technology' },
    // Add more US stocks (no suffix)
  ]
};
```

## 💡 How the ValuScore Works

Score ranges from 0–10 based on:
- **P/E < 10** → +2 pts | **P/E 10–15** → +1.5 pts | **P/E > 40** → -1.5 pts
- **PEG < 0.5** → +2 pts | **PEG 0.5–1.0** → +1 pt | **PEG > 2** → -1 pt
- **P/B < 1** → +1 pt
- **ROE > 15%** → +0.5 pts
- **Dividend > 2%** → +0.3 pts
- **Strong Buy rating** → +1 pt | **Sell** → -1 pt

Score ≥ 7 = Strong Buy candidate | Score 4–7 = Hold | Score < 4 = Avoid

## ⚠️ Disclaimer

This tool is for informational purposes only and does not constitute financial advice.
Always do your own research before investing.
