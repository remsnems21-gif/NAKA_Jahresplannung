"use strict";

window.createWorkflow = function ({api, responsibility, el, button, heading, displayDate: date, selected, editMeeting,
  editTask, editResolution, updateMeeting, commit, openEditor, refresh, taskTable, TASK_STATUS}) {
  const J = window.NAKA_JOURNAL;
  let category = "";
  const HV = window.NAKA_HV;
  const $ = id => document.getElementById(id);
  const today = window.NakaCalendar.today;
  const byDate = (a,b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.time || "").localeCompare(b.time || "");
  const meetings = () => [...api.get().meetings].sort(byDate);
  const current = () => meetings().find(m => m.id === selected.meetings);
  const typeOf = m => m.sessionType || "board";
  const sameType = (a,b) => typeOf(a) === typeOf(b);
  function caption(m) {
    const type = J.types[typeOf(m)];
    return m.title.toLowerCase().includes(type.toLowerCase()) ? m.title : type + " · " + m.title;
  }
  function attendance(m) {
    const present = [...(m.present || []),m.participants].filter(Boolean);
    const scribes = (m.scribes || []).map(person => person.split(" · ")[0]);
    return "Anwesend: " + (present.join(", ") || "Noch offen") + "\nProtokoll: " + (scribes.join(", ") || "Noch offen");
  }
  const next = (type) => meetings().find(m => (!type || typeOf(m) === type) && !m.final && (!m.date || m.date >= today()));
  const save = patch => updateMeeting("meetings", {...current(), ...patch});
  const go = key => document.querySelector('[data-section="' + key + '"]').click();
  const actions = (...children) => {
    const div = el("div","flow-actions");
    div.append(...children);
    return div;
  };
  const card = (parent,title,style="") => {
    const box = el("article","flow-card " + style);
    if (title) box.append(el("h2","",title));
    parent.append(box);
    return box;
  };
  const primary = (label,fn) => button(label,fn,"button primary");
  const link = (label,fn) => button(label,fn,"flow-link");
  const choice = (label,options,value,change) => {
    const selector = el("select","flow-choice");
    selector.setAttribute("aria-label",label);
    for (const [key,title] of options) selector.add(new Option(title,key));
    selector.value = value;
    selector.onchange = () => change(selector.value);
    return selector;
  };
  const row = (box,...parts) => {
    const line = el("div","flow-row");
    for (const part of parts) {
      if (part !== "") line.append(typeof part === "string" ? el("span","",part) : part);
    }
    box.append(line);
  };
  const owner = name => el("span",name ? "" : "attention",name || "Zuständigkeit offen");
  const dates = a => date(a.start) + (a.end !== a.start ? " – " + date(a.end) : "") + (a.provisional ? " · vorläufig" : "");
  const activities = () => [...api.activities()].sort((a,b) => a.start.localeCompare(b.start));
  const upcoming = (start,days,withCalendar=false) => {
    const end = new Date(Date.parse(start) + days * 86400000).toISOString().slice(0,10);
    const items = withCalendar ? [...activities(),...HV.calendar(api.get())] : activities();
    return items.filter(a => a.status !== "done" && a.end >= start && a.start <= end)
      .sort((a,b) => a.start.localeCompare(b.start));
  };
  const allTasks = () => HV.tasks(api.get(),api.activities());
  const relevantTasks = m => allTasks().filter(entry => entry.kind !== "meetings" || !entry.m.date ||
    !m.date || J.sequence(entry.m) <= J.sequence(m));
  const late = t => t.status !== "done" && t.due && t.due < today();
  let mode = "prepare", index = 0, days = 60, taskFilter = "open", view = matchMedia("(max-width:760px)").matches ? "list" : "year";
  let taskScope = "", taskQuery = "";
  let month = new Date().getMonth()+1, hideDone = false;

  const C=window.NakaCalendar, cloud=window.NAKA_CLOUD;
  let profile={owner:"",mail:false}, mine=false;
  const personal=({t})=>!mine || (!!profile.owner && t.owner===profile.owner);
  const labels={late:"! Überfällig",soon:"◷ In 7 Tagen fällig",future:"→ Später",none:"– Ohne Frist",done:"✓ Erledigt"};
  function badge(t){
    const state=C.urgency(t), delta=t.due && (Date.parse(t.due)-Date.parse(today()))/86400000;
    return el("span","deadline "+state,state==="soon" ? (delta===0?"◷ Heute":delta===1?"◷ Morgen":"◷ In "+delta+" Tagen") : labels[state]);
  }
  function scopePicker(){
    return choice("Aufgaben anzeigen",[["all","Alle Aufgaben"],["mine","Meine Aufgaben"]],mine?"mine":"all",v=>{
      if(v==="mine"&&!profile.owner) return settings(true);
      mine=v==="mine"; refresh();
    });
  }
  if(cloud.enabled) cloud.preference("get").then(p=>{profile=p;refresh();}).catch(()=>{});
  function modal(title){
    const box=el("dialog","naka-modal");
    box.append(actions(el("h2","",title),button("Schliessen",()=>box.close(),"button secondary",false)));
    document.body.append(box);
    box.onclose=()=>{box.remove();refresh();};
    box.showModal();
    return box;
  }
  function settings(selectMine=false){
    const box=modal("Mein Profil & Kalender");
    const data={activities:api.activities(),management:api.get()};
    const events=C.events(data);
    const people=new Set([profile.owner,...(data.management.roster||[]).map(s=>s.split(" · ")[0].trim()),...events.map(e=>e.owner),...allTasks().map(e=>e.t.owner)]);
    const person=choice("Mein Name",[["","Name auswählen"],...[...people].filter(Boolean).sort().map(n=>[n,n])],profile.owner,()=>{});
    const status=el("p"); status.setAttribute("role","status");
    const mail=el("input");mail.type="checkbox";mail.checked=profile.mail;
    const label=el("label");label.append(mail," E-Mail bei offenen Fristen (7 und 1 Tag vorher sowie am ersten Tag danach)");
    function run(name,fn){
      const b=button(name,async()=>{
        b.disabled=true;
        try{await fn();}catch{status.textContent="Aktion fehlgeschlagen. Verbindung und Servereinrichtung prüfen.";}
        finally{b.disabled=false;}
      },"button secondary",false);
      return b;
    }
    box.append(el("h3","","Meine Zuständigkeit"),person);
    if(cloud.enabled) {
      box.append(label);
      if(!profile.ready) box.append(el("small","","E-Mail-Versand noch nicht eingerichtet. Die Auswahl wird vorgemerkt."));
    }
    box.append(run("Profil speichern",async()=>{
      const p={owner:person.value,mail:mail.checked};
      if(!p.owner && (p.mail||selectMine)){status.textContent="Bitte einen Namen wählen.";return;}
      profile=cloud.enabled?await cloud.preference("save",p):p;
      mine=!!profile.owner && (mine||selectMine);
      box.close();
    }),status,el("h3","","Kalender verbinden"),el("p","","Outlook · Google Kalender · Apple Kalender"));
    const filters=actions(), picks=[];
    for(const [key,text] of Object.entries({plan:"Jahresplanung",meetings:"Sitzungen",agms:"HV",tasks:"Pendenzen"})){
      const l=el("label"), c=el("input");c.type="checkbox";c.value=key;c.checked=true;
      l.append(c," "+text);filters.append(l);picks.push(c);
    }
    const audience=choice("Termine",[["all","Alle Termine"],["mine","Nur meine Termine"]],mine?"mine":"all",update);
    const years=[...new Set([today().slice(0,4),...events.flatMap(e=>[e.start.slice(0,4),e.end.slice(0,4)])])].sort();
    const year=choice("Exportjahr",years.map(n=>[n,n]),years.includes($("year").value)?$("year").value:today().slice(0,4),update);
    const single=choice("Einzeltermin",[],"",()=>{});
    const kinds=()=>picks.filter(c=>c.checked).map(c=>c.value);
    const rows=()=>events.filter(e=>kinds().includes(e.kind) && (audience.value==="all"||profile.owner && e.owner===profile.owner)
      && e.start.slice(0,4)<=year.value && e.end.slice(0,4)>=year.value);
    const exportFile=list=>{if(list.length)download("NAKA-"+year.value+".ics","text/calendar;charset=utf-8",C.ics(list));};
    const annual=button("Jahr als ICS",()=>exportFile(rows()),"button secondary",false);
    const one=button("Termin als ICS",()=>exportFile(rows().filter(e=>e.id===single.value)),"button secondary",false);
    function update(){
      single.replaceChildren(...rows().map(e=>new Option(date(e.start)+" · "+e.title,e.id)));
      annual.disabled=one.disabled=!single.length;
      if(!single.length)single.add(new Option("Keine passenden Termine",""));
    }
    filters.onchange=update;update();
    box.append(audience,filters,actions(year,annual),single,one);
    if(!cloud.enabled){box.append(el("p","","Abos und E-Mails sind im Teambetrieb verfügbar."));return;}
    const url=el("input");url.setAttribute("aria-label","Persönlicher Kalenderlink");url.readOnly=true;url.hidden=true;url.onclick=()=>url.select();
    box.append(el("p","","Abo für alle Jahre. Neuer Link ersetzt das bisherige Abo. Wer den Link kennt, sieht die gewählten Titel und Termine. Link privat halten und im Kalender als Internetkalender abonnieren."),actions(
      run("Abo-Link erstellen",async()=>{
        if(!kinds().length || (audience.value==="mine"&&!profile.owner)){status.textContent="Bereiche wählen und für persönliche Termine das Profil speichern.";return;}
        if(!confirm("Bisherigen Link ersetzen?")) return;
        const token=await cloud.preference("issue",{kinds:kinds(),mine:audience.value==="mine"});
        url.value=cloud.url+"/functions/v1/naka-calendar?key="+token;
        url.hidden=false;url.select();
      }),run("Abo widerrufen",async()=>{await cloud.preference("revoke");url.hidden=true;url.value="";status.textContent="Abo widerrufen.";})),url);
  }
  function prepare(id,stage="prepare") {
    selected.meetings = id;
    mode = stage;
    index = 0;
    go("board");
  }

  function editEntry({kind,m,t,a}) {
    if (a) api.editActivity(a);
    else editTask(kind,m,t);
  }
  function openSource({source:{kind,m,t}}) {
    if (t) return editTask(kind,m,t);
    if (kind === "agms") planner.select(m.id);
    else prepare(m.id);
  }
  function showYear(year) {
    view = "list";
    hideDone = false;
    api.showYear(year);
    go("yearplan");
  }
  function showTask(box,entry) {
    const {m,t} = entry;
    const title = el("div");
    title.append(link(t.title,() => editEntry(entry)),el("small","",(m.sessionType === "task" ? "Aufgabe" : m.title)+" · "+date(m.date)+(entry.a ? " · Jahresplan" : "")));
    row(box,title,responsibility(entry),el("span",late(t) ? "attention" : "",date(t.due)),
      actions(badge(t),TASK_STATUS[t.status]));
  }

  function download(name,type,content) {
    const a = el("a");
    a.href = URL.createObjectURL(new Blob([content],{type}));
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href),30000);
  }

  function exportMinutes(m,content) {
    // A signed UTF-16 code unit per RTF escape also preserves surrogate pairs.
    const escape = line => line.replace(/[{}\\]|[^ -~]/g,c => {
      if ("{}\\".includes(c)) return "\\" + c;
      if (c === "\t") return "\\tab ";
      return "\\u" + (c.charCodeAt(0) << 16 >> 16) + "?";
    });
    const state = m.final ? "Protokoll" : "Entwurf";
    const paragraphs = content.split(/\r?\n/).map((line,i) => {
      const section = /^(Rückblick.*|Traktanden|Pendenzen|Beschlüsse|Nächste Sitzung:.*)$/.test(line);
      const style = i === 0 ? "\\b\\fs36" : section ? "\\sb280\\b\\fs28" :
        /^\d+\. /.test(line) ? "\\sb160\\b\\fs23" : "\\fs22";
      return "{\\pard\\sa90" + style + " " + escape(line) + "\\par}";
    });
    download((m.date || "ohne-Datum")+"-NAKA-"+state+".rtf","application/rtf",
      "{\\rtf1\\ansi\\uc1\\deff0{\\fonttbl{\\f0 Arial;}}\\paperw11906\\paperh16838\\f0 " +
      "{\\b NAKA | " + state + "\\par}" + paragraphs.join("\n") + "}");
  }

  function exportTasks(entries) {
    const rows = [["Aufgabe","Verantwortlich","Frist","Status","Überfällig","Bereich","Quelle","Datum","Notizen"]];
    for (const {m,t} of entries)
      rows.push([t.title,t.owner,t.due,TASK_STATUS[t.status],late(t) ? "Ja" : "Nein",t.group,m.title,m.date,t.notes]);
    const cell = value => {
      const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value;
      return '"' + safe.replaceAll('"','""') + '"';
    };
    download(today()+"-NAKA-Pendenzen.csv","text/csv;charset=utf-8",
      "\ufeff"+rows.map(row => row.map(cell).join(";")).join("\r\n"));
  }

  const nextAgm = start => HV.next(api.get(),start);
  const planner = window.createHvPlanner({api,el,button,heading,actions,primary,card,choice,link,row,responsibility,selected,date,
    today,late,byDate,attendance,editTask,editMeeting,editResolution,openEditor,commit,updateMeeting,
    exportMinutes,exportTasks,print,refresh,go,showYear,prepare,editEntry,TASK_STATUS});
  const agmFor = p => p.agmId && api.get().agms.find(h => h.id === p.agmId);
  function agmOverview(box,h,point=null) {
    if (!h) {
      box.append(button("Hauptversammlung planen",() => editMeeting("agms")));
      return;
    }
    const open = planner.rowsFor(h).filter(e => e.t.status !== "done");
    box.append(el("p","",[h.title,date(h.date),h.time,h.location].filter(Boolean).join(" · ")),
      el("p","",open.length+" offen · "+open.filter(e => late(e.t)).length+" überfällig · "+
        open.filter(e => !e.t.owner).length+" ohne Zuständigkeit"),
      actions(guarded("HV-Planung öffnen",() => planner.select(h.id)),
        guarded("+ HV-Aufgabe",m => editTask("agms",api.get().agms.find(x => x.id === h.id),null,point,
          point ? {meetingId:m.id} : {}))));
    for (const entry of open.slice(0,5)) row(box,
      guarded(entry.t.title,() => editEntry(entry),"flow-link"),owner(entry.t.owner),
      el("span",late(entry.t) ? "attention" : "",date(entry.t.due)));
  }

  function tasks(panel) {
    panel.replaceChildren();
    heading(panel,"Pendenzen","Aufgaben aus Sitzungen, Aktivitäten und HV, nach Frist sortiert.",[
      scopePicker(),primary("+ Aufgabe",() => editMeeting("meetings",null,null,"task")),
      choice("Status",Object.entries({open:"Alle offenen",late:"Überfällig",soon:"Heute bis in 7 Tagen",none:"Ohne Frist",...TASK_STATUS,all:"Alle Aufgaben"}),taskFilter,
        v => { taskFilter = v; refresh(); })]);
    const box = card(panel);
    const query = el("input","flow-choice");
    query.placeholder = "Aufgabe oder Person suchen";
    query.type = "search";
    query.setAttribute("aria-label",query.placeholder);
    query.value = taskQuery;
    const scope = choice("Herkunft",[["","Alle Bereiche"],["agms","Hauptversammlung"],...Object.entries(J.types)],taskScope,v => {taskScope=v; refresh();});
    const visible = () => rows.filter((_,i) => !lines[i].hidden);
    box.append(actions(scope,query,button("Filter löschen",()=>{
      taskQuery=taskScope="";mine=false;taskFilter="open";refresh();
    },"text-button",false),button("Auswahl als CSV",() => exportTasks(visible()))));
    const rows = allTasks().filter(personal).filter(({kind,m}) => !taskScope || (kind === "meetings" ? typeOf(m) : "agms") === taskScope)
      .filter(({t}) => taskFilter === "all" || (taskFilter === "open" ? t.status !== "done" :
      C.urgency(t) === taskFilter || t.status === taskFilter));
    if (!rows.length) box.append("Keine passenden Aufgaben.");
    rows.forEach(entry => showTask(box,entry));
    const lines = box.querySelectorAll(".flow-row");
    query.oninput = () => {
      taskQuery = query.value;
      const term = query.value.trim().toLowerCase();
      rows.forEach(({t,m},i) => {
        lines[i].hidden = ![t.title,t.owner,t.group,m.title].join(" ").toLowerCase().includes(term);
      });
    };
    query.oninput();
  }

  function home(panel) {
    panel.replaceChildren();
    heading(panel,"Mein Vorstand",new Date().toLocaleDateString("de-CH",{dateStyle:"full"}),[
      scopePicker(),button("Kalender verbinden",()=>settings(),"button secondary",false),button("+ Eintrag",() => editMeeting("meetings",null,null,"working")),
      button("+ Sitzung planen",() => editMeeting("meetings"))]);
    const m = next("board");
    const hero = card(panel,null,"flow-hero");
    hero.append(el("div","eyebrow","NÄCHSTE VORSTANDSSITZUNG"),el("h2","",m ? caption(m) : "Noch keine Sitzung geplant"));
    if (m) {
      hero.append(el("p","",[date(m.date),m.time,m.location,m.agenda.length+" Traktanden"].filter(Boolean).join("  ·  ")),
        actions(button("Sitzung vorbereiten",() => prepare(m.id)),primary("Sitzung starten",() => prepare(m.id,"live"))));
    } else hero.append(primary("Sitzung anlegen",() => editMeeting("meetings")));
    if (m) {
      const count = reportFor(m).rows.length;
      const label = count ? "Protokoll mit Rückblick · "+count+(count === 1 ? " Eintrag" : " Einträge") : "Protokoll mit Rückblick";
      hero.append(button(label,() => prepare(m.id,"review"),"text-button hero-report"));
    }
    const outstanding = meetings().filter(x => J.formal(x) && !x.final && x.date && x.date < today());
    if (outstanding.length) {
      const missing = card(panel,"Offene Vorstandsprotokolle");
      for (const x of outstanding) missing.append(link(date(x.date)+" · "+x.title+" →",() => prepare(x.id,"review")));
    }
    const work = meetings().filter(x => !J.formal(x));
    if (work.length) {
      const recent = card(panel,"Zwischen den Sitzungen");
      const upcoming = work.filter(x => x.date >= today() && x.workStatus !== "done").slice(0,3);
      const past = work.filter(x => !upcoming.includes(x) && (!x.date || x.date <= today())).reverse().slice(0,3);
      for (const entry of [...upcoming,...past]) row(recent,link(caption(entry),() => prepare(entry.id)),
        date(entry.date),entry.owner || "",J.statuses[entry.workStatus]);
      recent.append(link("Aktivität erfassen →",() => editMeeting("meetings",null,null,"activity")));
    }
    const pool=allTasks().filter(personal);
    const open = pool.filter(({t}) => t.status !== "done");
    const soon = upcoming(today(),60,true);
    const stats = el("div","flow-stats");
    for (const [count,label,filter] of [[open.filter(({t}) => late(t)).length,"Überfällig","late"],
      [pool.filter(({t})=>C.urgency(t)==="soon").length,"Heute bis in 7 Tagen","soon"],[pool.length-open.length,"Erledigt","done"],[open.length,"Offene Pendenzen","open"],[soon.length,"Termine in 60 Tagen",""]]) {
      const b = button("",() => {
        if (filter) { taskScope=taskQuery=""; taskFilter = filter; go("tasks"); }
        else {view = "meeting"; days = 60; api.renderPlan(); go("yearplan");}
      },"flow-metric " + filter,false);
      b.append(el("strong","",count),el("span","",label));
      stats.append(b);
    }
    hero.before(stats);
    const y=today().slice(0,4);
    const annual=api.activities().filter(a=>a.start.slice(0,4)<=y && a.end.slice(0,4)>=y);
    const complete=annual.filter(a=>a.status==="done").length;
    const progress=button("Jahresplanung "+y+" · "+complete+" von "+annual.length+" Aktivitäten erledigt",()=>showYear(y),"year-progress",false);
    const meter=el("progress");meter.max=annual.length||1;meter.value=complete;
    progress.append(meter);stats.after(progress);
    const upcomingHv = nextAgm(today());
    const lastHv = HV.real(api.get()).filter(h => h.date && h.date < today()).at(-1);
    agmOverview(card(panel,"Nächste Hauptversammlung"),upcomingHv);
    if (lastHv) {
      const openAfter = planner.rowsFor(lastHv).filter(({t}) => t.status !== "done" && HV.phase(t) === "after");
      if (openAfter.length) panel.append(link("HV vom "+date(lastHv.date)+" · "+openAfter.length+" Aufgaben zur Nachbereitung →",
        () => planner.select(lastHv.id,"after")));
    }
    const schedule = card(panel,"Demnächst");
    if (!soon.length) schedule.append("Keine offenen Termine in den nächsten 60 Tagen.");
    soon.slice(0,5).forEach(a => row(schedule,link(a.title,() => api.editActivity(a)),a.source && !a.source.t ? a.category : owner(a.owner),dates(a)));
    schedule.append(link("Zur Jahresplanung →",() => go("yearplan")));
    const pending = card(panel,mine?"Meine offenen Pendenzen":"Offene Pendenzen");
    const reminders=api.activities().filter(a=>a.status!=="done" && (!mine||a.owner===profile.owner) &&
      a.end<=C.add(today(),7) && !pool.some(e=>e.a?.id===a.id)).sort((a,b)=>a.end.localeCompare(b.end));
    if(reminders.length){
      const alerts=card(panel,"Fristen aus der Jahresplanung");
      for(const a of reminders.slice(0,5)) row(alerts,link(a.title,()=>api.editActivity(a)),owner(a.owner),date(a.end),badge({due:a.end}));
      alerts.append(link("Alle Aktivitäten →",()=>go("yearplan")));
      progress.after(alerts);
    }
    progress.after(pending);
    if (!open.length) pending.append("Alles erledigt.");
    open.slice(0,5).forEach(entry => showTask(pending,entry));
    pending.append(link("Alle Pendenzen →",() => {taskScope=taskQuery=""; taskFilter = "open"; go("tasks");}));
  }

  const point = (title,refs={}) => ({id:crypto.randomUUID(),title,state:"open",result:"",...refs});
  const forActivity = a => point(a.title,{activityId:a.id});
  const forTask = t => point(t.title,{taskId:t.id});
  const suggestions = m => {
    const previous = meetings().filter(old => sameType(old,m) && old.id !== m.id && old.final && (!m.date || old.date <= m.date));
    const carried = previous.flatMap(old => old.agenda.filter(p => p.state === "later" &&
      !meetings().some(other => other.agenda.some(q => q.originId === p.id)))
      .map(p => point(p.title,{originId:p.id,agmId:p.agmId,activityId:p.activityId,taskId:p.taskId})));
    const hv = nextAgm(m.date || today());
    if (hv && ![...m.agenda,...carried].some(p => p.agmId === hv.id))
      carried.push(point("Hauptversammlung vorbereiten",{agmId:hv.id,autoHv:typeOf(m)==="board"}));
    const hvActivities = new Set(hv ? HV.activities(api.get(),api.activities(),hv).map(a => a.id) : []);
    const candidates = [...carried,...allTasks().filter(({t,a,m:source}) => !a && t.status !== "done" && source.id !== m.id)
      .map(({t}) => forTask(t)),...upcoming(m.date || today(),days).filter(a => !hvActivities.has(a.id)).map(forActivity)];
    const result = [];
    const activityIds = new Set(m.agenda.map(p => p.activityId));
    const taskIds = new Set(m.agenda.map(p => p.taskId));
    for (const p of candidates) {
      if ((p.activityId && activityIds.has(p.activityId)) || (p.taskId && taskIds.has(p.taskId))) continue;
      activityIds.add(p.activityId);
      taskIds.add(p.taskId);
      result.push(p);
    }
    return result;
  };
  function defaults(m) {
    if (typeOf(m) !== "board") return [];
    return [point("Begrüssung und Anwesenheit"),point("Letztes Protokoll genehmigen"),point("Offene Pendenzen"),
      ...suggestions({...m,agenda:[]}).filter(p => p.originId || p.agmId),point("Anstehende Entscheide"),point("Weitere Geschäfte"),point("Nächste Sitzung")];
  }

  async function mark(a) {
    const m = next("board");
    if (!m) {
      if (confirm("Noch keine Vorstandssitzung geplant. Eine Vorstandssitzung ohne Datum mit diesem Traktandum anlegen?")) {
        const draft = {id:crypto.randomUUID(),title:"Vorstandssitzung",date:"",location:"",participants:"",minutes:"",notes:"",tasks:[]};
        draft.agenda = defaults(draft);
        if (!draft.agenda.some(p => p.activityId === a.id)) draft.agenda.splice(3,0,forActivity(a));
        if (await updateMeeting("meetings",draft)) prepare(draft.id);
      }
      return;
    }
    const linked = m.agenda.find(p => p.agmId && agmFor(p) && HV.activities(api.get(),api.activities(),agmFor(p)).some(x => x.id === a.id));
    if (linked) return api.notify("Bereits unter «"+linked.title+"» enthalten.");
    if (m.agenda.some(p => p.activityId === a.id)) return api.notify("Bereits auf der Traktandenliste.");
    if (await updateMeeting("meetings",{...m,agenda:[...m.agenda,forActivity(a)]})) api.notify("Vorgemerkt für " + m.title + " · " + date(m.date));
  }

  function activityOwner(a) {
    if (!a.source) return responsibility({a});
    const {kind,m,t} = a.source;
    if (t || (kind === "meetings" && !J.formal(m))) return responsibility(a.source);
    return null;
  }
  function planOwner(a) {
    return view === "year" ? activityOwner(a) : null;
  }

  $("reset-filters").addEventListener("click",()=>{
    if(hideDone){ hideDone=false; api.renderPlan(); }
  });
  function plan(filtered,year) {
    const bar = $("plan-modes"), list = $("plan-list");
    bar.replaceChildren();
    for (const [key,label] of Object.entries({year:"Jahresübersicht",month:"Monat",list:"Terminliste",meeting:"Sitzungsansicht"}))
      bar.append(button(label,() => {view=key; api.renderPlan();},view === key ? "button primary" : "button secondary",false));
    bar.append(button("Kalender verbinden",()=>settings(),"button secondary",false),
      button("Jahr übernehmen",()=>{
        const {copies,skipped,save}=api.previewYear(year);
        const dialog=modal("Übernahme nach "+(+year+1));
        dialog.append(el("p","",copies.length+" neue Aktivitäten · "+skipped+" übersprungen (Duplikate oder ausserhalb des Zeitraums). Termine anschliessend prüfen."));
        for(const a of copies) dialog.append(el("p","",dates(a)+" · "+a.title));
        if(copies.length)dialog.append(primary("Übernahme bestätigen",async()=>{if(await save())dialog.close();}));
      }));
    if (view === "month") bar.append(choice("Monat",Array.from({length:12},(_,i) => [i+1,
      new Date(year,i,1).toLocaleString("de-CH",{month:"long"})]),month,v => {month=Number(v); api.renderPlan();}));
    if (view !== "meeting") bar.append(button(hideDone ? "Erledigte anzeigen" : "Erledigte ausblenden",() => {
      hideDone = !hideDone; api.renderPlan();
    },"text-button",false));
    document.querySelector(".timeline-scroll").hidden = view !== "year";
    document.querySelector(".planner-actions").hidden = view !== "year";
    for (const key of [".filters",".year-control",".planner-footer"]) document.querySelector(key).hidden = view === "meeting";
    list.hidden = view === "year";
    list.replaceChildren();
    let rows = filtered.filter(a => !hideDone || a.status !== "done");
    if (view === "year") {
      [...$("activity-rows").children].forEach((node,i) => node.hidden = hideDone && filtered[i].status === "done");
      return rows.length;
    }
    if (view === "month") {
      const prefix = year+"-"+String(month).padStart(2,"0");
      rows = rows.filter(a => a.start.slice(0,7) <= prefix && a.end.slice(0,7) >= prefix);
    }
    if (view === "meeting") {
      rows = upcoming(today(),days,true);
      list.append(el("p","","Offene Termine ab heute · auch über den Jahreswechsel"),rangePicker(api.renderPlan));
    }
    if (!rows.length && view === "meeting") list.append(el("p","","Keine anstehenden Termine."));
    for (const a of rows) {
      const title = el("div");
      title.append(link(a.title,() => api.editActivity(a)),el("small","",dates(a) + (a.status === "done" ? " · erledigt" : "")));
      if (a.source) {
        row(list,title,activityOwner(a) || a.category,button("Quelle öffnen",() => openSource(a)));
        continue;
      }
      row(list,title,responsibility({a}),actions(button("Für nächste Vorstandssitzung vormerken",() => mark(a)),
        button("Ins Folgejahr kopieren",() => api.copyActivity(a))));
    }
    return rows.length;
  }

  function rangePicker(change) {
    return choice("Zeitraum",[14,30,60,90,180,365].map(n => [n,n+" Tage"]),days,v => {days=Number(v); change();});
  }

  // Keep the textarea mounted during saves, including a second edit while a request is in flight.
  let pending, writing, timer;
  const dirty = () => Boolean(pending || writing);
  async function flush() {
    clearTimeout(timer);
    if (writing && !await writing) return false;
    while (pending) {
      const job = pending;
      job.status.textContent = "Speichert …";
      writing = save(job.patch());
      const ok = await writing;
      writing = null;
      if (!ok) {
        job.status.textContent = "Nicht gespeichert. Text vor dem Neuladen kopieren.";
        return false;
      }
      if (pending === job) pending = null;
      job.status.textContent = pending ? "Änderung ausstehend" : "Gespeichert";
    }
    return true;
  }
  window.addEventListener("beforeunload",e => {
    if (dirty()) {e.preventDefault(); e.returnValue = true;}
  });
  $("cloud-reload").addEventListener("click",() => {
    if (!writing && pending && confirm("Ungespeicherten Text verwerfen und Teamdaten neu laden? Vorher den Text kopieren.")) {
      clearTimeout(timer);
      pending = null;
      refresh();
    }
  });
  function editor(box,label,value,patch,max) {
    const input = el("textarea","flow-editor");
    input.value = value;
    input.maxLength = max;
    input.setAttribute("aria-label",label);
    input.rows = max > 20000 ? 18 : 6;
    const status = el("span","flow-status","Automatische Speicherung");
    status.role = "status";
    input.oninput = () => {
      const value = input.value;
      pending = {patch:() => patch(value),status};
      status.textContent = "Änderung ausstehend";
      clearTimeout(timer);
      timer = setTimeout(flush,600);
    };
    box.append(el("h3","",label),input,actions(status,button("Speichern",flush,"text-button",false)));
    return input;
  }
  const guarded = (label,action,style="button secondary") => button(label,async () => {
    if (await flush()) action(current());
  },style,false);

  function editPoint(m,p) {
    openEditor(p ? "Traktandum bearbeiten" : "Traktandum hinzufügen",[["title","Traktandum","text",160,true]],p || {},
      data => save({agenda:p ? m.agenda.map(q => q.id === p.id ? {...q,...data,autoPlan:false,autoHv:false} : q) : [...m.agenda,point(data.title)]}));
  }
  function move(m,i,offset) {
    const agenda = m.agenda.slice();
    agenda.splice(i+offset,0,...agenda.splice(i,1));
    save({agenda});
  }
  function remove(m,p) {
    if (confirm("Traktandum samt Ergebnis entfernen? Aufgaben und Beschlüsse bleiben erhalten."))
      save({skipHv:m.skipHv || Boolean(p.agmId),excluded:p.activityId ? [...new Set([...m.excluded,p.activityId])] : m.excluded,agenda:m.agenda.filter(q => q.id !== p.id)});
  }
  const stateLabel = {open:"Offen",later:"Vertagt",done:"Behandelt"};
  const sourceTask = p => p.taskId && allTasks().find(({t}) => t.id === p.taskId);
  const sourceActivity = p => p.activityId && api.activities().find(a => a.id === p.activityId);
  const resolutions = m => api.get().resolutions.filter(r => r.meetingId === m.id);
  function setup(panel,m) {
    const box = card(panel,"Traktanden");
    showReport(box,m);
    box.append(actions(primary("Sitzung starten",() => { mode="live"; index=Math.max(0,m.agenda.findIndex(p => p.state === "open")); refresh(); }),
      button("+ Traktandum",() => editPoint(m)),button("Sitzung bearbeiten",() => editMeeting("meetings",m)),
      button("Zum Protokoll",() => {mode="review"; refresh();})));
    box.append(el("p","preserve-lines",attendance(m)));
    if (typeOf(m)==="board" && m.planDays!=="0" && !m.minutes && m.agenda.every(p => p.state==="open" && !p.result))
      box.append(el("p","record-meta","Jahresplan · Offene Termine bis "+m.planDays+" Tage ab Sitzung werden automatisch ergänzt. Entfernte Punkte bleiben ausgeblendet."));
    if (m.minutes) box.append(el("p","","Ein Protokollentwurf ist vorhanden. Über «Zum Protokoll» öffnen."));
    if (m.notes) box.append(el("p","preserve-lines",m.notes));
    if (!m.agenda.length) box.append(button("Standardtraktanden einfügen",() => save({agenda:defaults(m)})));
    m.agenda.forEach((p,i) => {
      const controls = actions(button("Bearbeiten",() => editPoint(m,p),"text-button"));
      if (i) controls.append(button("↑ Hoch",() => move(m,i,-1),"text-button"));
      if (i+1 < m.agenda.length) controls.append(button("↓ Runter",() => move(m,i,1),"text-button"));
      controls.append(button("Entfernen",() => remove(m,p),"text-button"));
      const label = el("div");
      label.append(link((i+1)+". "+p.title,() => {mode="live"; index=i; refresh();}));
      const a = sourceActivity(p), h = agmFor(p), task = sourceTask(p);
      if (a) label.append(el("small","","Jahresplan · "+dates(a)));
      if (h) label.append(el("small","",date(h.date)+" · "+planner.rowsFor(h).filter(e => e.t.status !== "done").length+" offene Aufgaben"));
      if (task) label.append(el("small","",TASK_STATUS[task.t.status]+" · "+date(task.t.due)));
      row(box,label,stateLabel[p.state],controls);
    });
    const suggestionsBox = card(panel,"Vorschläge");
    suggestionsBox.append(actions("Offene Pendenzen, vertagte Themen und Termine ab Sitzungsdatum",rangePicker(refresh)));
    const items = suggestions(m);
    const taskSuggestions = el("details","user-guide");
    taskSuggestions.append(el("summary","",items.filter(p => p.taskId && !p.originId).length+" Pendenzen einzeln aufnehmen"));
    if (items.some(p => p.taskId && !p.originId)) suggestionsBox.append(taskSuggestions);
    if (!items.length) suggestionsBox.append(el("p","","Keine weiteren Vorschläge."));
    for (const p of items) {
      const a = sourceActivity(p), task = sourceTask(p);
      row(task && !p.originId ? taskSuggestions : suggestionsBox,p.title,p.originId ? "Vertagt" : a ? dates(a) : date(agmFor(p)?.date || task?.t.due),
        button("Aufnehmen",() => save({skipHv:p.agmId ? false : m.skipHv,agenda:[...m.agenda,p]})));
    }
    const jobs = card(panel,"Aufgaben dieser Sitzung");
    jobs.append(button("+ Aufgabe",() => editTask("meetings",m)));
    const table = el("div");
    jobs.append(table);
    taskTable("meetings",m,table);
    panel.append(button("Sitzung löschen",() => {
      if (confirm("Sitzung mit Traktanden, Aufgaben und Protokoll löschen? Beschlüsse bleiben erhalten."))
        api.save({...api.get(),meetings:meetings().filter(other => other.id !== m.id)});
    },"text-button"));
  }

  function live(panel,m) {
    index = Math.min(index,m.agenda.length-1);
    const p = m.agenda[index];
    const box = card(panel,null,"flow-live");
    box.append(actions(el("strong","","Traktandum "+(index+1)+" von "+m.agenda.length),
      guarded("Zur Vorbereitung",() => {mode="prepare"; refresh();}),
      guarded("Teilnehmende & Sitzung",meeting => editMeeting("meetings",meeting))));
    box.append(el("h2","",p.title));
    const a = sourceActivity(p), entry = sourceTask(p);
    if (a) box.append(actions(dates(a),owner(a.owner),guarded("Jahresplan bearbeiten",() => api.editActivity(a))));
    if (entry) box.append(actions(date(entry.t.due),owner(entry.t.owner),TASK_STATUS[entry.t.status],
      guarded("Pendenz bearbeiten",() => {
        const {kind,m,t} = sourceTask(p);
        editTask(kind,m,t);
      })));
    if ((p.taskId && !entry) || (p.activityId && !a)) box.append("Quelleneintrag nicht mehr vorhanden.");
    if (p.originId) {
      const old = meetings().flatMap(x => x.agenda).find(x => x.id === p.originId);
      if (old) box.append(el("p","preserve-lines","Vertagt · "+old.result));
    }
    if (p.agmId) {
      const hv = agmFor(p);
      if (hv) agmOverview(box,hv,p);
      else box.append("Diese Hauptversammlung wurde entfernt.");
    }
    if (index === 0) {
      box.append(el("p","preserve-lines",attendance(m)));
      showReport(box,m);
    }
    if (p.title === "Offene Pendenzen") {
      const entries = relevantTasks(m).filter(({t}) => t.status !== "done");
      const list = el("details","user-guide");
      list.append(el("summary","",entries.length+" offene Aufgaben anzeigen"));
      for (const entry of entries) {
        const {t} = entry;
        row(list,guarded(t.title,() => editEntry(entry),"flow-link"),
          responsibility(entry),date(t.due));
      }
      box.append(list);
    }
    if (p.title === "Letztes Protokoll genehmigen") {
      const last = meetings().filter(x => sameType(x,m) && x.final && (!m.date || x.date <= m.date)).at(-1);
      if (last) {
        const details = el("details","user-guide");
        details.append(el("summary","",last.title+" · "+date(last.date)),el("p","preserve-lines",last.final));
        box.append(details);
      }
    }
    editor(box,"Besprechung und Ergebnis",p.result,result => ({
      agenda:current().agenda.map(q => q.id === p.id ? {...q,result} : q)
    }),20000);
    box.append(actions(guarded(p.agmId ? "+ Vorstandsaufgabe" : "+ Aufgabe",meeting => editTask("meetings",meeting,null,p)),
      guarded("+ Beschluss",meeting => editResolution(null,meeting,p)),guarded("Nächsten Termin festlegen",setNext)));
    for (const t of m.tasks.filter(t => t.pointId === p.id))
      box.append(guarded("Aufgabe · "+t.title+" · "+date(t.due),meeting => editTask("meetings",meeting,t),"flow-link"));
    for (const r of resolutions(m).filter(r => r.pointId === p.id))
      box.append(guarded("Beschluss · "+r.title,() => editResolution(r),"flow-link"));
    async function advance(state) {
      if (!await flush()) return;
      const agenda = current().agenda.map(q => q.id === p.id ? {...q,state} : q);
      if (!await save({agenda})) return;
      if (index+1 === agenda.length) mode="review";
      else index++;
      refresh();
    }
    const nav = actions(guarded("Zurück",() => { if (index) index--; else mode="prepare"; refresh(); }),
      guarded("Vertagen",() => advance("later")),guarded(index+1 === m.agenda.length ? "Weiter zum Protokoll" : "Weiter ✓",
        () => advance("done"),"button primary"));
    nav.classList.add("flow-next");
    box.append(nav);
  }

  function setNext(m) {
    openEditor("Nächste Sitzung",[["nextDate","Datum","date"]],m,({nextDate}) => {
      if (nextDate && m.date && nextDate <= m.date) {
        $("management-form-error").textContent = "Bitte ein späteres Datum wählen.";
        return false;
      }
      return save({nextDate});
    });
  }
  function minutes(m) {
    const report = reportFor(m);
    const lines = [caption(m),"Datum: "+date(m.date)+(m.time ? " · "+m.time+" Uhr" : ""),
      "Ort / Durchführung: "+(m.location || "–"),attendance(m),"","Traktanden"];
    const tasks = new Map(m.tasks.map(t => [t.id,t]));
    for (const {t} of allTasks()) if (t.meetingId === m.id) tasks.set(t.id,t);
    if (m.agenda.some(p => p.title === "Offene Pendenzen")) {
      for (const {t} of relevantTasks(m)) if (t.status !== "done") tasks.set(t.id,t);
    }
    m.agenda.forEach((p,i) => {
      lines.push("",(i+1)+". "+p.title+" · "+stateLabel[p.state],p.result);
      const hv = agmFor(p);
      if (hv) {
        lines.push(hv.title+" · "+date(hv.date));
        for (const {t} of planner.rowsFor(hv)) if (t.status !== "done") tasks.set(t.id,t);
      }
      const a = sourceActivity(p);
      if (a) lines.push([a.title,dates(a),a.owner].filter(Boolean).join(" · "));
      const t = sourceTask(p)?.t;
      if (t) tasks.set(t.id,t);
    });
    lines.push("","Beschlüsse");
    for (const r of resolutions(m)) lines.push(r.title+" – "+r.text);
    lines.push("","Pendenzen");
    let inReport = 0;
    for (const t of tasks.values()) {
      if (report.keys.has("task:"+t.id) || report.keys.has("entry:"+t.id) || report.keys.has(t.id)) {
        if (t.status !== "done") inReport++;
        continue;
      }
      lines.push([t.title,t.owner || "Zuständigkeit offen",date(t.due),TASK_STATUS[t.status]].join(" · "));
    }
    if (inReport) lines.push("Weitere Angaben zu den Aufgaben stehen im Rückblick.");
    lines.push("","Nächste Sitzung: "+date(m.nextDate));
    return lines.join("\n");
  }
  function print(text) {
    const page = el("div","minutes-print",text);
    document.body.append(page);
    try {window.print();} finally {page.remove();}
  }
  function review(panel,m) {
    const box = card(panel,m.final ? "Abgeschlossenes Protokoll" : "Protokoll prüfen");
    if (m.final) {
      box.append(button("Word-Export (RTF)",() => exportMinutes(m,m.final)),button("Drucken / PDF",() => print(m.final)),el("p","preserve-lines",m.final));
      return;
    }
    showReport(box,m,true);
    const input = editor(box,"Protokollentwurf",m.minutes || minutes(m),minutes => ({minutes}),200000);
    box.append(el("p","","Der Rückblick aktualisiert sich separat. «Neu erstellen» ersetzt den bearbeiteten Text durch die aktuellen Sitzungsergebnisse."));
    box.append(actions(guarded("Zur Vorbereitung",() => {mode="prepare"; refresh();}),
      guarded("Neu erstellen",meeting => {
        if (confirm("Entwurf mit den aktuellen Sitzungsergebnissen ersetzen?")) save({minutes:minutes(meeting)});
      }),guarded("Word-Export (RTF)",meeting => exportMinutes(meeting,J.combine(input.value,reportFor(meeting)))),guarded("Drucken / PDF",meeting => print(J.combine(input.value,reportFor(meeting)))),
      guarded("Protokoll abschliessen",async meeting => {
        if (!meeting.date) return api.notify("Vor dem Abschluss bitte das Sitzungsdatum eintragen.");
        if (!input.value.trim()) return api.notify("Bitte Protokoll ausfüllen.");
        const open = meeting.agenda.filter(p => p.state === "open").length;
        if (!confirm((open ? open+" unbehandelte Traktanden. " : "")+"Protokoll dauerhaft abschliessen?")) return;
        const final = J.combine(input.value,reportFor(meeting));
        const state = api.get();
        const updated = state.meetings.map(x => x.id === meeting.id ? {...meeting,final,minutes:""} : x);
        if (meeting.nextDate && !updated.some(x => sameType(x,meeting) && x.date === meeting.nextDate)) {
          const draft = {id:crypto.randomUUID(),planDays:meeting.planDays,sessionType:typeOf(meeting),title:"Vorstandssitzung",date:meeting.nextDate,location:"",participants:"",notes:"",minutes:"",tasks:[]};
          draft.agenda = defaults(draft);
          updated.push(draft);
        }
        let follow = updated.filter(x => sameType(x,meeting) && !x.final && x.date && x.date > (meeting.date || today())).sort(byDate)[0];
        if (follow) for (const p of meeting.agenda.filter(p => p.state === "later")) {
          const carried = point(p.title,{originId:p.id,agmId:p.agmId,taskId:p.taskId,activityId:p.activityId});
          const match = follow.agenda.find(q => (p.agmId && p.agmId === q.agmId) || (p.taskId && p.taskId === q.taskId) || (p.activityId && p.activityId === q.activityId));
          const agenda = match ? follow.agenda.map(q => q === match ? {...q,originId:p.id} : q) : [...follow.agenda,carried];
          const position = updated.indexOf(follow);
          follow = {...follow,agenda};
          updated[position] = follow;
        }
        await commit({...state,meetings:updated});
      },"button primary")));
  }

  function reportFor(m) {
    return J.collect(api.get(),api.activities(),m);
  }

  let openedReport = "";
  function showReport(box,m,expand=false) {
    const report = reportFor(m);
    if (!m.date) {
      box.append(el("p","attention","Bitte das Sitzungsdatum festlegen, damit der Rückblick zugeordnet werden kann."));
      return;
    }
    const list = el("details","journal-report");
    list.open = (expand || openedReport === m.id) && report.rows.length>0;
    list.ontoggle = () => {
      if (list.isConnected) openedReport = list.open ? m.id : "";
    };
    list.append(el("summary","",report.title+" · "+report.rows.length+(report.rows.length === 1 ? " Eintrag" : " Einträge")));
    list.append(el("p","",report.rows.length ?
      "Dieser Abschnitt wird automatisch in den Ausdruck, den Word-Export und das abgeschlossene Protokoll übernommen." :
      "Für diesen Zeitraum liegen noch keine Einträge vor."));
    for (const item of report.rows) {
      const article = el("article");
      const title = el("div","journal-title");
      title.append(el("strong","",item.label));
      const source = item.source;
      if (source.a || source.t || !source.m.final) {
        const edit = guarded("Bearbeiten",() => {
          if (source.a || source.t) editEntry(source);
          else editMeeting("meetings",source.m);
        },"flow-link");
        edit.setAttribute("aria-label",item.label+" bearbeiten");
        title.append(edit);
      }
      article.append(el("time","",date(item.day)),title);
      if (item.detail) article.append(el("small","",item.detail));
      if (item.body) article.append(el("p","preserve-lines",item.body));
      list.append(article);
    }
    box.append(list);
  }

  function logEntry(panel,m) {
    const box = card(panel,null,"work-entry");
    box.append(actions(el("strong","eyebrow",J.types[m.sessionType]),el("span","management-badge",J.statuses[m.workStatus])),
      el("h2","",m.title),el("p","",[m.owner,J.people(m),m.location,m.due && "Frist "+date(m.due)].filter(Boolean).join(" · ")));
    if (m.final) {
      box.append(el("p","preserve-lines",m.final),button("Drucken / PDF",() => print(m.final)));
      return;
    }
    const target = J.destination(api.get(),m);
    const note = el("div","journal-target");
    if (!m.date) note.append("Für die automatische Zuordnung fehlt das Datum.");
    else if (target) note.append("Im Rückblick der nächsten Vorstandssitzung",guarded(date(target.date)+" →",() => prepare(target.id,"review"),"flow-link"));
    else if (J.boards(api.get()).some(b => b.final && J.sequence(b) >= J.sequence(m)))
      note.append("Der damalige Sitzungszeitraum ist abgeschlossen. Neue Änderungen erscheinen im nächsten offenen Vorstandsprotokoll.");
    else note.append("Wird im Rückblick berücksichtigt, sobald die nächste Vorstandssitzung ein Datum hat.");
    box.append(note);
    const controls = actions(guarded("Eintrag bearbeiten",entry => editMeeting("meetings",entry)));
    if (m.workStatus !== "done") controls.append(guarded("Als erledigt markieren",() => save({workStatus:"done"}),"button primary"));
    box.append(controls);
    editor(box,"Notiz für den Vorstand",m.report,report => ({report}),20000);
    const previous = [m.notes,J.legacy(m),m.minutes].filter(Boolean).join("\n");
    if (previous) {
      const details = el("details","journal-report");
      details.append(el("summary","","Bisherige Angaben und interne Hinweise"),el("p","preserve-lines",previous));
      box.append(details);
    }
    for (const r of resolutions(m)) box.append(guarded(r.title,() => editResolution(r),"flow-link"));
    if (m.sessionType !== "task") {
      const jobs = card(panel,"Aufgaben");
      jobs.append(guarded("+ Aufgabe",entry => editTask("meetings",entry),"button primary"));
      for (const t of m.tasks) row(jobs,
        guarded(t.title,entry => editTask("meetings",entry,t),"flow-link"),
        responsibility({kind:"meetings",m,t}),date(t.due),TASK_STATUS[t.status],
        guarded("Entfernen",entry => {
          if (confirm("Aufgabe «"+t.title+"» entfernen?")) save({tasks:entry.tasks.filter(x => x.id !== t.id)});
        },"text-button"));
    }
    panel.append(guarded("Eintrag löschen",entry => {
      if (confirm("«"+entry.title+"» und zugehörige Aufgaben löschen? Abgeschlossene Protokolle bleiben erhalten."))
        commit({...api.get(),meetings:api.get().meetings.filter(x => x.id !== entry.id)});
    },"text-button danger"));
  }

  function board(panel) {
    panel.replaceChildren();
    const items = meetings();
    if (!current()) { selected.meetings = (next("board") || items.at(-1))?.id; mode="prepare"; }
    const m = current();
    if (m?.final) mode="review";
    if (mode === "live" && (!m?.agenda.length || !J.formal(m))) mode="prepare";
    heading(panel,mode === "live" ? caption(m) : "Sitzungen & Aktivitäten",
      m ? [date(m.date),m.time,m.location].filter(Boolean).join(" · ") : "Vorstandssitzung planen oder einen kurzen Eintrag erfassen.",
      mode === "live" ? [] : [guarded("+ Eintrag",() => editMeeting("meetings",null,null,"working")),
        guarded("+ Sitzung planen",() => editMeeting("meetings"),"button primary")]);
    if (!m) return;
    if (mode !== "live") {
      const nav = actions();
      nav.classList.add("session-picker");
      const selector = choice("Sitzung auswählen",[],m.id,async id => {
        if (await flush()) { selected.meetings=id; mode="prepare"; index=0; refresh(); }
        else selector.value=m.id;
      });
      function options() {
        selector.replaceChildren();
        for (const x of items.filter(x => !category || typeOf(x) === category)) {
          const state = x.final ? "abgeschlossen" : J.formal(x) ? "Protokoll offen" : J.statuses[x.workStatus];
          selector.add(new Option([date(x.date),caption(x),state].join(" · "),x.id));
        }
        selector.value = m.id;
      }
      if (category && category !== typeOf(m)) category="";
      const filters = choice("Kategorie filtern",[["","Alle Kategorien"],...Object.entries(J.types).filter(([k]) => items.some(x => typeOf(x)===k))],
        category,async key => {
          if (!await flush()) {filters.value=category;return;}
          category=key;
          if (key && key!==typeOf(m)) {
            selected.meetings=meetings().filter(x => typeOf(x)===key).at(-1).id;
            mode="prepare"; index=0; refresh();
          } else options();
        });
      options();
      nav.append(filters,selector);
      panel.append(nav);
    }
    if (!J.formal(m)) logEntry(panel,m);
    else if (mode === "live") live(panel,m);
    else if (mode === "review") review(panel,m);
    else setup(panel,m);
  }
  function render(section) {
    if (section === "agm") planner.render($("section-agm"));
    if (section === "home") home($("section-home"));
    if (section === "board") board($("section-board"));
    if (section === "tasks") tasks($("section-tasks"));
  }
  return {render,prepare,defaults,mark,plan,planOwner,flush,dirty,openSource,openAgm:planner.select};
};
