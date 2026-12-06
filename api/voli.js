module.exports = async (req, res) => {
  const { origin = "", destination = "", dep = "", ret = "" } = req.query;
  const iata = /^[A-Z]{3}$/, day = /^\d{4}-\d{2}-\d{2}$/;
  if (!iata.test(origin) || !iata.test(destination) || !day.test(dep) || !day.test(ret)) {
    return res.status(400).json({ error: "parametri non validi" });
  }
  const token = process.env.TP_TOKEN;
  if (!token) return res.status(500).json({ error: "token mancante" });
  const cerca = async (d, r) => {
    const u = "https://api.travelpayouts.com/aviasales/v3/prices_for_dates?" +
      new URLSearchParams({ origin, destination, departure_at: d, return_at: r,
        one_way: "false", sorting: "price", direct: "false", currency: "eur", limit: "1" });
    const risposta = await fetch(u, { headers: { "X-Access-Token": token } });
    const j = await risposta.json();
    return j && j.data && j.data[0] ? j.data[0] : null;
  };
  try {
    let x = await cerca(dep, ret), tipo = "date";
    if (!x) { x = await cerca(dep.slice(0, 7), ret.slice(0, 7)); tipo = "mese"; }
    res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
    if (!x) return res.status(200).json({ trovato: false });
    return res.status(200).json({ trovato: true, tipo, prezzo: x.price, compagnia: x.airline });
  } catch (e) {
    return res.status(502).json({ error: "servizio non disponibile" });
  }
};
