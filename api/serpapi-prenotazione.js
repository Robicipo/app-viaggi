// Vercel serverless: lookup delle opzioni di prenotazione di un itinerario selezionato.
// Solo ambiente Preview. Non esporre SERPAPI_KEY al browser.
const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
module.exports = async function handler(req,res) {
 if(req.method !== 'POST') return res.status(405).json({error:'Usare POST'});
 if(!process.env.SERPAPI_KEY) return res.status(503).json({error:'SERPAPI_KEY non configurata'});
 const {origine,destinazione,andata,ritorno,persone,booking_token}=req.body||{};
 const n=Number(persone);
 if(![origine,destinazione].every(x=>typeof x==='string' && /^[A-Z]{3}$/.test(x)) || origine===destinazione || !validDate(andata)||!validDate(ritorno)||ritorno<=andata||!Number.isInteger(n)||n<1||n>9||typeof booking_token!=='string'||booking_token.length<10||booking_token.length>10000||!/^[A-Za-z0-9_+=/-]+$/.test(booking_token)) return res.status(400).json({error:'Parametri non validi'});
 const url=new URL('https://serpapi.com/search.json');
 Object.entries({engine:'google_flights',departure_id:origine,arrival_id:destinazione,outbound_date:andata,return_date:ritorno,type:'1',adults:String(n),currency:'EUR',hl:'it',gl:'it',booking_token,api_key:process.env.SERPAPI_KEY}).forEach(([k,v])=>url.searchParams.set(k,v));
 try {
  const r=await fetch(url,{signal:AbortSignal.timeout(25000)}); const data=await r.json();
  if(!r.ok||data.error) return res.status(502).json({error:'Ricerca opzioni non riuscita',details:data.error||r.status});
  const opts=(data.booking_options||[]).flatMap(o=>[o.together,o.separate].filter(Boolean)).map(o=>{
    const local=(o.local_prices||[]).find(p=>p.currency==='EUR');
    const request=o.booking_request||{};
    const u=typeof request.url==='string'?request.url:null;
    let link=null;
    // Non trattare un booking_request POST come un semplice link GET.
    if(u&&!request.post_data){try{const parsed=new URL(u);if(parsed.protocol==='https:')link=parsed.toString()}catch{}}
    return {fornitore:o.book_with||'Non specificato',prezzo:local?.price??o.price??null,valuta:local?'EUR':null,titolo:o.option_title||null,linkDiretto:link,richiedeInvioPOST:!!request.post_data,bagagli:o.baggage_prices||[]};
  });
  return res.status(200).json({trovato:opts.length>0,opzioni:opts.slice(0,15),numeroPasseggeri:n,prezzoTotaleNonConfermato:true,nota:'Le opzioni possono richiedere un invio POST al venditore. I prezzi vanno riconfermati sul sito di prenotazione; non sono garanzie di disponibilita.'});
 }catch(e){return res.status(502).json({error:'Connessione non riuscita',details:e.name==='TimeoutError'?'Timeout':'Errore di rete'});}
};
