
async function loadStocks() {

  try {

    const response = await fetch('/api/stocks');
    const data = await response.json();

    const table = document.getElementById('stockTable');

    table.innerHTML = '';

    data.stocks.forEach(stock => {

      table.innerHTML += `
      <tr>
        <td>${stock.symbol}</td>
        <td>${stock.name}</td>
        <td>₹${stock.price}</td>
        <td>${stock.pegRatio.toFixed(2)}</td>
        <td>${stock.sector}</td>
      </tr>
      `;
    });

    document.getElementById('count').innerText = data.stocks.length;

    const avgPeg =
      data.stocks.reduce((a,b)=>a+b.pegRatio,0)/data.stocks.length;

    document.getElementById('avgPeg').innerText =
      avgPeg.toFixed(2);

  } catch(err) {
    console.error(err);
    alert('API Failed');
  }
}

loadStocks();
