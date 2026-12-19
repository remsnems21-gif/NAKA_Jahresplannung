"use strict";

// Board minutes are snapshots. For an open meeting derive the intervening work from its sources.
window.NAKA_JOURNAL = (() => {
  const types = {board:"Vorstandssitzung",working:"Working Session",exchange:"Kleines Treffen",
    office:"Sekretariat",activity:"Weitere Aktivität",task:"Aufgabe"};
  const statuses = {planned:"Geplant",active:"In Arbeit",done:"Erledigt"};
  const formal = m => m.sessionType === "board";
  const today = () => new Date().toLocaleDateString("sv-SE");
  const display = day => day ? day.split("-").reverse().join(".") : "";
  // An entry without a time belongs to the board meeting on that date.
  const key = (day,time) => day+"T"+(time || "00:00");
  const sequence = m => key(m.date,m.time || (formal(m) ? "23:59" : ""));
  const boards = state => state.meetings.filter(m => formal(m) && m.date)
    .sort((a,b) => sequence(a).localeCompare(sequence(b)));
  const join = (...parts) => parts.filter(Boolean).join(" · ");
  const people = m => [...m.present.map(person => person.split(" · ")[0]),m.participants].filter(Boolean).join(", ");
  const placeholders = new Set(["Ziel und Teilnehmende","Arbeitspunkte","Ergebnisse und nächste Schritte",
    "Begrüssung und Anwesenheit","Letztes Protokoll genehmigen","Offene Pendenzen","Anstehende Entscheide",
    "Weitere Geschäfte","Nächste Sitzung","Hauptversammlung vorbereiten"]);
  const legacy = m => m.agenda.filter(p => p.result || p.state !== "open" ||
    (!p.autoHv && !p.autoPlan && !placeholders.has(p.title)))
    .map(p => join(p.title,p.result)).join("\n");

  // A change to an older task belongs to the new period even if its deadline did not move.
  // Only annotate actual user edits; loading a backup and opening a view do not count as work.
  function stamp(oldState,newState,oldItems,newItems) {
    const day = today();
    // Distinguish work recorded on the same day before and after the minutes were frozen.
    const closed = oldState && boards(oldState).filter(m => m.date === day && m.final).at(-1);
    function mark(item) {
      item.changedOn = day;
      item.changedAfter = closed?.id || "";
    }
    const changed = (a,b,fields) => fields.some(k => a[k] !== b[k]);
    if (oldState && newState && oldState !== newState) {
      for (const kind of ["meetings","agms"]) {
        const oldMeetings = new Map(oldState[kind].map(m => [m.id,m]));
        for (const m of newState[kind]) {
          const prior = oldMeetings.get(m.id);
          if (kind === "meetings" && !formal(m) && (!prior || changed(prior,m,
            ["date","title","sessionType","workStatus","time","report","owner","due","participants","location"]) ||
            prior.present.join("\n") !== m.present.join("\n"))) mark(m);
          const tasks = new Map((prior?.tasks || []).map(t => [t.id,t]));
          for (const t of m.tasks) {
            const old = tasks.get(t.id);
            if (!old || changed(old,t,["title","status","due","owner","result"]) ||
                (kind === "meetings" && old.notes !== t.notes)) mark(t);
          }
        }
      }
    }
    if (oldItems !== newItems) {
      const prior = new Map(oldItems.map(a => [a.id,a]));
      for (const a of newItems) {
        const old = prior.get(a.id);
        if (a === old) continue;
        if (!old || changed(old,a,["title","start","end","status","owner","report","provisional","category","type"])) mark(a);
        else { a.changedOn = old.changedOn; a.changedAfter = old.changedAfter; }
      }
    }
  }

  function between(previous,board) {
    const lower = previous ? sequence(previous) : "";
    const upper = sequence(board);
    const inPeriod = (day,time) => day && key(day,time) > lower && key(day,time) <= upper;
    const update = item => inPeriod(item.changedOn) ||
      (previous?.final && item.changedAfter === previous.id && item.changedOn === previous.date);
    // Late notes on an already closed period must not rewrite the archived text.
    function eventDay(m) {
      if (inPeriod(m.date,m.time)) return m.date;
      if (m.date && sequence(m) <= lower && previous?.final && update(m)) return m.changedOn;
      return "";
    }
    return {upper,inPeriod,update,eventDay};
  }
  function destination(state,entry) {
    const all = boards(state);
    return all.find((b,i) => !b.final && between(all[i-1],b).eventDay(entry));
  }

  function collect(state,activities,board) {
    const sessions = boards(state);
    const index = sessions.findIndex(m => m.id === board.id);
    const previous = sessions[index-1];
    const rows = [];
    const keys = new Set();
    if (index < 0 || board.final) return {previous,rows,keys,text:""};
    const {upper,inPeriod,update,eventDay} = between(previous,board);
    const scheduleStart = previous ? previous.date : board.date.slice(0,4)+"-01-01";
    function add(id,day,label,detail,body,source) {
      if (!day || keys.has(id)) return;
      keys.add(id);
      rows.push({day,label,detail,body,source});
    }
    for (const m of state.meetings) {
      if (formal(m) || !m.date) continue;
      const day = eventDay(m);
      if (!day) continue;
      const label = types[m.sessionType];
      const title = m.title === label ? label : join(label,m.title);
      const body = [m.report,legacy(m),m.minutes || m.final].filter(Boolean).join("\n");
      add("entry:"+m.id,day,title,join(statuses[m.workStatus],m.owner,people(m),
        m.due && "Frist "+display(m.due),day !== m.date && "vom "+display(m.date)),body,{m});
    }
    for (const {m,t,kind,a} of window.NAKA_HV.tasks(state,activities)) {
      if (a || m.id === board.id || m.sessionType === "task" || t.meetingId === board.id) continue;
      const fromEntry = kind === "meetings" && !formal(m);
      if (kind === "meetings" && m.date && sequence(m) > upper) continue;
      const origin = kind === "meetings" && m.date && inPeriod(m.date,m.time) && fromEntry ? m.date : "";
      const change = t.changedOn >= scheduleStart && update(t) ? t.changedOn : "";
      const deadline = t.due >= scheduleStart && inPeriod(t.due) ? t.due : "";
      const day = origin || change || (!fromEntry && !t.changedOn ? deadline : "");
      add("task:"+t.id,day,"Aufgabe · "+t.title,
        join(statuses[t.status],t.owner,t.due && "Frist "+display(t.due),"aus "+m.title),
        kind === "agms" ? t.result : t.notes,{kind,m,t});
    }
    for (const a of activities) {
      const changed = a.changedOn >= scheduleStart && update(a);
      // Do not announce an already completed activity again on its old planned date.
      const scheduled = a.status === "done" && a.changedOn && previous?.final && a.changedOn <= previous.date
        ? [] : [a.end,a.start].filter(d => d >= scheduleStart && inPeriod(d));
      const day = changed ? a.changedOn : scheduled[0];
      if (!day) continue;
      add("plan:"+a.id,day,"Jahresplanung · "+a.title,join(statuses[a.status],a.owner,
        display(a.start)+(a.start === a.end ? "" : " – "+display(a.end)),a.provisional && "Termin vorläufig"),a.report,{a});
    }
    rows.sort((a,b) => a.day.localeCompare(b.day));
    const title = previous ? "Rückblick seit der Vorstandssitzung vom "+display(previous.date) : "Rückblick bis "+display(board.date);
    const text = rows.length ? [title,...rows.map(r =>
      [join(display(r.day),r.label),r.detail,r.body].filter(Boolean).join("\n"))].join("\n\n") : "";
    return {previous,rows,keys,title,text};
  }
  function combine(base,report) {
    if (!report.text) return base.trim();
    const at = base.indexOf("\n\nTraktanden\n");
    return at === -1 ? base.trim()+"\n\n"+report.text : base.slice(0,at)+"\n\n"+report.text+base.slice(at);
  }
  return {types,statuses,formal,today,boards,sequence,people,legacy,stamp,destination,collect,combine};
})();
