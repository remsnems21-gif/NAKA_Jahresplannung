const assert=require("node:assert/strict");
require("../calendar.js");
const C=globalThis.NakaCalendar;
const day="2028-02-29";
assert.equal(C.add(day,1),"2028-03-01");
assert.deepEqual(["2028-02-28",day,"2028-03-07","2028-03-08",""].map(due=>C.urgency({due},day)),["late","soon","soon","future","none"]);
assert.equal(C.urgency({due:day,status:"done"},day),"done");
const data={activities:[{id:"abc",title:"Ö".repeat(90)+";\nEND:VEVENT",report:"Vertraulich",start:day,end:"2028-03-01"}],
management:{agms:[],meetings:["2026-03-29","2026-10-25"].map(date=>({id:date,title:"Sitzung",date,time:"19:30",tasks:[],notes:"Vertraulich"}))}};
const calendar=C.ics(C.events(data));
assert(!calendar.includes("Vertraulich"));
assert(calendar.includes("DTEND;VALUE=DATE:20280302"));
assert(calendar.includes("DTSTART:20260329T173000Z"));
assert(calendar.includes("DTSTART:20261025T183000Z"));
assert.equal(calendar.match(/^END:VEVENT/gm).length,3);
assert(calendar.split("\r\n").every(line=>Buffer.byteLength(line)<=75));
console.log("Calendar dates, escaping, privacy, UTF-8 folding and Swiss time passed");
