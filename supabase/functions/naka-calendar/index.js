import "../../../calendar.js";
const C=globalThis.NakaCalendar;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
async function rpc(name,params){
  const response=await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/rpc/naka_"+name,{
    method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify(params)
  });
  if(!response.ok)throw Error("Database unavailable");
  return name==="sent"?null:response.json();
}
async function reminders(secret){
  if(!secret)return new Response(null,{status:403});
  const data=await rpc("digest",{secret});
  if(!data)return new Response(null,{status:403});
  if(!data.key||!data.sender)return new Response(null,{status:503});
  const day=C.today(), events=C.events(data.payload);
  let failed=false;
  for(const p of data.people||[]){
    const due=events.filter(e=>e.owner===p.owner && e.status!=="done" && ["tasks","plan"].includes(e.kind)
      && [-1,1,7].some(n=>C.add(day,n)===e.end));
    if(!due.length)continue;
    const text=due.map(e=>(e.end<day?"Überfällig":"Fällig")+" am "+e.end.split("-").reverse().join(".")+" · "+e.title).join("\n");
    const response=await fetch("https://api.resend.com/emails",{method:"POST",
      headers:{Authorization:"Bearer "+data.key,"Content-Type":"application/json","Idempotency-Key":"naka-"+p.id+"-"+day},
      body:JSON.stringify({from:data.sender,to:[p.email],subject:"NAKA · Deine Fristen",text})});
    if(response.ok)await rpc("sent",{uid:p.id,sent_day:day});
    else failed=true;
    await new Promise(resolve=>setTimeout(resolve,550));
  }
  return new Response(null,{status:failed?502:204});
}
Deno.serve(async req=>{
  try{
    if(req.method==="POST")return await reminders(req.headers.get("x-naka-cron"));
    const token=new URL(req.url).searchParams.get("key");
    if(req.method!=="GET"||!token||!/^[a-f0-9]{64}$/.test(token))return new Response(null,{status:404});
    const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
    const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
    const data=await rpc("feed",{hash});
    if(!data)return new Response(null,{status:404});
    const rows=C.events(data.payload).filter(e=>data.kinds.includes(e.kind)&&(!data.mine||e.owner===data.owner));
    return new Response(C.ics(rows),{headers:{"Content-Type":"text/calendar; charset=utf-8","Cache-Control":"private, no-store"}});
  }catch{return new Response(null,{status:503});}
});
