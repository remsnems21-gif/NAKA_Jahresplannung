"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const HV = window.NAKA_HV;
  const TASK_STATUS = { planned: "Offen", active: "In Bearbeitung", done: "Erledigt" };
  const RESOLUTION_STATUS = { review: "Gültigkeit prüfen", valid: "Gültig", superseded: "Ersetzt", repealed: "Aufgehoben" };
  let flow;
  const LABELS = { home: "Übersicht", tasks: "Pendenzen", yearplan: "Jahresplanung", agm: "Hauptversammlung", resolutions: "Beschlussliste", board: "Sitzungen" };
  const selected = { agms: null, meetings: null };
  const filters = { agms: { query: "", status: "" }, meetings: { query: "", status: "" }, resolutions: { query: "", status: "", topic: "" } };
  let api;
  let activeSection = "home";
  let submitEditor;

  function record(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Ungültiger Verwaltungseintrag.");
  }

  function text(value, field, max, required = false) {
    if (typeof value !== "string" || value.length > max || (required && !value.trim())) {
      throw new Error(`Ungültiges Feld „${field}“ (maximal ${max} Zeichen).`);
    }
    return value.trim();
  }

  function date(value) {
    if (value === "") return value;
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01" || value > "2100-12-31") {
      throw new Error("Bitte ein gültiges Datum zwischen 1900 und 2100 eingeben.");
    }
    const time = Date.parse(`${value}T00:00:00Z`);
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) throw new Error("Ungültiges Kalenderdatum.");
    return value;
  }

  function status(value, choices) {
    if (!Object.hasOwn(choices, value)) throw new Error("Ungültiger Status.");
    return value;
  }

  function list(value, validate, max = 5000) {
    if (!Array.isArray(value) || value.length > max) throw new Error("Ungültige oder zu große Eintragsliste.");
    const result = value.map(validate);
    if (new Set(result.map((item) => item.id)).size !== result.length) throw new Error("Doppelte Eintrags-IDs.");
    return result;
  }

  function links(value) {
    return Object.fromEntries(["agmId", "meetingId", "pointId", "activityId", "taskId", "originId"].filter(k => value[k]).map(k => [k, text(value[k], k, 100, true)]));
  }

  function validatePoint(value) {
    record(value);
    return { ...links(value), autoHv:value.autoHv === true, autoPlan:value.autoPlan === true, id: text(value.id, "ID", 100, true), title: text(value.title, "Traktandum", 160, true),
      result: text(value.result, "Ergebnis", 20000), state: status(value.state, {open:1, done:1, later:1}) };
  }

  function validateTask(value) {
    record(value);
    if (typeof value.decision !== "boolean") throw new Error("Ungültige Beschlussmarkierung.");
    if (typeof value.time !== "string" || (value.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time))) throw new Error("Ungültige Uhrzeit.");
    return {
      ...links(value), id: text(value.id, "ID", 100, true), title: text(value.title, "Aufgabe", 160, true),
      changedOn: date(value.changedOn ?? ""), changedAfter: text(value.changedAfter ?? "", "Sitzungsbezug", 100),
      phase: status(value.phase ?? HV.phase(value), HV.phases),
      dueRule: status(value.dueRule ?? "", HV.offsets),
      result: text(value.result ?? "", "Ergebnis", 10000),
      owner: text(value.owner, "Verantwortlich", 120), group: text(value.group, "Bereich", 80),
      time: value.time, due: date(value.due), status: status(value.status, TASK_STATUS),
      decision: value.decision, notes: text(value.notes, "Hinweise", 10000)
    };
  }

  const J = window.NAKA_JOURNAL;
  const TYPES = J.types;
  function people(values = []) {
    if (!Array.isArray(values) || values.length > 50) throw new Error("Ungültige Personenliste.");
    return [...new Set(values.map(name => text(name,"Person",180,true)))];
  }

  function excludedIds(ids = []) {
    if (!Array.isArray(ids) || ids.length > 5000) throw new Error("Ungültige Liste ausgeblendeter Aktivitäten.");
    return [...new Set(ids.map(id => text(id,"Aktivität",100,true)))];
  }

  function validateMeeting(value) {
    record(value);
    if (value.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time)) throw new Error("Ungültiger Sitzungsbeginn.");
    return {
      id: text(value.id, "ID", 100, true), title: text(value.title, "Titel", 160, true),
      date: date(value.date), location: text(value.location, "Ort", 200),
      sessionType: status(value.sessionType ?? (/working[ -]*session/i.test(value.title) ? "working" : "board"), TYPES),
      report: text(value.report ?? "", "Rückblick", 20000),
      workStatus: status(value.workStatus ?? (value.final ? "done" : "planned"),J.statuses),
      owner: text(value.owner ?? "", "Verantwortlich", 120), due: date(value.due ?? ""),
      changedOn: date(value.changedOn ?? ""), changedAfter: text(value.changedAfter ?? "", "Sitzungsbezug", 100),
      present: people(value.present), scribes: people(value.scribes),
      participants: text(value.participants, "Teilnehmende", 2000),
      notes: text(value.notes, "Hinweise", 20000), minutes: text(value.minutes, "Protokoll", 200000),
      skipHv: value.skipHv === true,
      planDays: status(value.planDays ?? "60",HV.windows),
      excluded: excludedIds(value.excluded),
      agenda: list(value.agenda ?? [], validatePoint, 2000),
      final: text(value.final ?? "", "Abgeschlossenes Protokoll", 200000),
      nextDate: date(value.nextDate ?? ""),
      time: text(value.time ?? "", "Beginn", 5),
      tasks: list(value.tasks, validateTask, 2000)
    };
  }

  function validateResolution(value) {
    record(value);
    return {
      id: text(value.id, "ID", 100, true), title: text(value.title, "Titel", 160, true),
      ...links(value), topic: text(value.topic, "Thema", 100), text: text(value.text, "Beschlusstext", 20000, true),
      reference: text(value.reference, "Referenz", 1000), date: date(value.date),
      status: status(value.status, RESOLUTION_STATUS), notes: text(value.notes, "Hinweise", 10000)
    };
  }

  function validate(value) {
    record(value);
    if (value.version !== 1) throw new Error("Nicht unterstützte Version der Verwaltungsdaten.");
    return HV.connect({ version: 1, roster: people(value.roster), agms: list(value.agms, validateMeeting, 500), meetings: list(value.meetings, validateMeeting, 1000), resolutions: list(value.resolutions, validateResolution) });
  }

  function createInitial() {
    const source = window.NAKA_MANAGEMENT_DATA;
    if (!source || !Array.isArray(source.agmTasks) || !source.agmTasks.length || !Array.isArray(source.resolutions) || !source.resolutions.length) {
      throw new Error("Die Verwaltungs-Vorlagen fehlen. Bitte management-data.js mit der App ablegen.");
    }
    return validate({
      version: 1,
      agms: [{
        id: "agm-regiebuch-source", title: "HV – Regiebuch (Vorlage)", date: "", location: "Bern (Vorlage – prüfen)",
        participants: "", minutes: "",
        notes: "Quelle: Regiebuch HV 2025.xlsx. Die Überschrift lautet „Regiebuch Hauptversammlung vom 25.05.2024 in Bern“. Das Blatt Wahlen reicht bis 2026. Datum deshalb nicht vorbelegt. Personen, Beträge, Jahre und Hinweise sind historische Vorlagenangaben und müssen angepasst werden. Beschlussmarkierungen bedeuten Abstimmungsbedarf, nicht einen gefassten Beschluss.",
        tasks: source.agmTasks
      }],
      resolutions: source.resolutions, meetings: []
    });
  }

  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function button(label, action, className = "button secondary", writable = true) {
    const node = el("button", className, label);
    node.type = "button";
    node.disabled = writable && !api.healthy();
    node.addEventListener("click", () => {
      if (writable && !api.healthy()) {
        api.showError("Bitte laufende Vorgänge abwarten oder die Fehlermeldung beachten.");
        return;
      }
      action();
    });
    return node;
  }

  function badge(label) {
    return el("span", "management-badge", label);
  }

  function displayDate(value) {
    return value ? value.split("-").reverse().join(".") : "Termin offen";
  }

  function details(label, content) {
    const node = el("details", "record-notes");
    node.append(el("summary", "", label), el("p", "preserve-lines", content));
    return node;
  }

  async function commit(next) {
    try {
      const validated = validate(next);
      if (!await api.save(validated)) {
        $("management-form-error").textContent = $("error").textContent;
        refresh();
        return false;
      }
      if (!flow?.dirty()) api.notify(api.cloud ? "Änderung im Team gespeichert." : "Änderung lokal gespeichert.");
      return true;
    } catch (error) {
      $("management-form-error").textContent = error.message;
      api.showError(`Änderung nicht übernommen: ${error.message}`);
      return false;
    }
  }

  function updateMeeting(kind, meeting) {
    const state = api.get();
    const exists = state[kind].some((item) => item.id === meeting.id);
    return commit({ ...state, [kind]: exists ? state[kind].map((item) => item.id === meeting.id ? meeting : item) : [...state[kind], meeting] });
  }

  // Native selects work with touch and keyboards, including in a modal dialog.
  // Store the name only. The role is for display and can change over time.
  function ownerSelect(value = "",showRole = false) {
    const select = el("select");
    select.add(new Option("Zuständigkeit offen",""));
    const names = new Set();
    for (const person of api.get()?.roster || []) {
      const name = person.split(" · ")[0].trim();
      if (!name || names.has(name) || name.length > 120) continue;
      names.add(name);
      const option = new Option(showRole ? person : name,name);
      option.title = person;
      select.add(option);
    }
    if (value && !names.has(value)) select.add(new Option(value,value));
    const custom = new Option("Andere Person oder Team …","__other__");
    select.add(custom);
    select.value = value;
    return {select,custom};
  }

  function responsibility({kind,m,t,a}) {
    const item = a || t || m;
    const {select,custom} = ownerSelect(item.owner);
    select.className = "flow-choice owner-select"+(item.owner ? "" : " hv-missing");
    select.setAttribute("aria-label","Verantwortlich: "+item.title);
    select.title = item.owner || "Verantwortlich auswählen";
    async function assign(value) {
      if (!api.healthy()) return false;
      if (a) return api.assignActivity(a.id,value);
      const source = api.get()[kind].find(x => x.id === m.id);
      if (!source) return false;
      if (!t || source.sessionType === "task") return updateMeeting(kind,{...source,owner:value});
      const tasks = source.tasks.map(job => job.id === t.id ? {...job,owner:value} : job);
      return updateMeeting(kind,{...source,tasks});
    }
    select.onchange = async () => {
      if (flow?.dirty() && !await flow.flush()) {
        select.value = item.owner;
        return;
      }
      if (custom.selected) {
        select.value = item.owner;
        openEditor("Verantwortlich · "+item.title,[["person","Person oder Team","text",120,true]],
          {person:item.owner},({person}) => assign(person.trim()));
        return;
      }
      select.disabled = true;
      try {
        if (!await assign(select.value)) select.value = item.owner;
      } finally { select.disabled = false; }
    };
    return select;
  }

  function ownerField(id,value = "") {
    const group = el("fieldset","owner-field");
    const label = el("label","","Verantwortlich");
    const {select,custom} = ownerSelect(value,true);
    select.id = id;
    label.append(select);
    const other = el("label","","Person oder Team");
    const input = el("input");
    input.id = id+"-other";
    input.type = "text";
    input.maxLength = 120;
    input.required = true;
    input.name = "owner";
    other.append(input);
    group.append(label,other);
    function sync() {
      const manual = custom.selected;
      select.name = manual ? "" : "owner";
      other.hidden = input.disabled = !manual;
      if (manual) input.focus();
    }
    select.onchange = sync;
    sync();
    return group;
  }

  function openEditor(title, fields, values, save) {
    $("management-form").reset();
    $("management-dialog-title").textContent = title;
    $("management-form-error").textContent = "";
    $("management-fields").replaceChildren();
    for (const [name, label, type, max, required, choices] of fields) {
      if (name === "owner") {
        $("management-fields").append(ownerField("management-owner",values.owner));
        continue;
      }
      const wrapper = el("label", type === "textarea" || name === "title" ? "wide" : "");
      wrapper.textContent = label;
      const control = el(type === "textarea" ? "textarea" : type === "select" ? "select" : "input");
      control.name = name;
      control.id = `management-${name}`;
      if (type !== "textarea" && type !== "select") control.type = type;
      if (type === "checkbox") {
        wrapper.classList.add("checkbox-label");
        control.checked = values[name] ?? false;
      } else {
        if (choices) for (const [value, caption] of Object.entries(choices)) control.append(new Option(caption, value));
        control.value = values[name] ?? "";
      }
      if (max) control.maxLength = max;
      if (required) control.required = true;
      if (type === "date") { control.min = "1900-01-01"; control.max = "2100-12-31"; }
      if (type === "textarea") control.rows = name === "minutes" ? 12 : 5;
      wrapper.append(control);
      $("management-fields").append(wrapper);
    }
    const roster = people([...(api.get().roster || []),...(values.present || []),...(values.scribes || [])]);
    const attendance = $("management-participants");
    if (attendance && roster.length) {
      const table = el("fieldset","attendance wide");
      table.append(el("legend","","Teilnahme und Protokollführung"));
      const head = el("div","attendance-row");
      head.append(el("strong","","Vorstand"),el("strong","","Anwesend"),el("strong","","Protokoll"));
      table.append(head);
      for (const person of roster) {
        const row = el("div","attendance-row");
        const [name,...roles] = person.split(" · ");
        const caption = el("span","",name);
        caption.append(el("small","",roles.join(" · ")));
        row.append(caption);
        for (const [key,label] of [["present","Anwesend"],["scribes","Protokoll"]]) {
          const check = el("input");
          check.type = "checkbox";
          check.name = key;
          check.value = person;
          check.checked = values[key]?.includes(person) || false;
          check.setAttribute("aria-label",label+" · "+name);
          const target = el("label");
          target.append(check);
          row.append(target);
        }
        table.append(row);
      }
      attendance.parentElement.before(table);
      attendance.parentElement.firstChild.textContent = "Weitere Teilnehmende / bisherige Angaben";
      attendance.rows = 2;
    }
    const type = $("management-sessionType");
    if (type) {
      const title = $("management-title"), day = $("management-date");
      const table = $("management-fields").querySelector(".attendance");
      const hint = el("p","category-hint wide");
      $("management-planDays").parentElement.after(hint);
      function show(name,visible) {
        const field = $("management-"+name);
        const group = field.closest(".owner-field");
        (group || field.parentElement).hidden = !visible;
        (group || field).disabled = !visible;
      }
      function adapt(change) {
        const board = type.value === "board", task = type.value === "task";
        if (change && (!title.value.trim() || Object.values(TYPES).includes(title.value))) title.value = task ? "" : TYPES[type.value];
        if (!board && !day.value && !values.id) day.value = J.today();
        day.required = !board;
        hint.textContent = board ? "Vorstandssitzungen haben Traktanden und ein Protokoll." : task ? "Die Aufgabe erscheint in den Pendenzen. Das Datum des Eintrags bestimmt das nächste Vorstandsprotokoll." :
          "Die Notiz und zugehörige Aufgaben erscheinen im nächsten Vorstandsprotokoll. Interne Hinweise bleiben hier.";
        day.parentElement.firstChild.textContent = board ? "Sitzungsdatum" : "Datum des Eintrags";
        title.placeholder = task ? "Was ist zu tun?" : "Thema";
        type.parentElement.classList.toggle("wide",!board);
        show("planDays",board);
        show("workStatus",!board);
        show("owner",!board);
        show("due",task);
        show("time",!task);
        show("location",board || ["working","exchange"].includes(type.value));
        show("participants",!task);
        show("report",!board);
        show("notes",board || Boolean(values.notes));
        if (table) {
          table.hidden = task;
          table.classList.toggle("no-minutes",!board);
          table.querySelector("legend").textContent = board ? "Teilnahme und Protokollführung" : "Beteiligte";
        }
        $("management-dialog-title").textContent = board ? (values.id ? "Sitzung bearbeiten" : "Sitzung planen")
          : (values.id ? "Eintrag bearbeiten" : "Eintrag erfassen");
      }
      type.onchange = () => adapt(true);
      adapt(false);
    }
    submitEditor = async () => {
      const formData = new FormData($("management-form"));
      const data = Object.fromEntries(formData);
      if (attendance && roster.length) {
        data.present = formData.getAll("present");
        data.scribes = formData.getAll("scribes");
      }
      for (const [name, , type] of fields) if (type === "checkbox") data[name] = $(`management-${name}`).checked;
      const submit = $("management-form").querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        if (await save(data)) $("management-dialog").close();
      } finally { submit.disabled = false; }
    };
    $("management-dialog").showModal();
    $("management-fields").querySelector("input,textarea,select").focus();
  }

  function editMeeting(kind, meeting = null, copy = null, initialType = "board") {
    const values = meeting || { planDays:"60", sessionType: initialType, workStatus:"planned", title: kind === "agms" ? "Nächste Hauptversammlung" : initialType === "task" ? "" : TYPES[initialType], date: "", location: "", participants: "", notes: "", minutes: "" };
    openEditor(kind === "agms" ? (meeting ? "HV bearbeiten" : "Hauptversammlung planen") : (meeting ? "Sitzung bearbeiten" : "Sitzung planen"), [
      ...(kind === "meetings" ? [["sessionType","Kategorie","select",null,true,TYPES],["planDays","Termine ab Sitzung automatisch aufnehmen","select",null,true,HV.windows]] : []),
      ["title", "Titel", "text", 160, true], ["date", kind === "agms" ? "HV-Datum" : "Datum (optional)", "date"],
      ["time", "Beginn", "time"], ["location", "Ort / Videokonferenz", "text", 200],
      ...(kind === "meetings" ? [
        ["workStatus","Stand","select",null,true,J.statuses],["owner","Verantwortlich","text",120],
        ["due","Frist (optional)","date"],["report","Notiz für den Vorstand · Was wurde gemacht oder geplant?","textarea",20000]
      ] : []),
      ["participants", "Teilnehmende", "textarea", 2000],
      ["notes", "Interne Hinweise", "textarea", 20000]
    ], values, async (data) => {
      const id = meeting?.id || crypto.randomUUID();
      const next = {
        minutes:"", location:"", participants:"", notes:"", ...meeting, ...data, id, tasks: meeting?.tasks || (copy ? copy.tasks.map((task) => ({ title:task.title, group:task.group, time:task.time, decision:task.decision,
          phase:task.phase, dueRule:task.dueRule, owner:HV.template(copy) ? "" : task.owner, notes:"",
          id: crypto.randomUUID(), due: "", status: "planned" })) : [])
      };
      if (kind === "agms" && !meeting && next.date && api.get().agms.some(h => h.date === next.date) &&
        !confirm("Für dieses Datum ist schon eine HV erfasst. Eine weitere anlegen?")) return false;
      if (kind === "agms" && meeting && next.date !== meeting.date) {
        const moving = next.tasks.filter(t => t.dueRule && t.status !== "done");
        if (moving.length && !confirm("Mit dem HV-Datum ändern sich "+moving.length+" verknüpfte Fristen. Feste Termine bleiben erhalten. Fortfahren?")) return false;
      }
      if (kind === "meetings") {
        if (meeting && meeting.sessionType !== next.sessionType &&
            (J.formal(meeting) || J.formal(next) || next.sessionType === "task" || meeting.sessionType === "task") &&
            (meeting.tasks.length || meeting.minutes || meeting.report || meeting.agenda.some(p => p.result || p.state !== "open") ||
             api.get().resolutions.some(r => r.meetingId === meeting.id))) {
          $("management-form-error").textContent = "Dieser Eintrag enthält bereits Ergebnisse oder Aufgaben. Bitte die bisherige Kategorie beibehalten oder einen neuen Eintrag anlegen.";
          return false;
        }
        if (!meeting || (J.formal(next) && !J.formal(meeting))) next.agenda = flow.defaults(next);
        if (!J.formal(next) && J.formal(meeting || next)) {
          if (meeting.agenda.length && !confirm("Die vorbereitete Traktandenliste entfernen und als einfachen Eintrag führen?")) return false;
          next.agenda = [];
        }
        if (next.sessionType === "task") {
          next.present = [];
          next.participants = "";
          next.time = "";
        }
        if (!J.formal(next)) next.scribes = [];
      }
      if (!await updateMeeting(kind, next)) return false;
      // A quick edit from the board recap or pending list must retain its calling view.
      if (!meeting || kind === "agms") selected[kind] = id;
      if (kind === "meetings" && (!meeting || (selected[kind] === id && meeting.sessionType !== next.sessionType))) flow.prepare(id);
      if (!meeting && kind === "agms") flow.openAgm(id);
      refresh();
      return true;
    });
  }

  function editTask(kind, meeting, task = null, point = null, seed = {}) {
    const hv = kind === "agms";
    if (!hv && meeting.sessionType === "task") return editMeeting("meetings",meeting);
    const short = !hv && !J.formal(meeting);
    const initial = task || {group:point?.title.slice(0,80) || (hv ? "Vorbereitung" : "Nachverfolgung"),
      phase:"before",status:"planned",...seed};
    openEditor(task ? "Aufgabe bearbeiten" : "Aufgabe hinzufügen", [
      ["title", "Aufgabe", "text", 160, true], ["group", short ? "Bereich" : "Bereich / Traktandum", "text", 80],
      ...(hv ? [["phase","Abschnitt","select",null,true,HV.phases]] : []),
      ["owner", "Verantwortlich", "text", 120],
      ...(hv ? [["dueRule","Frist ab HV-Datum","select",null,false,HV.offsets]] : []),
      ["due", "Frist (optional)", "date"],
      ...(short ? [] : [["time", "Uhrzeit im Ablauf (optional)", "time"],["decision", "Abstimmung / Beschluss erforderlich", "checkbox"]]),
      ["status", "Status", "select", null, true, TASK_STATUS],
      ["notes", hv ? "Interne Hinweise / Sprechtext" : "Ergebnis und nächste Schritte für das Protokoll", "textarea", 10000],
      ...(hv ? [["result","Ergebnis für das HV-Protokoll","textarea",10000]] : [])
    ], initial, (data) => {
      const current = api.get()[kind].find((item) => item.id === meeting.id);
      const next = { time:"",decision:false,...task, ...data, meetingId:seed.meetingId || task?.meetingId, pointId: point?.id || task?.pointId, id: task?.id || crypto.randomUUID() };
      return updateMeeting(kind, { ...current, tasks: task ? current.tasks.map((item) => item.id === task.id ? next : item) : [...current.tasks, next] });
    });
    if (hv) {
      const rule = $("management-dueRule"), due = $("management-due");
      const adjust = () => {
        due.readOnly = Boolean(rule.value);
        if (rule.value) due.value = HV.due(meeting.date,rule.value);
      };
      rule.onchange = adjust;
      if (!task || task.status !== "done") adjust();
    }
  }

  function editResolution(item = null, meeting = null, point = null, hv = null) {
    openEditor(item ? "Beschluss bearbeiten" : "Beschluss hinzufügen", [
      ["title", "Titel", "text", 160, true], ["topic", "Thema", "text", 100],
      ["reference", "Protokoll- / Quellenreferenz", "text", 1000], ["date", "Beschlussdatum (optional)", "date"],
      ["status", "Gültigkeit", "select", null, true, RESOLUTION_STATUS],
      ["text", "Beschlusstext", "textarea", 20000, true], ["notes", "Hinweise / ersetzt durch", "textarea", 10000]
    ], item || {status:"review",date:(meeting || hv)?.date,title:point?.title,
      topic:hv ? "Hauptversammlung" : "",reference: (meeting || hv) ? [(meeting || hv).title,displayDate((meeting || hv).date),point?.title].filter(Boolean).join(" · ") : ""}, (data) => {
      const state = api.get();
      const next = { ...item, ...data, meetingId: meeting?.id || item?.meetingId,
        agmId:hv?.id || item?.agmId, taskId:hv ? point?.id : item?.taskId, pointId:meeting ? point?.id : item?.pointId, id: item?.id || crypto.randomUUID() };
      return commit({ ...state, resolutions: item ? state.resolutions.map((entry) => entry.id === item.id ? next : entry) : [...state.resolutions, next] });
    });
  }

  function heading(panel, title, description, actions) {
    const header = el("header", "page-heading");
    const words = el("div");
    const h1 = el("h1", "", title);
    h1.tabIndex = -1;
    words.append(el("div", "eyebrow", "PLANUNG & ORGANISATION"), h1, el("p", "", description));
    const buttons = el("div", "management-actions");
    buttons.append(...actions);
    header.append(words, buttons);
    panel.append(header);
  }

  function filterControls(kind, choices, renderList) {
    const bar = el("div", "management-filters");
    const query = el("input");
    query.type = "search";
    query.placeholder = "Titel, Person oder Text suchen …";
    query.setAttribute("aria-label", `${kind === "resolutions" ? "Beschlüsse" : "Aufgaben"} suchen`);
    query.value = filters[kind].query;
    query.addEventListener("input", () => { filters[kind].query = query.value; renderList(); });
    const state = el("select");
    state.setAttribute("aria-label", kind === "resolutions" ? "Gültigkeit filtern" : "Aufgabenstatus filtern");
    state.append(new Option("Alle Status", ""), ...Object.entries(choices).map(([value, label]) => new Option(label, value)));
    state.value = filters[kind].status;
    state.addEventListener("change", () => { filters[kind].status = state.value; renderList(); });
    bar.append(query, state);
    return bar;
  }

  function matches(task, filter) {
    const query = filter.query.trim().toLocaleLowerCase("de");
    return (!filter.status || task.status === filter.status) &&
      (!query || `${task.title} ${task.owner} ${task.group} ${task.notes}`.toLocaleLowerCase("de").includes(query));
  }

  function taskTable(kind, meeting, container) {
    const tasks = meeting.tasks.filter((task) => matches(task, filters[kind]));
    container.replaceChildren();
    container.append(el("p", "record-count", `${tasks.length} von ${meeting.tasks.length} Aufgaben · ${meeting.tasks.filter((task) => task.status !== "done").length} offen`));
    if (!tasks.length) {
      container.append(el("p", "management-empty", "Keine Aufgaben vorhanden oder keine passenden Suchergebnisse."));
      return;
    }
    const scroll = el("div", "management-table-scroll");
    scroll.tabIndex = 0;
    scroll.setAttribute("aria-label", "Aufgaben, horizontal scrollbar");
    const table = el("table", "management-table");
    const thead = el("thead");
    const header = el("tr");
    for (const name of ["Aufgabe / Bereich", "Verantwortlich", "Uhrzeit / Frist", "Status", "Aktionen"]) header.append(el("th", "", name));
    thead.append(header);
    const tbody = el("tbody");
    for (const task of tasks) {
      const row = el("tr");
      const title = el("td");
      title.append(button(task.title, () => editTask(kind, meeting, task), "record-title"));
      const meta = el("div", "record-meta");
      if (task.group) meta.append(badge(task.group));
      if (task.decision) meta.append(badge("Beschluss erforderlich"));
      title.append(meta);
      if (task.notes) title.append(details("Hinweise / Ergebnis", task.notes));
      const timing = el("td", "preserve-lines", [task.time, task.due ? `Frist: ${displayDate(task.due)}` : ""].filter(Boolean).join("\n") || "–");
      const stateCell = el("td");
      const state = el("select");
      state.setAttribute("aria-label", `Status: ${task.title}`);
      state.append(...Object.entries(TASK_STATUS).map(([value, label]) => new Option(label, value)));
      state.value = task.status;
      state.disabled = !api.healthy();
      state.addEventListener("change", () => {
        const current = api.get()[kind].find((item) => item.id === meeting.id);
        updateMeeting(kind, { ...current, tasks: current.tasks.map((item) => item.id === task.id ? { ...item, status: state.value } : item) });
      });
      stateCell.append(state);
      const actions = el("td", "record-actions");
      actions.append(button("Bearbeiten", () => editTask(kind, meeting, task), "text-button"),
        button("Löschen", () => {
          if (!confirm(`Aufgabe „${task.title}“ löschen?`)) return;
          const current = api.get()[kind].find((item) => item.id === meeting.id);
          updateMeeting(kind, { ...current, tasks: current.tasks.filter((item) => item.id !== task.id) });
        }, "text-button danger"));
      const ownerCell = el("td");
      ownerCell.append(responsibility({kind,m:meeting,t:task}));
      row.append(title, ownerCell, timing, stateCell, actions);
      tbody.append(row);
    }
    table.append(thead, tbody);
    scroll.append(table);
    container.append(scroll);
  }

  function renderResolutions() {
    const panel = $("section-resolutions");
    panel.replaceChildren();
    heading(panel, "Beschlussliste", "Beschlüsse alphabetisch finden, prüfen und weiterführen.", [
      button("Beschluss hinzufügen", () => editResolution(), "button primary"),
      button("Drucken", () => window.print(), "button secondary", false)
    ]);
    panel.append(details("So nutzen Sie die Beschlussliste / Quellenhinweise", api.cloud
      ? "Beschlüsse hinzufügen oder vorhandene Einträge über ein privates Gesamtbackup importieren. Nach Thema, Text, Referenz oder Gültigkeit suchen. Historische Beschlüsse vor der Kennzeichnung als gültig prüfen und Nachfolgebeschlüsse in den Hinweisen vermerken. Das Register erzeugt keine Aktivitäten im Jahresplan."
      : "162 Text-Einträge aus „Beschlussliste alphabetisch aktuell hoch.docx“ wurden mit Originaltext und Referenz übernommen. Leere Überschriften setzen das vorherige Thema fort; Mehrfachnennungen bleiben erhalten. Alle importierten Beschlüsse stehen zunächst auf „Gültigkeit prüfen“: historische Texte können später ersetzt worden sein. Das Beschlussdatum bleibt offen, da Referenzcodes nicht eindeutig sind. Nach Prüfung Gültigkeit setzen und Änderungen bzw. Nachfolgebeschlüsse in den Hinweisen vermerken. Die Liste ist ein Register, keine Aufgabenliste; historische Newsletter-Beschlüsse erzeugen keine Newsletter-Aktivitäten im Jahresplan."));
    const records = api.get()?.resolutions || [];
    const container = el("div");
    container.id = "resolution-list";
    const filter = filters.resolutions;
    const draw = () => {
      const query = filter.query.trim().toLocaleLowerCase("de");
      const visible = records.filter((item) => (!filter.status || item.status === filter.status) && (!filter.topic || item.topic === filter.topic) &&
        (!query || `${item.title} ${item.topic} ${item.text} ${item.reference} ${item.notes}`.toLocaleLowerCase("de").includes(query)))
        .sort((a, b) => a.title.localeCompare(b.title, "de") || a.reference.localeCompare(b.reference, "de"));
      container.replaceChildren(el("p", "record-count", `${visible.length} von ${records.length} Beschlüssen · ${records.filter((item) => item.status === "review").length} zu prüfen`));
      if (!visible.length) container.append(el("p", "management-empty", "Keine Beschlüsse vorhanden oder keine passenden Suchergebnisse."));
      for (const item of visible) {
        const card = el("article", "management-card resolution-card");
        const header = el("div", "resolution-heading");
        const title = el("h2");
        title.append(button(item.title, () => editResolution(item), "record-title"));
        header.append(title, badge(RESOLUTION_STATUS[item.status]));
        card.append(header, el("p", "record-meta", [item.topic, item.reference, item.date ? displayDate(item.date) : "Datum nicht erfasst"].filter(Boolean).join(" · ")),
          el("p", "preserve-lines resolution-text", item.text));
        if (item.notes) card.append(details("Hinweise / Quelle", item.notes));
        const actions = el("div", "management-actions record-edit-actions");
        actions.append(button("Bearbeiten", () => editResolution(item), "text-button"), button("Löschen", () => {
          if (confirm(`Beschluss „${item.title}“ löschen?`)) commit({ ...api.get(), resolutions: api.get().resolutions.filter((entry) => entry.id !== item.id) });
        }, "text-button danger"));
        card.append(actions);
        container.append(card);
      }
    };
    const controls = filterControls("resolutions", RESOLUTION_STATUS, draw);
    const topic = el("select");
    topic.setAttribute("aria-label", "Beschlussthema filtern");
    const topics = [...new Set(records.map((item) => item.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));
    if (filter.topic && !topics.includes(filter.topic)) filter.topic = "";
    topic.append(new Option("Alle Themen", ""), ...topics.map((name) => new Option(name, name)));
    topic.value = filter.topic;
    topic.addEventListener("change", () => { filter.topic = topic.value; draw(); });
    controls.append(topic);
    panel.append(controls, container);
    draw();
  }

  function refresh() {
    if (!api || flow?.dirty()) return;
    if (!api.get()) {
      $("section-home").replaceChildren(el("h1","","Daten nicht verfügbar"),el("p","","Über Einstellungen & Sicherung ein Gesamtbackup laden."));
      return;
    }
    flow?.render(activeSection);


    if (activeSection === "resolutions") renderResolutions();
  }

  function init(controller) {
    api = controller;
    flow = window.createWorkflow({api, responsibility, el, button, heading, displayDate, selected, editMeeting, editTask, editResolution,
      updateMeeting, commit, openEditor, refresh, taskTable, TASK_STATUS});
    for (const item of document.querySelectorAll("[data-section]")) {
      item.addEventListener("click", async () => {
        if (flow.dirty() && !await flow.flush()) return;
        activeSection = item.dataset.section;
        for (const [section] of Object.entries(LABELS)) $(`section-${section}`).hidden = section !== activeSection;
        for (const link of document.querySelectorAll("[data-section]")) {
          const current = link.dataset.section === activeSection;
          link.classList.toggle("nav-active", current);
          if (current) link.setAttribute("aria-current", "page");
          else link.removeAttribute("aria-current");
        }
        $("current-section").textContent = LABELS[activeSection];
        const templates = $("add-templates");
        if (templates) templates.hidden = activeSection !== "yearplan" || api.cloud || !window.NAKA_TEMPLATE_ACTIVITIES?.length;
        refresh();
        const heading = $(`section-${activeSection}`).querySelector("h1");
        if (!heading) return;
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
        if (activeSection === "yearplan") requestAnimationFrame(api.onShowPlanner);
      });
    }
    document.querySelector('[data-section="home"]').click();
    api.renderPlan();
    $("management-form").addEventListener("submit", (event) => { event.preventDefault(); submitEditor(); });
    for (const id of ["management-close", "management-cancel"]) $(id).addEventListener("click", () => $("management-dialog").close());
  }

  window.NAKA_MANAGEMENT = { ownerField, planOwner: a => flow?.planOwner(a), validate, createInitial, init, refresh, dirty: () => flow?.dirty(), flush: () => flow.flush(), plan: (...args) => flow?.plan(...args), mark: a => flow.mark(a), openSource: a => flow.openSource(a) };
})();
