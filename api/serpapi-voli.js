// Copiare in api/serpapi-voli.js sul ramo di test.
// Variabile server Vercel: SERPAPI_KEY (Preview e Development).
const API = 'https://serpapi.com/search.json';
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
async function query(params, key) {
  const url = new URL(API);
  Object.entries({...params, api_key:key}).forEach(([k,v])=>url.searchParams.set(k,String(v)));
  const r=await fetch(url,{signal:AbortSignal.timeout(25000)});
  const j=await r.json();
  if(!r.ok || j.error) throw new Error(j.error || 'Errore SerpApi');
  return j;
}
module.exports=async function handler(req,res){
 if(req.method!=='POST') return res.status(405).json({error:'Usare POST'});
 if(!process.env.SERPAPI_KEY) return res.status(503).json({error:'SERPAPI_KEY non configurata'});
 const {origine,destinazione,andata,ritorno,persone=1}=req.body||{};
 const n=Number(persone);
 if(![origine,destinazione].every(v=>typeof v==='string' && /^[A-Z]{3}$/.test(v)) || origine===destinazione || !validDate(andata) || !validDate(ritorno) || ritorno<=andata || !Number.isInteger(n) || n<1 || n>9) return res.status(400).json({error:'Parametri non validi'});
 const base={engine:'google_flights',departure_id:origine,arrival_id:destinazione,outbound_date:andata,return_date:ritorno,type:1,adults:n,currency:'EUR',hl:'it',gl:'it'};
 try {
   const first=await query(base,process.env.SERPAPI_KEY);
   const departures=[...(first.best_flights||[]),...(first.other_flights||[])];
   const selected=departures.find(f=>f.departure_token && Number.isFinite(Number(f.price)));
   if(!selected) return res.status(200).json({trovato:false,fase:'andata',nota:'Nessuna offerta con token disponibile'});
   const second=await query({...base,departure_token:selected.departure_token},process.env.SERPAPI_KEY);
   const returns=[...(second.best_flights||[]),...(second.other_flights||[])];
   const combinations=returns.filter(f=>Number.isFinite(Number(f.price))).slice(0,10).map(f=>({prezzoMostrato:Number(f.price),valuta:'EUR',bookingTokenDisponibile:!!f.booking_token,booking_token:f.booking_token||null,flights:f.flights||[]}));
   // NON convertire in prezzo totale passeggeri finche non e verificata la semantica della tariffa.
   return res.status(200).json({trovato:combinations.length>0,modalita:'verifica',origine,destinazione,andata,ritorno,persone:n,prezzoPerTuttiNonVerificato:true,offerte:combinations,nota:'Prezzi indicativi rilevati da Google Flights; disponibilita e importo finale da riconfermare. Se manca booking_token, non esiste un deep link all offerta verificato.'});
 } catch(e){return res.status(502).json({error:'Ricerca non riuscita',details:e.message});}
};
