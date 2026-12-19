"use strict";

// Shared rules for the HV, meeting agendas, annual calendar and task list.
window.NAKA_HV = (() => {
  const J = window.NAKA_JOURNAL;
  const template = h => h.id === "agm-regiebuch-source" && !h.date;
  const today = () => new Date().toLocaleDateString("sv-SE");
  const phases = {before:"Vorbereitung", during:"Regiebuch", after:"Nachbereitung"};
  const phase = t => t.phase || (t.group === "Regiebuch" ? "during" : "before");
  const isTask = t => phase(t) !== "during";
  const offsets = {"":"Festes Datum / offen", "-84":"12 Wochen vorher", "-56":"8 Wochen vorher",
    "-42":"6 Wochen vorher","-28":"4 Wochen vorher","-21":"3 Wochen vorher","-14":"2 Wochen vorher",
    "-7":"1 Woche vorher","-1":"1 Tag vorher",day:"Am HV-Tag",week:"1 Woche danach",fortnight:"2 Wochen danach"};
  const due = (start,rule) => {
    if (!start || !rule) return "";
    const delta = ({day:0,week:7,fortnight:14})[rule] ?? Number(rule);
    const result = new Date(Date.parse(start)+delta*86400000).toISOString().slice(0,10);
    if (result < "1900-01-01" || result > "2100-12-31") return "";
    return result;
  };
  const byDate = (a,b) => (a.date || "9999").localeCompare(b.date || "9999");
  const real = state => state.agms.filter(h => !template(h)).sort(byDate);
  const next = (state,start) => real(state).find(h => !h.final && (!h.date || h.date >= start));
  const hvCategory = a => /^(hv|hauptversammlung)$/i.test(a.category.trim());
  // No guesses if more than one assembly is planned for the same year.
  function activities(state,items,h) {
    if (!h.date || template(h)) return [];
    const year = h.date.slice(0,4);
    if (real(state).filter(x => x.date.startsWith(year)).length !== 1) return [];
    return items.filter(a => hvCategory(a) && a.start.startsWith(year));
  }

  const windows = {"0":"Nur manuell","14":"14 Tage","30":"30 Tage","60":"60 Tage","90":"90 Tage","180":"180 Tage","365":"365 Tage"};
  function planning(m) {
    return m.sessionType === "board" && !m.final && !m.minutes && (!m.date || m.date >= today()) &&
      !m.agenda.some(p => p.state !== "open" || p.result);
  }
  function hasWork(state,m,p) {
    return p.originId || m.tasks.some(t => t.pointId === p.id) ||
      state.resolutions.some(r => r.meetingId === m.id && r.pointId === p.id) ||
      state.agms.some(h => h.tasks.some(t => t.meetingId === m.id && t.pointId === p.id));
  }

  // Rebuild only machine-managed links. Work on copies so a failed write cannot change the visible plan.
  function reconcilePlan(state,items) {
    if (!state) return state;
    const meetings = state.meetings.map(m => {
      if (!planning(m)) return m;
      const start = m.date || today();
      const end = new Date(Date.parse(start)+Number(m.planDays || 60)*86400000).toISOString().slice(0,10);
      const hv = next(state,start);
      const grouped = new Set(hv ? activities(state,items,hv).map(a => a.id) : []);
      const excluded = new Set(m.excluded || []);
      const included = new Map();
      if (m.planDays !== "0") for (const a of items) {
        if (!grouped.has(a.id) && !excluded.has(a.id) && a.status !== "done" && a.start <= end && a.end >= start)
          included.set(a.id,a);
      }
      const agenda = [];
      for (const p of m.agenda) {
        const a = included.get(p.activityId);
        if (p.autoPlan && !a && !hasWork(state,m,p)) continue;
        agenda.push(p.autoPlan && a ? {...p,title:a.title} : p);
        included.delete(p.activityId);
      }
      let index = agenda.findIndex(p => p.title === "Anstehende Entscheide");
      if (index < 0) index = agenda.length;
      for (const a of [...included.values()].sort((a,b) => a.start.localeCompare(b.start))) {
        if (agenda.length >= 2000) break;
        agenda.splice(index++,0,{id:crypto.randomUUID(),activityId:a.id,autoPlan:true,title:a.title,result:"",state:"open"});
      }
      return {...m,agenda};
    });
    return {...state,meetings};
  }

  function connect(state) {
    for (const h of state.agms) {
      for (const t of h.tasks) {
        if (t.dueRule && t.status !== "done") t.due = due(h.date,t.dueRule);
      }
    }
    // Only plan ahead. Never rewrite a meeting in progress, a historical record or an explicit dismissal.
    for (const m of state.meetings) {
      if (!planning(m) || m.skipHv) continue;
      const h = next(state,m.date || today());
      m.agenda = m.agenda.filter(p => !p.autoHv || p.agmId === h?.id || hasWork(state,m,p));
      if (!h || m.agenda.some(p => p.agmId === h.id) || m.agenda.length >= 2000) continue;
      const idx = m.agenda.findIndex(p => p.title === "Offene Pendenzen");
      const id = "hv-" + m.id.slice(0,97);
      if (!m.agenda.some(p => p.id === id)) m.agenda.splice(idx < 0 ? m.agenda.length : idx+1,0,
        {id,autoHv:true,agmId:h.id,title:"Hauptversammlung vorbereiten",result:"",state:"open"});
    }
    return state;
  }

  function tasks(state,items) {
    const rows = [];
    for (const kind of ["meetings","agms"]) {
      for (const m of state[kind]) {
        if (kind === "agms" && template(m)) continue;
        if (kind === "meetings" && m.sessionType === "task")
          rows.push({kind,m,t:{id:m.id,title:m.title,due:m.due,owner:m.owner,status:m.workStatus,notes:m.report,group:"Aufgabe"}});
        for (const t of m.tasks) if (kind !== "agms" || isTask(t)) rows.push({kind,m,t});
        if (kind === "agms") for (const a of activities(state,items,m)) {
          rows.push({kind:"activities",m,a,t:{id:"plan:"+a.id,title:a.title,due:a.end,owner:a.owner,
            status:a.status,group:"HV · Jahresplanung",notes:a.provisional ? "Termin prüfen" : "",provisional:a.provisional}});
        }
      }
    }
    return rows.sort((a,b) => (a.t.due || "9999").localeCompare(b.t.due || "9999"));
  }

  // These rows are projections. Never save them as additional activities in the workspace.
  function calendar(state) {
    if (!state) return [];
    const rows = [];
    for (const kind of ["meetings","agms"]) for (const m of state[kind]) {
      const hv = kind === "agms";
      if (hv && template(m)) continue;
      const day = m.sessionType === "task" && m.due || m.date;
      if (day) rows.push({title:m.title,start:day,end:day,type:"fixed",owner:m.owner,
        category:hv ? "HV" : J.types[m.sessionType],
        status:m.final ? "done" : hv || J.formal(m) ? "planned" : m.workStatus,source:{kind,m}});
      for (const t of m.tasks) if (t.due && (!hv || isTask(t))) rows.push({
        title:t.title,start:t.due,end:t.due,type:"fixed",owner:t.owner,category:hv ? "HV" : "Pendenzen",
        status:t.status,source:{kind,m,t}});
    }
    return rows;
  }
  return {windows,reconcilePlan,template,phases,phase,isTask,offsets,due,real,next,activities,hvCategory,connect,tasks,calendar};
})();

window.createHvPlanner = function ({api,el,button,heading,actions,primary,card,choice,link,row,owner,selected,
  date,today,late,byDate,attendance,editTask,editMeeting,editResolution,openEditor,commit,updateMeeting,
  exportMinutes,exportTasks,print,refresh,go,showYear,prepare,editEntry,TASK_STATUS}) {
  const HV = window.NAKA_HV;
  const state = () => api.get();
  const linked = h => HV.activities(state(),api.activities(),h);
  const decisions = h => state().resolutions.filter(r => r.agmId === h.id);
  const rowsFor = h => HV.tasks(state(),api.activities()).filter(e => e.m === h);
  const save = (h,tasks) => updateMeeting("agms",{...h,tasks});
  const ordered = h => h.tasks.filter(t => !HV.isTask(t)).sort((a,b) =>
    (a.time || "99").localeCompare(b.time || "99"));
  let section = "before", filter = "", search = "";
  function select(id,tab="before") {
    selected.agms = id;
    section = tab;
    search = filter = "";
    go("agm");
  }

  function statusChoice(h,t) {
    return choice("Status: "+t.title,Object.entries(TASK_STATUS),t.status,
      value => save(h,h.tasks.map(x => x.id === t.id ? {...x,status:value} : x)));
  }
  function responsibility(h,t) {
    const choices = [["","Zuständigkeit offen"]];
    const roster = state().roster || [];
    if (!roster.length) return owner(t.owner);
    const names = new Set(roster.map(person => person.split(" · ")[0]));
    if (t.owner) names.add(t.owner);
    for (const name of names) choices.push([name,name]);
    const picker = choice("Verantwortlich: "+t.title,choices,t.owner,
      value => save(h,h.tasks.map(x => x.id === t.id ? {...x,owner:value} : x)));
    if (!t.owner) picker.classList.add("hv-missing");
    return picker;
  }
  function addTask(h) {
    editTask("agms",h,null,null,{phase:section,group:HV.phases[section]});
  }
  function deleteItem(h,t) {
    if (confirm("«"+t.title+"» aus der HV entfernen? Erfasste Beschlüsse bleiben erhalten.")) {
      save(h,h.tasks.filter(x => x.id !== t.id));
    }
  }
  function agendaRow(box,h,t,i) {
    const wrap = el("div","hv-point");
    const title = el("div");
    title.append(link((i+1)+". "+t.title,() => editTask("agms",h,t)),el("small","",[t.time,t.group].filter(Boolean).join(" · ")));
    row(wrap,title,responsibility(h,t),statusChoice(h,t));
    if (t.notes) {
      const details = el("details","hv-cue");
      details.append(el("summary","","Interne Hinweise"),el("p","preserve-lines",t.notes));
      wrap.append(details);
    }
    if (t.result) wrap.append(el("p","preserve-lines",t.result));
    const recorded = decisions(h).filter(r => r.taskId === t.id);
    for (const r of recorded) wrap.append(link("Beschluss · "+r.title,() => editResolution(r)));
    const controls = actions(button(t.result ? "Ergebnis ändern" : "Ergebnis erfassen",() =>
      openEditor(t.title,[["result","Ergebnis für das Protokoll","textarea",10000]],t,
        data => save(h,h.tasks.map(x => x.id === t.id ? {...x,...data} : x)))),
      button("Beschluss erfassen",() => editResolution(null,null,t,h)),
      button("Entfernen",() => deleteItem(h,t),"text-button"));
    if (t.decision && !recorded.length) controls.prepend(el("strong","attention","Beschluss offen"));
    wrap.append(controls);
    box.append(wrap);
  }

  // All suggestions are opt-in. Never transfer last year's people, votes or historical notes.
  function suggestions(box,h) {
    const taken = new Set([...h.tasks,...linked(h)].map(x => x.title.trim().toLowerCase()));
    const proposals = el("details","hv-suggestions");
    proposals.open = !h.tasks.length && !linked(h).length;
    proposals.append(el("summary","","Planungshilfe · Aufgaben und Traktanden übernehmen"),
      el("p","","Nur markierte Punkte werden hinzugefügt. Die Fristen sind Vorschläge und können angepasst werden."));
    const chosen = [];
    function group(title,items) {
      const part = el("details","hv-pack");
      const checks = [];
      for (const item of items) {
        const key = item.title.trim().toLowerCase();
        if (taken.has(key)) continue;
        taken.add(key);
        const label = el("label"), check = el("input");
        check.type = "checkbox";
        check.setAttribute("aria-label",item.title);
        check.onchange = updateCount;
        const timing = item.dueRule ? [HV.offsets[item.dueRule],h.date && date(HV.due(h.date,item.dueRule))].filter(Boolean).join(" · ") : "";
        label.append(check,el("span","",item.title),el("small","",timing || HV.phases[item.phase]));
        checks.push(check);
        chosen.push({check,item});
        part.append(label);
      }
      if (!checks.length) return;
      const toggle = button("Gruppe auswählen",() => {
        const yes = !checks.every(check => check.checked);
        checks.forEach(check => check.checked=yes);
        updateCount();
      },"text-button");
      part.prepend(el("summary","",title+" ("+checks.length+")"),toggle);
      proposals.append(part);
    }
    const pack = (items,phase) => items.map(([title,dueRule="",decision=false]) => ({title,dueRule,phase,decision}));
    group("Vorbereitung",pack([
      ["Termin und Durchführungsform klären","-84"],["Jahresbericht vorbereiten","-56"],
      ["Jahresrechnung, Revision und Budget zusammenstellen","-42"],["Anträge und Wahlgeschäfte sammeln","-42"],
      ["Traktanden und Einladung freigeben","-28"],["Einladung und Unterlagen versenden","-21"],
      ["Stimmberechtigung und Abstimmungsverfahren prüfen","-7"],["Technik und Material prüfen","-1"]
    ],"before"));
    group("Regiebuch",pack([
      ["Begrüssung und Präsenz"],["Protokoll der letzten HV","",true],["Jahresbericht"],
      ["Jahresrechnung und Revisionsbericht","",true],["Entlastung des Vorstands","",true],
      ["Budget und Mitgliederbeiträge","",true],["Wahlen","",true],["Anträge und Verschiedenes"]
    ],"during"));
    group("Nachbereitung",pack([
      ["Abstimmungsergebnisse prüfen und festhalten","day"],["HV-Protokoll prüfen und versenden","week"],
      ["Beschlüsse umsetzen und Zuständigkeiten klären","fortnight"]
    ],"after"));
    if (h.date) {
      const last = String(Number(h.date.slice(0,4))-1);
      const prior = api.activities().filter(a => HV.hvCategory(a) && a.start.startsWith(last));
      group("Jahresplan "+last+" · nur Titel",prior.map(a => ({
        title:a.title,phase:/protokoll/i.test(a.title) ? "after" : "before"
      })));
    }
    const source = state().agms.find(HV.template);
    if (source) for (const name of new Set(source.tasks.map(t => t.group))) {
      group("Vorlage · "+(name || "Weitere Punkte"),source.tasks.filter(t => t.group === name)
        .map(t => ({title:t.title,group:t.group,phase:HV.phase(t),decision:t.decision})));
    }
    if (!chosen.length) return;
    const apply = primary("Auswahl übernehmen",async () => {
      const additions = chosen.filter(x => x.check.checked).map(({item}) => ({
        id:crypto.randomUUID(),owner:"",due:"",notes:"",time:"",decision:false,status:"planned",
        group:HV.phases[item.phase],...item
      }));
      if (!additions.length) return;
      if (await save(h,[...h.tasks,...additions])) {
        section=additions[0].phase;
        search=filter="";
        refresh();
        api.notify(additions.length+" Punkte übernommen.");
      }
    });
    function updateCount() {
      const n = chosen.filter(x => x.check.checked).length;
      apply.textContent = "Auswahl übernehmen ("+n+")";
      apply.disabled = !n || !api.healthy();
    }
    updateCount();
    if (proposals.open) proposals.querySelector(".hv-pack").open = true;
    proposals.append(apply);
    box.append(proposals);
  }

  function buildMinutes(h) {
    const lines = [h.title,"Datum: "+date(h.date)+(h.time ? " · "+h.time+" Uhr" : ""),
      "Durchführung: "+(h.location || "–"),attendance(h),"","Traktanden"];
    ordered(h).forEach((t,i) => {
      lines.push("",(i+1)+". "+t.title,t.result || "Ergebnis offen");
      if (t.decision && !decisions(h).some(r => r.taskId === t.id)) lines.push("Beschluss noch offen");
    });
    lines.push("","Beschlüsse");
    for (const r of decisions(h)) lines.push(r.title+" – "+r.text);
    lines.push("","Pendenzen");
    for (const {t} of rowsFor(h).filter(({t}) => t.status !== "done"))
      lines.push([t.title,t.owner || "Zuständigkeit offen",date(t.due),TASK_STATUS[t.status]].join(" · "));
    return lines.join("\n");
  }
  function protocol(box,h) {
    const generated = buildMinutes(h);
    const content = h.final || h.minutes || generated;
    box.append(el("h2","",h.final ? "Abgeschlossenes HV-Protokoll" : "HV-Protokoll prüfen"));
    const controls = actions(button("Word-Export (RTF)",() => exportMinutes(h,content)),button("Drucken / PDF",() => print(content)));
    if (!h.final) {
      box.append(el("p","",h.minutes ? "Eigener Entwurf. Änderungen im Regiebuch sind über «Neu erstellen» verfügbar." :
        "Der Entwurf folgt dem Regiebuch, den erfassten Beschlüssen und offenen Aufgaben. Interne Notizen bleiben privat."));
      const edit = value => openEditor("HV-Protokoll",[["minutes","Protokollentwurf","textarea",200000,true]],
        {minutes:value},data => updateMeeting("agms",{...h,...data}));
      controls.prepend(primary("Entwurf bearbeiten",() => edit(content)));
      if (h.minutes) controls.append(button("Neu erstellen",() => edit(generated)));
      controls.append(button("Abschliessen",() => {
        if (confirm("Diesen Protokolltext dauerhaft festhalten? Spätere Änderungen wirken sich nur auf die Planung aus."))
          updateMeeting("agms",{...h,final:content,minutes:""});
      }));
    }
    box.append(controls,el("p","preserve-lines hv-paper",content));
    if (!h.final) box.append(button("+ HV-Beschluss",() => editResolution(null,null,null,h)));
    for (const r of decisions(h)) box.append(link(r.title,() => editResolution(r)));
  }

  function list(box,h,entries) {
    const regie = section === "during";
    const line = el("div","hv-list");
    const input = el("input","flow-choice");
    input.type = "search";
    input.placeholder = "Aufgabe oder Person suchen";
    input.setAttribute("aria-label",input.placeholder);
    input.value = search;
    input.oninput = () => {search=input.value; draw();};
    const selectFilter = choice("Aufgaben filtern",Object.entries({"":"Alle",open:"Noch offen",late:"Überfällig",
      missing:"Ohne Zuständigkeit",...TASK_STATUS}),filter,v => {filter=v; draw();});
    const add = primary(regie ? "+ Traktandum" : "+ Aufgabe",() => addTask(h));
    box.append(actions(add,input,selectFilter),line);
    function draw() {
      line.replaceChildren();
      function matches(t) {
        if (filter === "open" && t.status === "done" || filter === "late" && !late(t) ||
          filter === "missing" && t.owner || Object.hasOwn(TASK_STATUS,filter) && t.status !== filter) return false;
        return [t.title,t.owner,t.group,t.notes,t.result].join(" ").toLowerCase().includes(search.trim().toLowerCase());
      }
      if (regie) {
        ordered(h).forEach((t,i) => { if (matches(t)) agendaRow(line,h,t,i); });
      } else for (const entry of entries) {
        const {t,a} = entry;
        if (HV.phase(t) !== section || !matches(t)) continue;
        const label = el("div");
        label.append(link(t.title,() => editEntry(entry)),el("small","",[t.group,
          t.provisional && "Termin prüfen",t.dueRule && HV.offsets[t.dueRule]].filter(Boolean).join(" · ")));
        const timing = el("span",late(t) ? "attention" : "",(late(t) ? "Überfällig · " : "")+date(t.due));
        row(line,label,a ? owner(t.owner) : responsibility(h,t),timing,a ? button(TASK_STATUS[t.status]+" · Jahresplan",() => editEntry(entry)) :
          actions(statusChoice(h,t),button("Entfernen",() => deleteItem(h,t),"text-button")));
      }
      if (!line.childElementCount) line.append(el("p","",search || filter ? "Keine Treffer für diesen Filter." :
        "Hier gibt es noch keine Punkte. Über die Planungshilfe kannst du passende Vorschläge übernehmen."));
    }
    draw();
  }

  function render(panel) {
    panel.replaceChildren();
    const items = state().agms;
    const h = items.find(x => x.id === selected.agms) || HV.next(state(),today()) || HV.real(state()).at(-1);
    if (h?.id !== selected.agms) { section="before"; filter=search=""; }
    selected.agms = h?.id || null;
    const buttons = [button("+ Neue HV",() => editMeeting("agms"))];
    if (items.length) buttons.unshift(choice("Hauptversammlung auswählen",
      [...items].sort(byDate).map(x => [x.id,(HV.template(x) ? "Vorlage" : date(x.date))+" · "+x.title]),h?.id,
      id => select(id)));
    heading(panel,"Hauptversammlung","Vorbereitung, Durchführung und Protokoll",buttons);
    if (!h) {
      const empty = card(panel,"Erste Hauptversammlung planen");
      empty.append(el("p","","Lege den Termin fest und wähle anschliessend passende Aufgaben aus der Planungshilfe."),
        primary("Hauptversammlung planen",() => editMeeting("agms")));
      return;
    }
    if (HV.template(h)) {
      const source = card(panel,"Historische Vorlage");
      source.append(el("p","","Diese Punkte zählen nicht als offene Pendenzen. Über die Planungshilfe der aktuellen HV kannst du einzelne Titel übernehmen."),
        button("Neue HV aus Vorlage",() => editMeeting("agms",null,h)));
      for (const t of h.tasks) row(source,link(t.title,() => editTask("agms",h,t)),t.group);
      return;
    }
    const entries = rowsFor(h);
    const open = entries.filter(e => e.t.status !== "done");
    const done = entries.length-open.length;
    const info = card(panel,null,"hv-info");
    const diff = h.date && Math.round((Date.parse(h.date)-Date.parse(today()))/86400000);
    const when = !h.date ? "Datum offen" : diff === 0 ? "Heute" : diff > 0 ? "Noch "+diff+" Tage" : "Vor "+(-diff)+" Tagen";
    const facts = el("div","hv-facts");
    const identity = el("div","hv-identity");
    const progressBox = el("div","hv-progress");
    facts.append(identity,progressBox);
    info.append(facts);
    identity.append(el("div","eyebrow",when),el("h2","",h.title),
      el("p","",[date(h.date),h.time,h.location].filter(Boolean).join(" · ")));
    const progress = el("progress");
    progress.max = entries.length || 1;
    progress.value = done;
    progress.setAttribute("aria-label","Erledigte Aufgaben");
    progressBox.append(progress,el("p","",entries.length ?
      [done+" von "+entries.length+" erledigt",open.filter(e => late(e.t)).length+" überfällig",
        open.filter(e => !e.t.owner).length+" ohne Zuständigkeit"].join(" · ") : "Noch keine Aufgaben geplant."));
    if (open.length) progressBox.append(link("Als Nächstes · "+open[0].t.title+" · "+date(open[0].t.due),() => editEntry(open[0])));
    else if (!entries.length) progressBox.append(el("small","","In der Planungshilfe unten passende Punkte auswählen."));
    const controls = actions(button("HV bearbeiten",() => editMeeting("agms",h)));
    if (h.date) controls.append(button("Im Jahresplan",() => showYear(h.date.slice(0,4))));
    controls.append(button("Plan drucken",() => {
      const lines = [h.title,[date(h.date),h.time,h.location].filter(Boolean).join(" · ")];
      for (const [phase,title] of Object.entries(HV.phases)) {
        lines.push("",title);
        const tasks = phase === "during" ? ordered(h) : entries.map(e => e.t).filter(t => HV.phase(t) === phase);
        for (const t of tasks) lines.push([phase === "during" ? t.time : date(t.due),t.title,
          t.owner || "Zuständigkeit offen",TASK_STATUS[t.status],t.decision && "Beschluss erforderlich"].filter(Boolean).join(" · "));
      }
      print(lines.join("\n"));
    }));
    if (entries.length) controls.append(button("Aufgaben als CSV",() => exportTasks(entries)));
    info.append(controls);
    const more = el("details","hv-more");
    more.append(el("summary","","Teilnahme, Sitzungen und weitere Optionen"),el("p","preserve-lines",attendance(h)));
    if (h.notes) more.append(el("p","preserve-lines",h.notes));
    for (const m of state().meetings.filter(x => x.agenda.some(p => p.agmId === h.id)))
      more.append(link(m.title+" · "+date(m.date),() => prepare(m.id)));
    more.append(button("Nächste HV aus dieser Planung",() => editMeeting("agms",null,h)),
      button("HV löschen",() => {
        if (confirm("«"+h.title+"» samt Aufgaben und Protokoll löschen? Beschlüsse und eigenständige Jahresplanaktivitäten bleiben erhalten."))
          commit({...state(),agms:items.filter(x => x.id !== h.id)});
      },"text-button danger"));
    info.append(more);
    const tabs = actions();
    tabs.classList.add("hv-tabs");
    for (const [key,title] of Object.entries({...HV.phases,protocol:"Protokoll"})) {
      const count = key === "protocol" ? "" : " · "+(key === "during" ? ordered(h).length :
        entries.filter(e => HV.phase(e.t) === key).length);
      const tab = button(title+count,() => {section=key; search=filter=""; refresh();},
        "button "+(section === key ? "primary" : "secondary"),false);
      tab.setAttribute("aria-pressed",String(section === key));
      tabs.append(tab);
    }
    panel.append(tabs);
    const box = card(panel);
    if (h.date && HV.real(state()).filter(x => x.date.startsWith(h.date.slice(0,4))).length > 1)
      box.append(el("p","attention","Mehrere HV im gleichen Jahr. Allgemeine HV-Aktivitäten bleiben im Jahresplan. Aufgaben bitte direkt bei der passenden HV erfassen."));
    if (section === "protocol") protocol(box,h);
    else {
      if (!h.final) suggestions(box,h);
      if (section === "during") box.append(el("p","","Traktanden in zeitlicher Reihenfolge. Ergebnisse und Beschlüsse erscheinen im Protokoll."));
      if (section === "before" && linked(h).length) box.append(el("p","","HV-Aktivitäten aus dem Jahresplan "+h.date.slice(0,4)+" sind direkt verknüpft."));
      list(box,h,entries);
    }
  }
  return {render,select,rowsFor};
};
