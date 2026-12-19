"use strict";
const assert = require("node:assert/strict");
global.window = global;
require("../journal.js");
require("../hv.js");
const J = window.NAKA_JOURNAL;
const HV = window.NAKA_HV;
const entry = (id,sessionType,date,more={}) => ({
  id,sessionType,date,title:id,present:[],agenda:[],tasks:[],workStatus:"planned",...more
});
const earlier = entry("earlier","board","2029-12-30",{time:"15:00",final:"Eingefroren",
  tasks:[{id:"carry",title:"Rückfrage",changedOn:"2030-01-04",status:"done",notes:"Rückmeldung erhalten"}]});
const board = entry("next","board","2030-01-15",{time:"19:00"});
const later = entry("later","board","2030-02-15");
const working = entry("working","working","2030-01-05",{workStatus:"done",present:["Anna · Leitung"],
  agenda:[{state:"open",title:"Weitere Geschäfte"},{state:"done",title:"Fazit",result:"Genehmigt"}],
  tasks:[{id:"child",title:"Anfrage",status:"planned",due:"2030-03-03",changedOn:"2030-01-06"}]});
const direct = entry("direct","task","2030-01-15",{due:"2030-03-02",owner:"Test",report:"Angebot einholen"});
const state = {meetings:[
  board,working,direct,earlier,later,entry("undated","board",""),
  entry("old","office","2029-11-04"),entry("retro","office","2029-11-04",{changedOn:"2030-01-03"}),
  entry("after","exchange","2029-12-30",{time:"16:00"}),
  entry("before","exchange","2029-12-30",{time:"13:00"}),
  entry("night","exchange","2030-01-15",{time:"20:00"}),
  entry("during","activity","2030-01-11",{notes:"Intern"})
],agms:[{date:"2030-04-02",id:"hv",title:"HV",tasks:[
  {id:"letter",title:"Einladung",status:"planned",changedOn:"2030-01-14",notes:"Intern"},
  {id:"script",title:"Regiebuch",phase:"during",changedOn:"2030-01-12"}]}]};
const annual = [
  {id:"new",category:"Allgemein",title:"Ferien",start:"2030-04-01",end:"2030-04-03",changedOn:"2030-01-12",status:"planned"},
  {id:"done",category:"Allgemein",title:"Ausflug",start:"2030-01-05",end:"2030-01-11",report:"Durchgeführt",status:"done"},
  {id:"future",category:"Allgemein",title:"Später",start:"2030-01-16",end:"2030-01-17",status:"planned"}
];
const recap = J.collect(state,annual,board);
assert.deepEqual(recap.keys,new Set(["entry:after","entry:working","entry:retro","entry:direct","entry:during",
  "task:child","task:carry","task:letter","plan:new","plan:done"]));
assert.equal(recap.previous.id,earlier.id);
assert.equal(recap.rows[0].day,earlier.date);
assert.equal(J.destination(state,direct).id,board.id);
assert.equal(HV.tasks(state,annual).filter(({t}) => t.id === "direct").length,1);
assert.equal(HV.calendar(state).find(a => a.source.m.id === "direct").start,direct.due);
assert.match(recap.text,/Genehmigt/);
assert.match(recap.text,/Rückmeldung erhalten/);
assert.doesNotMatch(recap.text,/Weitere Geschäfte|Intern|Regiebuch/);
assert.equal(J.collect(state,annual,earlier).text,"");
assert.deepEqual(J.collect(state,annual,later).keys,new Set(["entry:night","plan:future"]));
const text = J.combine("Einleitung\n\nTraktanden\nEigener Entwurf",recap);
assert.ok(text.indexOf("Rückblick") < text.indexOf("Traktanden"));
assert.equal(text.split("Angebot einholen").length,2);
assert.ok(text.endsWith("Eigener Entwurf"));

// Inserting an earlier board changes the assignment without editing the entry.
const extra = entry("extra","board","2030-01-10");
state.meetings.push(extra);
assert.equal(J.destination(state,working).id,extra.id);
assert.ok(!J.collect(state,annual,board).keys.has("task:child"));
assert.ok(J.collect(state,annual,extra).keys.has("task:child"));

// Same-day correction to a source after the minutes were closed.
const now = J.today();
const closed = entry("closed","board",now,{final:"Original",time:"16:00"});
const following = entry("following","board",HV.due(now,"week"));
const oldState = {agms:[],meetings:[closed,following,entry("note","office",now,{report:"Ursprünglich",changedOn:now})]};
const newState = JSON.parse(JSON.stringify(oldState));
assert.equal(J.collect(oldState,[],following).rows.length,0);
newState.meetings[2].report = "Ergänzung";
J.stamp(oldState,newState,[],[]);
assert.equal(closed.final,"Original");
assert.equal(J.destination(newState,newState.meetings[2]).id,following.id);
assert.match(J.collect(newState,[],following).text,/Ergänzung/);
assert.equal(J.collect(newState,[],closed).text,"");
console.log("Journal periods, assignment, corrections, legacy entries and export passed.");
