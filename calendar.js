// Shared by the offline application and the authenticated calendar service.
globalThis.NakaCalendar = (() => {
  const today = () => new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Zurich"});
  const add = (day,n) => new Date(Date.parse(day+"T00:00Z")+86400000*n).toISOString().slice(0,10);
  function urgency(t,day=today()) {
    if(t.status==="done") return "done";
    if(!t.due) return "none";
    return t.due<day ? "late" : t.due<=add(day,7) ? "soon" : "future";
  }
  function events({activities,management}) {
    const out=activities.map(a=>({id:"plan-"+a.id,kind:"plan",title:a.title,start:a.start,end:a.end,owner:a.owner,status:a.status}));
    for(const group of ["meetings","agms"]) for(const m of management[group]){
      const hv=group==="agms", task=m.sessionType==="task";
      if(hv && !m.date && m.id==="agm-regiebuch-source") continue;
      const start=task?m.due:m.date;
      if(start) out.push({id:group+"-"+m.id,kind:task?"tasks":hv?"agms":"meetings",start,end:start,
        title:m.title,owner:m.owner,time:task?"":m.time,status:m.workStatus});
      for(const t of m.tasks) {
        if(!t.due || (hv && (t.phase || (t.group==="Regiebuch"?"during":"before"))==="during")) continue;
        out.push({id:group+"-"+m.id+"-"+t.id,kind:"tasks",title:t.title,start:t.due,end:t.due,owner:t.owner,status:t.status});
      }
    }
    return out.sort((a,b)=>a.start.localeCompare(b.start));
  }
  const escape=s=>String(s).replace(/\\/g,"\\\\").replace(/\r\n?|\n/g,"\\n").replace(/[;,]/g,"\\$&");
  const compact=d=>d.replaceAll("-","");
  function fold(line){
    let bytes=0,result="";
    for(const char of line){
      const n=new TextEncoder().encode(char).length;
      if(bytes+n>75){ result+="\r\n "; bytes=1; }
      result+=char; bytes+=n;
    }
    return result;
  }
  function ics(rows){
    const stamp=new Date().toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//NAKA//Jahresplanung//DE","CALSCALE:GREGORIAN"];
    for(const e of rows){
      lines.push("BEGIN:VEVENT","UID:"+encodeURIComponent(e.id)+"@naka.ch","DTSTAMP:"+stamp,"SUMMARY:"+escape(e.title));
      if(e.time){
        const local=new Date(e.start+"T"+e.time+":00Z");
        // Resolve the offset at the event, including Swiss daylight saving changes.
        const fmt=new Intl.DateTimeFormat("en",{timeZone:"Europe/Zurich",timeZoneName:"shortOffset"});
        const offset=instant=>Number(fmt.formatToParts(instant).find(p=>p.type==="timeZoneName").value.slice(3))*3600000;
        const midnight=Date.parse(e.start+"T00:00Z");
        const first=+local-offset(midnight);
        const instant=first+offset(first)===+local ? first : +local-offset(midnight+43200000);
        lines.push("DTSTART:"+new Date(instant).toISOString().replace(/[-:]/g,"").split(".")[0]+"Z");
      } else lines.push("DTSTART;VALUE=DATE:"+compact(e.start),"DTEND;VALUE=DATE:"+compact(add(e.end,1)));
      lines.push("END:VEVENT");
    }
    return lines.map(fold).join("\r\n")+"\r\nEND:VCALENDAR\r\n";
  }
  return {events,ics,today,urgency,add};
})();
