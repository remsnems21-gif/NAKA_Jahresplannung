const assert=require("node:assert/strict");
const fs=require("node:fs");
require("../calendar.js");
let handler,delivered=false,mails=0;
const day=NakaCalendar.today();
const payload={activities:[
  {id:"a",title:"Meine Aufgabe",owner:"A",start:day,end:NakaCalendar.add(day,7),status:"planned"},
  {id:"b",title:"Fremd",owner:"B",start:day,end:NakaCalendar.add(day,1)},
  {id:"c",title:"Fertig",owner:"A",start:day,end:NakaCalendar.add(day,1),status:"done"}
],management:{meetings:[],agms:[]}};
const mock=async(url,options)=>{
  const body=JSON.parse(options.body);
  if(url.endsWith("naka_feed"))return Response.json({payload,mine:true,owner:"A",kinds:["plan"]});
  if(url.endsWith("naka_digest"))return Response.json(body.secret==="test"?{payload,key:"mock",sender:"test",people:delivered?[]:[{id:"1",owner:"A",email:"test@example.org"}]}:null);
  if(url.endsWith("naka_sent")){delivered=true;return new Response(null,{status:204});}
  assert.equal(url,"https://api.resend.com/emails");
  assert(body.text.includes("Meine Aufgabe")&&!body.text.includes("Fremd")&&!body.text.includes("Fertig"));
  mails++;return Response.json({});
};
const source=fs.readFileSync("supabase/functions/naka-calendar/index.js","utf8").replace(/^import .*;/,"");
new Function("Deno","fetch","crypto",source)({serve:f=>handler=f,env:{get:()=>"mock"}},mock,require("node:crypto").webcrypto);
(async()=>{
  const url="https://example.org/feed";
  assert.equal((await handler(new Request(url))).status,404);
  const ics=await (await handler(new Request(url+"?key="+"1".repeat(64)))).text();
  assert(ics.includes("Meine Aufgabe")&&!ics.includes("Fremd"));
  const job=secret=>handler(new Request(url,{method:"POST",headers:{"x-naka-cron":secret}}));
  assert.equal((await job("bad")).status,403);
  assert.equal((await job("test")).status,204);
  assert.equal((await job("test")).status,204);
  assert.equal(mails,1);
  console.log("Personal feed, cron access, opt-in digest and duplicate prevention passed (mock).");
})();
