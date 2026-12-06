module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Metodo non consentito"
    });
  }

  const token = process.env.DUFFEL_ACCESS_TOKEN;

  if (!token) {
    return res.status(500).json({
      error: "Token Duffel non configurato"
    });
  }

  const { origine, destinazione, andata, ritorno, persone } = req.body || {};

  const adulti = Number(persone);

  const dataValida = (d) =>
    typeof d === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    !Number.isNaN(Date.parse(d)) &&
    new Date(d).toISOString().slice(0, 10) === d;

  if (
    !/^[A-Z]{3}$/.test(origine || "") ||
    !/^[A-Z]{3}$/.test(destinazione || "") ||
    !dataValida(andata) ||
    !dataValida(ritorno) ||
    ritorno <= andata ||
    !Number.isInteger(adulti) ||
    adulti < 1 ||
    adulti > 9
  ) {
    return res.status(400).json({
      error: "Parametri di ricerca non validi"
    });
  }

  const passengers = Array.from(
    { length: adulti },
    () => ({ type: "adult" })
  );

  const richiesta = {
    data: {
      slices: [
        {
          origin: origine,
          destination: destinazione,
          departure_date: andata
        },
        {
          origin: destinazione,
          destination: origine,
          departure_date: ritorno
        }
      ],
      passengers,
      cabin_class: "economy"
    }
  };

  try {
    const response = await fetch(
      "https://api.duffel.com/air/offer_requests?return_offers=true",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Duffel-Version": "v2",
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify(richiesta)
      }
    );

    const risultato = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error: "Ricerca Duffel non riuscita",
        details: risultato.errors?.map(e => e.message)
      });
    }

    const offerte = (risultato.data?.offers || [])
      .map(o => ({
        id: o.id,
        prezzo: Number(o.total_amount),
        valuta: o.total_currency,
        scadenza: o.expires_at,
        compagnia: o.owner?.name || null
      }))
      .filter(o => Number.isFinite(o.prezzo) && o.prezzo >= 0)
      .sort((a, b) => a.prezzo - b.prezzo);

    return res.status(200).json({
      trovato: offerte.length > 0,
      modalita: "test",
      origine,
      destinazione,
      andata,
      ritorno,
      persone: adulti,
      offerte: offerte.slice(0, 10)
    });

  } catch (errore) {
    return res.status(502).json({
      error: "Impossibile contattare Duffel"
    });
  }
};
