// Test Preview: transfer an exact Google Flights booking option using its POST request.
// This does not confirm the final fare or ticket availability.
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).send('Usare POST');
 const {origine,destinazione,andata,ritorno,persone,booking_token,option_index}=req.body||{};
 const n=Number(persone),idx=Number(option_index||0);
 if(!process.env.SERPAPI_KEY)return res.status(503).send('Chiave non configurata');
 if(![origine,destinazione].every(v=>typeof v==='string'&&/^[A-Z]{3}$/.test(v))||origine===destinazione||!validDate(andata)||!validDate(ritorno)||ritorno<=andata||!Number.isInteger(n)||n<1||n>9||typeof booking_token!=='string'||booking_token.length<10||booking_token.length>10000||!/^[A-Za-z0-9_+=/-]+$/.test(booking_token)||!Number.isInteger(idx)||idx<0||idx>14)return res.status(400).send('Parametri non validi');
 const u=new URL('https://serpapi.com/search.json');
 Object.entries({engine:'google_flights',departure_id:origine,arrival_id:destinazione,outbound_date:andata,return_date:ritorno,type:'1',adults:String(n),currency:'EUR',hl:'it',gl:'it',booking_token,api_key:process.env.SERPAPI_KEY}).forEach(([k,v])=>u.searchParams.set(k,v));
 try{
  const r=await fetch(u,{signal:AbortSignal.timeout(25000)}),j=await r.json();
  if(!r.ok||j.error)throw Error('Offerta non disponibile');
  const options=(j.booking_options||[]).flatMap(o=>[o.together,o.separate].filter(Boolean));
  const option=options[idx];if(!option)return res.status(404).send('Opzione non trovata');
  const request=option.booking_request||{};
  const target=new URL(request.url||'https://invalid.example');
  // Only the documented Google Flights redirect POST endpoint; no arbitrary host.
  if(target.protocol!=='https:'||target.hostname!=='www.google.com'||target.pathname!=='/travel/clk/f'||typeof request.post_data!=='string')return res.status(422).send('Trasferimento non supportato per questa offerta');
  const data=new URLSearchParams(request.post_data);
  if(!data.size||data.size>20||request.post_data.length>30000)return res.status(422).send('Dati di trasferimento non validi');
  const inputs=[...data].map(([k,v])=>`<input type="hidden" name="${escape(k)}" value="${escape(v)}">`).join('');
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action https://www.google.com; base-uri 'none'; frame-ancestors 'none'");
  return res.status(200).send(`<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Continua alla prenotazione</title><main style="font:17px system-ui;max-width:600px;margin:60px auto;padding:25px"><h1>Continua alla prenotazione</h1><p>Itinerario: ${escape(origine)} → ${escape(destinazione)}, ${escape(andata)} / ${escape(ritorno)}, ${n} adulti.</p><p><strong>Il prezzo e la disponibilità devono essere confermati sul sito di prenotazione.</strong></p><form method="POST" action="${escape(target.toString())}">${inputs}<button style="padding:14px;background:#165cce;color:white;border:0;border-radius:8px;font-size:17px" type="submit">Continua su Google Flights</button></form></main></html>`);
 }catch{return res.status(502).send('Impossibile recuperare il trasferimento. Riprova con una nuova ricerca.');}
};
