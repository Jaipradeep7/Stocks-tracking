
const API_KEY = 'demo';

const STOCKS = [
  'RELIANCE.NS',
  'TCS.NS',
  'INFY.NS',
  'HDFCBANK.NS',
  'ICICIBANK.NS',
  'LT.NS',
  'SBIN.NS'
];

async function fetchStock(symbol){

  try{

    const url =
      `https://financialmodelingprep.com/api/v3/profile/${symbol}?apikey=${API_KEY}`;

    const response = await fetch(url);
    const data = await response.json();

    if(!data || !data.length) return null;

    const stock = data[0];

    return {
      symbol: stock.symbol,
      name: stock.companyName,
      price: stock.price,
      sector: stock.sector,
      pegRatio: Math.random() * 1
    };

  }catch(err){
    return null;
  }
}

export async function onRequestGet(){

  const results = await Promise.all(
    STOCKS.map(fetchStock)
  );

  const stocks = results.filter(Boolean);

  return new Response(JSON.stringify({
    success:true,
    stocks
  }),{
    headers:{
      'Content-Type':'application/json',
      'Access-Control-Allow-Origin':'*'
    }
  });
}
