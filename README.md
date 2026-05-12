# 📊 PEG Screener Pro

**Live PEG ratio screener for Indian 🇮🇳 & US 🇺🇸 stocks — deployed on Cloudflare Pages (100% free)**

Screens 130+ stocks in real-time using Yahoo Finance's free API.
Filters stocks with **PEG < 1** (growth at a discount), shows analyst ratings, target prices, and full valuation metrics.

---

## ✨ Features

- 🔴 **Live data** from Yahoo Finance (free, no API key needed)
- 📉 **PEG < 1 filter** – screens for undervalued growth stocks
- 🇮🇳 **Nifty 50 + midcaps** (60 Indian stocks via Yahoo Finance .NS symbols)
- 🇺🇸 **S&P 500 large caps** (70 US stocks)
- 💬 **Analyst ratings** – Strong Buy / Buy / Hold / Sell
- 🎯 **Target prices + upside %**
- 📊 **Full valuation panel** – P/E, Forward P/E, P/B, EV/EBITDA
- ⬇️ **CSV export**
- 🔄 **Auto-refresh** every 5 minutes
- 📱 **Responsive design** – works on mobile

---

## 🏗️ Project Structure

```
peg-screener/
├── index.html              ← Main SPA (no build needed)
├── styles.css              ← Dark financial terminal theme
├── app.js                  ← Frontend logic & filtering
├── functions/
│   └── api/
│       └── stocks.js       ← Cloudflare Pages Function (backend proxy)
├── package.json
└── README.md
```

**How it works:**
1. Browser loads `index.html` (served by Cloudflare Pages CDN)
2. JavaScript calls `/api/stocks?market=US` (your Cloudflare Pages Function)
3. The Function fetches from Yahoo Finance server-side (no CORS issues)
4. Returns filtered JSON with PEG ratios, ratings, valuations
5. Frontend renders the table

---

## 🚀 Deployment on Cloudflare Pages (Step-by-Step)

### Option A: Deploy via GitHub (Recommended)

**Step 1 – Push to GitHub**
```bash
git init
git add .
git commit -m "Initial commit: PEG Screener Pro"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/peg-screener.git
git push -u origin main
```

**Step 2 – Create Cloudflare Pages project**
1. Go to [dash.cloudflare.com](https://dash.cloudflare.com)
2. Click **Workers & Pages** in the sidebar
3. Click **Create** → **Pages** → **Connect to Git**
4. Authorize GitHub and select your `peg-screener` repository
5. Configure build settings:
   - **Framework preset**: `None`
   - **Build command**: *(leave empty)*
   - **Build output directory**: `/` (root)
6. Click **Save and Deploy**

Cloudflare will auto-detect the `functions/` directory and deploy the Pages Functions automatically.

**Step 3 – Access your site**
Your site will be live at: `https://peg-screener-pro.pages.dev`
(or your custom subdomain — you can change this in project settings)

---

### Option B: Deploy via Wrangler CLI

**Step 1 – Install Wrangler**
```bash
npm install -g wrangler
```

**Step 2 – Login to Cloudflare**
```bash
wrangler login
```
This opens a browser window. Authorize Wrangler.

**Step 3 – Deploy**
```bash
cd peg-screener
npm run deploy
```

Or manually:
```bash
wrangler pages deploy . --project-name peg-screener-pro
```

**Step 4 – Verify Functions are deployed**
```bash
# After deploy, test the API endpoint:
curl https://peg-screener-pro.pages.dev/api/stocks?market=US
```

---

### Option C: Local Development

```bash
npm install
npm run dev
# Opens at http://localhost:8788
```

The Wrangler dev server emulates Cloudflare Pages Functions locally.

---

## ⚙️ Configuration

### Adding More Stocks

Edit `functions/api/stocks.js`:

```javascript
const US_STOCKS = [
  'AAPL', 'MSFT', ... // Add S&P 500 tickers here
];

const IN_STOCKS = [
  'RELIANCE.NS', 'TCS.NS', ... // Add NSE tickers with .NS suffix
];
```

For BSE stocks, use `.BO` suffix (e.g., `RELIANCE.BO`).

### Changing Cache Duration

In `functions/api/stocks.js`, find:
```javascript
cf: { cacheTtl: 300, cacheEverything: true }
```
Change `300` (5 minutes) to your preferred cache duration in seconds.

---

## 🔧 Troubleshooting

### "No data loading" on the website
- Make sure you're accessing the **deployed Cloudflare Pages URL**, not a local file
- The Pages Function (`/api/stocks`) only works when deployed or run via `npm run dev`
- Check Cloudflare Pages → your project → **Functions** tab for error logs

### Yahoo Finance returning empty data
- Yahoo Finance occasionally blocks requests. Refresh and try again.
- The app fetches in parallel batches — partial results will still display
- If consistently empty, check the Functions logs in Cloudflare dashboard

### Cloudflare Pages not detecting Functions
- Ensure the folder is exactly `functions/api/stocks.js` (lowercase)
- The file must export `onRequestGet` or `onRequest`
- Redeploy from Cloudflare dashboard if needed

### CORS errors in browser console
- This only happens when you open `index.html` directly as a file (not via a server)
- Always access via `localhost:8788` (dev) or your Pages URL (production)

---

## 📊 Data Sources & Limitations

| Data Point | Source | Availability |
|---|---|---|
| Live prices | Yahoo Finance | ✅ All stocks |
| PEG Ratio | Yahoo Finance | ~70% of stocks |
| Analyst rating | Yahoo Finance | ~80% of stocks |
| Target price | Yahoo Finance | ~75% of stocks |
| P/E, P/B, EV/EBITDA | Yahoo Finance | ~85% of stocks |
| Dividend yield | Yahoo Finance | ✅ Where applicable |

**Note**: Yahoo Finance's unofficial API has no SLA. Data is delayed ~15 minutes for most markets.

---

## 📈 How PEG Ratio Works

```
PEG = P/E Ratio ÷ EPS Growth Rate

PEG < 1  → Stock may be undervalued relative to growth (VALUE PICK)
PEG = 1  → Fairly valued
PEG > 1  → Premium valuation vs growth
```

Peter Lynch popularized PEG < 1 as a key value indicator.
Always combine with qualitative analysis before investing.

---

## 🆓 Cost

**100% Free on Cloudflare Pages:**
- Pages hosting: Free (unlimited static requests)
- Pages Functions: 100,000 requests/day free
- Yahoo Finance API: Free (unofficial, no key needed)
- Custom domain: Free (if you own one, add it in Pages settings)

---

## ⚠️ Disclaimer

This tool is for **informational purposes only** and does not constitute financial advice.
Past performance does not guarantee future results.
Always consult a SEBI-registered advisor (for Indian markets) or a licensed financial advisor before investing.

---

*Built with ❤️ for Indian & global value investors. Powered by Cloudflare Pages + Yahoo Finance.*
