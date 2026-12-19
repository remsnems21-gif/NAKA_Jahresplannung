"""Offline smoke test. Run with Python Playwright and Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page()
    errors = []
    page.on("pageerror",lambda e: (print(e.stack),errors.append(e)))
    page.on("dialog",lambda d: d.accept())
    page.set_default_timeout(2500)
    # Serve only local files through Playwright. Emulate file mode on HTTP.
    from urllib.parse import urlsplit
    root = Path(__file__).resolve().parents[1]
    def route(r):
        path = (root / urlsplit(r.request.url).path.lstrip("/")).resolve()
        if root not in path.parents or not path.is_file():
            return r.fulfill(status=404,body="")
        if path.name == "cloud.js" and "/tests/" not in page.url:
            return r.fulfill(content_type="application/javascript",body=path.read_text().replace('location.protocol !== "file:"','false'))
        r.fulfill(path=path)
    page.route("**/*",route)
    page.goto("http://localhost/index.html")
    def click(label):
        page.get_by_role("button",name=label,exact=True).first.click()
    def submit():
        page.click('#management-form [type=submit]')
        page.wait_for_selector('#management-dialog',state='hidden')
    def data():
        return page.evaluate('JSON.parse(localStorage.getItem("naka-yearplan-v1"))')
    def nav(name):
        page.click('[data-section="'+name+'"]')
    print(page.title())
    click("Hauptversammlung planen")
    page.fill("#management-date","2030-07-01")
    submit()
    nav("home")
    click("+ HV-Aufgabe")
    page.fill("#management-title","Einladung verschicken")
    submit()
    click("Sitzung anlegen")
    page.fill("#management-date","2030-05-01")
    submit()
    page.get_by_text("4. Hauptversammlung vorbereiten",exact=True).click()
    click("Einladung verschicken")
    page.select_option("#management-owner","__other__")
    page.fill("#management-owner-other","Anna")
    submit()
    click("Zur Vorbereitung")
    click("Sitzung starten")
    page.fill(".flow-editor","Alle anwesend")
    page.wait_for_timeout(800)
    assert data()["management"]["meetings"][0]["agenda"][0]["result"] == "Alle anwesend"
    click("+ Aufgabe")
    page.fill("#management-title","Saal buchen")
    page.select_option("#management-owner","__other__")
    page.fill("#management-owner-other","Test")
    submit()
    click("+ Beschluss")
    page.fill("#management-text","Budget angenommen")
    submit()
    click("Nächsten Termin festlegen")
    page.fill("#management-nextDate","2030-06-01")
    submit()
    click("Weiter ✓")
    click("Vertagen")
    click("Vertagen")
    click("Zur Vorbereitung")
    click("Zum Protokoll")
    text=page.input_value(".flow-editor")
    assert "Budget angenommen" in text and "Saal buchen" in text
    page.fill(".flow-editor",text+"\nGeprüft")
    click("Protokoll abschliessen")
    page.wait_for_selector("text=Abgeschlossenes Protokoll")
    meetings=data()["management"]["meetings"]
    assert len(meetings)==2 and len([p for p in meetings[1]["agenda"] if p.get("originId")])==2
    assert len(meetings[1]["tasks"])==0
    with page.expect_download() as word:
        click("Word-Export (RTF)")
    rtf = word.value.path().read_text()
    assert r"Gepr\u252?ft" in rtf and "Budget angenommen" in rtf
    nav("tasks")
    page.fill('input[placeholder="Aufgabe oder Person suchen"]',"Anna")
    with page.expect_download() as csv:
        click("Auswahl als CSV")
    content = csv.value.path().read_text()
    assert "Einladung verschicken" in content and "Anna" in content and "Saal buchen" not in content
    page.fill('input[placeholder="Aufgabe oder Person suchen"]',"")
    click("Saal buchen")
    page.select_option("#management-status","done")
    submit()
    page.reload()
    assert data()["management"]["meetings"][0]["final"]==text+"\nGeprüft"
    nav("yearplan")
    click("Aktivität hinzufügen")
    page.fill("#activity-title","Sportfest")
    page.click('#activity-form [type=submit]')
    click("Terminliste")
    click("Ins Folgejahr kopieren")
    click("Für nächste Vorstandssitzung vormerken")
    click("Für nächste Vorstandssitzung vormerken")
    assert len(data()["activities"])==2
    assert len([p for p in data()["management"]["meetings"][1]["agenda"] if p.get("activityId")])==1
    for width in (1280,375):
        page.set_viewport_size({"width":width,"height":820})
        for section in ["home","board","tasks","resolutions","agm","yearplan"]:
            nav(section)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (section,width)
    old = data()
    old["management"]["roster"] = [f"Test {i} · Funktion {i}" for i in range(5)]
    m = old["management"]["meetings"][0]
    for key in ["agenda","nextDate","time","final","sessionType","present","scribes"]:
        m.pop(key)
    m["minutes"]="Früheres Protokoll"
    import json
    page.set_input_files("#import-file",{"name":"old.json","mimeType":"application/json","buffer":json.dumps(old).encode()})
    page.wait_for_function('JSON.parse(localStorage.getItem("naka-yearplan-v1")).management.meetings[0].minutes === "Früheres Protokoll"')
    nav("home")
    click("+ Sitzung planen")
    page.select_option("#management-sessionType","working")
    assert page.input_value("#management-title")=="Working Session"
    page.select_option("#management-owner","Test 3")
    page.fill("#management-title","Konzept")
    page.fill("#management-date","2030-05-20")
    assert page.locator('input[name=present]').count()==5
    assert page.locator('.attendance input:checked').count()==0
    assert page.evaluate('document.querySelector(".attendance").scrollWidth <= document.querySelector(".attendance").clientWidth')
    for i in [0,3]:
        page.locator('input[name=present]').nth(i).check()
    assert not page.locator('input[name=scribes]').first.is_visible()
    page.select_option("#management-workStatus","done")
    page.fill("#management-report","Erster Entwurf")
    submit()
    session=data()["management"]["meetings"][-1]
    assert session["sessionType"]=="working" and not session["agenda"]
    assert not page.get_by_text("Zum Protokoll",exact=True).count()
    page.reload()
    nav("board")
    page.select_option('[aria-label="Kategorie filtern"]',"working")
    click("Eintrag bearbeiten")
    assert page.input_value("#management-owner")=="Test 3"
    assert page.locator('input[name=present]:checked').count()==2
    submit()
    page.fill(".flow-editor","Konzept fertig")
    click("+ Aufgabe")
    page.fill("#management-title","Offerte besorgen")
    page.fill("#management-due","2030-06-20")
    submit()
    click("+ Eintrag")
    page.select_option("#management-sessionType","office")
    page.fill("#management-title","Mitgliederliste")
    page.fill("#management-date","2030-05-23")
    page.fill("#management-report","Adressen aktualisiert")
    submit()
    click("Als erledigt markieren")
    nav("tasks")
    click("+ Aufgabe")
    assert not page.is_visible(".attendance")
    page.fill("#management-title","Kontakt aufnehmen")
    page.fill("#management-date","2030-05-25")
    assert page.locator("#management-owner option").count()==7
    page.select_option("#management-owner","Test 2")
    page.fill("#management-due","2030-07-01")
    submit()
    nav("tasks")
    assert page.get_by_role("button",name="Kontakt aufnehmen",exact=True).count()==1
    person = '#section-tasks [aria-label="Verantwortlich: Kontakt aufnehmen"]'
    assert page.input_value(person)=="Test 2"
    scope='#section-tasks [aria-label="Aufgaben anzeigen"]'
    page.select_option(scope,"mine")
    page.select_option('[aria-label="Mein Name"]',"Test 1")
    click("Profil speichern")
    page.wait_for_selector(".naka-modal",state="detached")
    assert page.locator(person).count()==0
    page.select_option(scope,"all")
    assert page.input_value(person)=="Test 2"
    page.select_option(person,"__other__")
    page.fill("#management-person","Arbeitsgruppe")
    submit()
    assert page.input_value(person)=="Arbeitsgruppe"
    page.select_option(person,"Test 3")
    assert data()["management"]["meetings"][-1]["owner"]=="Test 3"
    page.fill('input[placeholder="Aufgabe oder Person suchen"]',"Test 4")
    assert page.locator("#section-tasks .flow-row:visible").count()==0
    page.fill('input[placeholder="Aufgabe oder Person suchen"]',"")
    nav("yearplan")
    click("Aktivität hinzufügen")
    page.fill("#activity-title","Ausflug")
    page.select_option("#activity-owner","Test 0")
    for field in ["start","end"]:
        page.fill("#activity-"+field,"2030-05-26")
    page.select_option("#activity-status","done")
    page.fill("#activity-report","Reise abgerechnet")
    page.click('#activity-form [type=submit]')
    assert data()["activities"][-1]["owner"]=="Test 0"
    assert page.is_visible("#plan-list")
    click("Jahresübersicht")
    timeline = '#activity-rows [aria-label="Verantwortlich: Ausflug"]'
    assert page.input_value(timeline)=="Test 0"
    page.select_option(timeline,"Test 2")
    assert data()["activities"][-1]["owner"]=="Test 2"
    click("Terminliste")
    page.select_option('#plan-list [aria-label="Verantwortlich: Ausflug"]',"Test 3")
    assert data()["activities"][-1]["owner"]=="Test 3"
    nav("board")
    follow=data()["management"]["meetings"][1]
    page.select_option('[aria-label="Sitzung auswählen"]',follow["id"])
    click("Zum Protokoll")
    recap=page.inner_text(".journal-report")
    for note in ["Working Session · Konzept","Test 0","Test 3","Konzept fertig","Offerte besorgen",
                 "Adressen aktualisiert","Kontakt aufnehmen","01.07.2030","Reise abgerechnet"]:
        assert note in recap, (note,recap)
    assert "Test 1" not in recap and "Test 4" not in recap
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.fill(".flow-editor","Freier Text")
    page.get_by_role("button",name="Aufgabe · Kontakt aufnehmen bearbeiten").click()
    page.select_option("#management-workStatus","done")
    page.fill("#management-report","Telefonat geführt")
    submit()
    assert "Telefonat geführt" in page.inner_text(".journal-report")
    assert page.input_value(".flow-editor")=="Freier Text"
    assert page.input_value('[aria-label="Sitzung auswählen"]')==follow["id"]
    with page.expect_download() as doc:
        click("Word-Export (RTF)")
    rtf=doc.value.path().read_text()
    assert "Freier Text" in rtf and rtf.count("Kontakt aufnehmen")==1 and "Konzept fertig" in rtf
    click("Protokoll abschliessen")
    page.wait_for_selector("text=Abgeschlossenes Protokoll")
    frozen=data()["management"]["meetings"][1]["final"]
    assert "Freier Text" in frozen and frozen.count("Konzept fertig")==1
    page.select_option('[aria-label="Sitzung auswählen"]',session["id"])
    page.fill(".flow-editor","Korrektur nach Abschluss")
    nav("tasks")
    assert data()["management"]["meetings"][1]["final"]==frozen
    assert not errors
    # Existing team with a separate template, a dated HV and already planned meetings.
    template = dict(old["management"]["agms"][0],id="agm-regiebuch-source",date="",title="Muster")
    template["tasks"]=[dict(template["tasks"][0],title="Alter Ablauf",id="source",group="Regiebuch",notes="Intern",phase="during")]
    h = dict(old["management"]["agms"][0],title="Hauptversammlung",tasks=[],date="2030-05-22")
    def meeting(key,kind):
        return dict(m,id=key,title=kind,date="2030-02-01",minutes="",agenda=[],sessionType=kind,tasks=[])
    def plan(key,name,year):
        start=str(year)+"-03-15"
        return dict(old["activities"][0],id=key,title=name,category="HV",start=start,end=start)
    old["management"].update(agms=[template,h],meetings=[meeting("board","board"),meeting("working","working")],resolutions=[])
    old["activities"]=[plan("older","Workshop organisieren",2029),plan("current","Einladung prüfen",2030)]
    page.set_input_files("#import-file",{"name":"hv.json","mimeType":"application/json","buffer":json.dumps(old).encode()})
    page.wait_for_function('JSON.parse(localStorage.getItem("naka-yearplan-v1")).activities[0].id === "older"')
    nav("tasks")
    assert page.locator("#section-tasks .flow-row").count()==1
    nav("agm")
    assert page.input_value('[aria-label="Hauptversammlung auswählen"]')==h['id']
    assert page.locator('#section-agm').get_by_text("Einladung prüfen",exact=True).is_visible()
    page.locator('.hv-suggestions > summary').click()
    for group,name in [("Vorbereitung","Jahresbericht vorbereiten"),("Regiebuch","Wahlen"),
                       ("Jahresplan 2029","Workshop organisieren"),("Vorlage","Alter Ablauf")]:
        page.locator(".hv-pack > summary").filter(has_text=group).first.click()
        page.get_by_role('checkbox',name=name,exact=True).check()
    click("Auswahl übernehmen (4)")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    def assembly():
        return data()["management"]["agms"][1]
    assert len(assembly()["tasks"])==4
    assert assembly()["tasks"][0]["due"]=="2030-03-27"
    page.select_option('#section-agm [aria-label="Verantwortlich: Einladung prüfen"]',"Test 2")
    assert data()["activities"][1]["owner"]=="Test 2"
    page.select_option('#section-agm [aria-label="Verantwortlich: Workshop organisieren"]',"Test 3")
    assert next(t for t in assembly()["tasks"] if t["title"]=="Workshop organisieren")["owner"]=="Test 3"
    assert assembly()["tasks"][-1]["notes"]==assembly()["tasks"][-1]["owner"]==""
    board,work=data()["management"]["meetings"]
    assert len(board["agenda"])==1 and not work["agenda"]
    click("Workshop organisieren")
    page.fill("#management-due","2030-05-02")
    submit()
    click("HV bearbeiten")
    page.fill("#management-date","2030-05-29")
    submit()
    assert assembly()["tasks"][0]["due"]=="2030-04-03"
    assert next(t for t in assembly()["tasks"] if t["title"]=="Workshop organisieren")["due"]=="2030-05-02"
    click("Im Jahresplan")
    assert page.input_value("#year")=="2030"
    assert len(data()["activities"])==2
    click("Jahresbericht vorbereiten")
    page.select_option("#management-owner","Test 0")
    submit()
    nav("tasks")
    assert page.locator("#section-tasks .flow-row").count()==3
    assert page.input_value('#section-tasks [aria-label="Verantwortlich: Jahresbericht vorbereiten"]')=="Test 0"
    click("Einladung prüfen")
    assert page.input_value("#activity-owner")=="Test 2"
    page.select_option("#activity-owner","")
    page.select_option("#activity-status","done")
    page.click('#activity-form [type=submit]')
    assert data()["activities"][1]["owner"]==""
    assert page.locator("#section-tasks .flow-row").count()==2
    nav("agm")
    click("Regiebuch · 2")
    page.locator(".hv-point").filter(has_text="Wahlen").get_by_text("Beschluss erfassen").click()
    page.fill("#management-text","Wahl bestätigt")
    submit()
    click("Protokoll")
    assert "Wahl bestätigt" in page.locator(".hv-paper").inner_text()
    assert "Intern" not in page.locator(".hv-paper").inner_text()
    click("Abschliessen")
    frozen=assembly()["final"]
    nav("resolutions")
    assert "Wahl bestätigt" in page.locator("#section-resolutions").inner_text()
    nav("tasks")
    click("Workshop organisieren")
    page.select_option("#management-status","done")
    submit()
    assert assembly()["final"]==frozen
    nav("yearplan")
    click("Aktivität hinzufügen")
    page.fill("#activity-title","Neue Aktivität")
    page.fill("#activity-start","2030-03-01")
    page.fill("#activity-end","2030-03-03")
    page.click('#activity-form [type=submit]')
    def automatic():
        board,working=data()["management"]["meetings"]
        assert not working["agenda"]
        return [x for x in board["agenda"] if x.get("autoPlan")]
    assert [x["title"] for x in automatic()]==["Neue Aktivität"]
    click("Neue Aktivität")
    page.fill("#activity-title","Aktualisierter Termin")
    page.click('#activity-form [type=submit]')
    assert [x["title"] for x in automatic()]==["Aktualisierter Termin"]
    nav("board")
    page.select_option('[aria-label="Sitzung auswählen"]',"board")
    page.locator('#section-board .flow-row').filter(has_text="Aktualisierter Termin").get_by_text("Entfernen").click()
    assert not automatic()
    page.reload()
    nav("board")
    page.select_option('[aria-label="Sitzung auswählen"]',"board")
    assert page.locator('#section-board .flow-card').first.get_by_text("Aktualisierter Termin").count()==0
    nav("yearplan")
    page.fill("#year","2030")
    page.press("#year","Tab")
    click("Kalender verbinden")
    page.select_option('[aria-label="Exportjahr"]',"2030")
    with page.expect_download() as download:
        click("Jahr als ICS")
    calendar=download.value.path().read_text()
    assert "Aktualisierter Termin" in calendar and "BEGIN:VCALENDAR" in calendar
    click("Schliessen")
    before=len(data()["activities"])
    click("Jahr übernehmen")
    click("Übernahme bestätigen")
    assert len(data()["activities"])>before
    assert data()["activities"][-1]["provisional"]
    page.fill("#year","2030")
    page.press("#year","Tab")
    click("Jahr übernehmen")
    assert "0 neue Aktivitäten" in page.inner_text(".naka-modal")
    click("Schliessen")
    assert not errors
    print("HV links, deadline shifts, template isolation, minutes and resolutions passed")
    page.goto("http://localhost/tests/cloud.html")
    page.wait_for_selector('#results[data-result="passed"]')
    print(page.locator('#results').inner_text().splitlines()[-1])
    browser.close()
