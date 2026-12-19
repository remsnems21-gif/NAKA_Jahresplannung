# NAKA Planung & Organisation

Two modes are available in version **2026.12.19.2**:

- **Offline:** Open the root `index.html` directly as a local file in Edge, Chrome or Firefox. No installation, server, account or internet connection is required. Keep the original local catalogs with the app.
- **Shared website:** Build and publish the clean `dist` frontend. Supabase provides email/password login and a private shared database. Internet access is required; team data and login tokens are kept in memory, not browser storage. Reloading requires signing in again.

See [Supabase and GitHub Pages setup](#supabase-and-github-pages-setup) before publishing. Do not publish the workspace root or the internal source documents.

The German interface includes **Übersicht**, **Jahresplanung**, **Sitzungen**, **Pendenzen**, **Beschlüsse** and **Hauptversammlung**. Keep index.html, styles.css, app.js, journal.js, hv.js, workflow.js, calendar.js, management.js and cloud.js together. Optional private catalogs template-activities.js and management-data.js are excluded from the web build. Without them a new offline workspace starts empty.

**Before upgrading**, export a Gesamtbackup from the existing app and close older tabs for all team members. Legacy v1 backups are accepted. Older software would discard new fields on save. The shared database still uses the existing version 1 payload and revision checks. The team calendar and preferences require the additional migration described below.

The annual planner follows the structure of `Vorlage/Plandiagramm Jahresplanung.xls`: activity, responsible person, yearly timeline and the four planning types (Fixpunkt, Handlungsphase, ungefährer Termin, laufend).

## Activities from the templates

With the private catalogs on first launch, the app adds 36 template entries for the current year, preserving any existing activities:

- 28 annual-planning entries from the latest sheet, `2015-2016`. Earlier versions are not duplicated. Separate recurring dates and colored phases remain separate entries; section headings and "see separate diagram" references are not activities.
- 8 training-control activities.

The catalog contains only blue fixed dates and green action phases. Full-year, purple **Laufend** and yellow **Ungefährer Termin** entries were removed previously. All 84 remaining newsletter-related entries have now also been removed: 68 detailed newsletter tasks and 16 newsletter/newsflash preparation, translation and dispatch phases from annual planning. The original workbook files remain unchanged.

App version **2026.12.19.2** retains the existing one-time planner updates. Cleanup revision 2 removes newsletter/newsflash entries identified by their title, area or original generated newsletter ID, including renamed imported tasks. Unrelated personal activities, retained edits, deletions and import history remain intact. The earlier purple/yellow/full-year cleanup runs only when upgrading a plan older than revision 1, so deliberate edits made after that update are preserved. Cleanup history is included in backups; old backups receive the appropriate updates with a removal count shown before confirmation.

For another selected year, choose **Vorlagen hinzufügen**. Each year is imported only once: reloading or pressing the button again does not restore deleted entries or overwrite edits. This import history is included in backups.

Month and day are transferred to the target year; cross-year ranges keep their year offset. Month-end ranges adapt to leap years. All entries initially have status **Geplant**.

**Review provisional dates before use.** Some retained action phases still have approximate week/month ranges or conflicting source dates. These entries are marked **Termin prüfen**; uncheck **Termin vorläufig – prüfen** in the editor after confirming their dates. This small yellow review badge is a warning, not a yellow activity bar. Undated January–December placeholders are no longer included.

Historical example dates embedded in the fair-days title and multiline flyer instructions are omitted from the activity title.

## Use

The app includes a short, collapsible **So nutzen Sie die Jahresplanung** guide explaining the scope, editing, date review and backups.

- Add an activity with a title, optional area and responsible person, dates, planning type and status.
- Edit by clicking its title, timeline marker or pencil. Delete with the trash icon and confirm.
- A fixed date is a single day; other types support date ranges, including across years.
- All four planning types remain available for your own manually created activities; the bundled templates now use only fixed dates and action phases.
- Select a year (1900–2100), switch between months and calendar weeks, and filter by search, area or status. Summary counts always describe the whole selected year.
- The view remains January–December, not a rolling 12-month period. On opening/reopening the page, changing the year/time scale or resizing the window, the timeline automatically brings the current calendar month into view using your device's date. If all months fit, they remain visible together. The current month is highlighted in the current year. **Aktueller Monat** returns to the current month and year; searching or editing does not reset a manually scrolled view.
- Use the print button for the currently selected year and filters. Choose landscape orientation if your browser overrides the print layout.

## Hauptversammlung

With the optional private catalog, first launch adds an editable **HV – Regiebuch (Vorlage)** record from `Vorlage/Regiebuch HV 2025.xlsx`, without changing the annual planner:

- 37 agenda/runbook points, preserving titles, responsible people, explicit times, speaking notes and the seven original decision-required markers.
- 14 material checklist items above the source's **früher** divider. Old packing marks are retained as notes, not treated as completed tasks or assigned owners.
- Six election-review tasks for the people above **Austritte**, with their source roles and election history in the notes. Former members and the historical material list are not imported as new tasks.

**The filename and contents disagree:** the heading says **25.05.2024 in Bern**, while the filename says 2025 and election planning extends to 2026. The meeting date is therefore left unset. Names, dues, years and speaking notes are historical source information, not verified current facts. All tasks start open. A decision-required marker is not a recorded vote or outcome.

Die undatierte historische Vorlage bleibt im Auswahlmenü. Sie erzeugt keine Pendenzen. Beim Öffnen wird die nächste HV angezeigt. In der **Planungshilfe** zuerst die gewünschten Punkte markieren und dann die Auswahl übernehmen. Vorgeschlagene Fristen sind frei änderbare Planungshilfen. Vorjahresaktivitäten aus dem Bereich HV liefern nur Titel. Aus Vorlagen werden keine alten Personenzuordnungen, Fristen, Abstimmungsergebnisse oder internen Notizen importiert.

**Vorbereitung** und **Nachbereitung** verwenden dieselben Aufgaben wie die Pendenzenliste. Offene Aufgaben mit relativer Frist folgen dem HV-Datum. Fest eingetragene Daten und erledigte Aufgaben bleiben beim Verschieben unverändert. Im Jahresplan erscheinen Sitzungen, HV und Aufgaben mit Frist direkt aus der Quelle. Bestehende Jahresplanaktivitäten im Bereich HV oder Hauptversammlung sind bei genau einer datierten HV in ihrem Startjahr mit ihr verknüpft. Bei mehreren HV im selben Jahr bleiben sie im Jahresplan.

Im **Regiebuch** lassen sich Ergebnisse und Beschlüsse je Traktandum erfassen. Ablaufpunkte zählen nicht als offene Aufgaben. Das HV-Protokoll folgt den Ergebnissen, Beschlüssen und offenen Aufgaben. Interne Hinweise werden nicht in den Text eingebaut. Ein manuell gespeicherter Entwurf bleibt bestehen, bis er neu erstellt wird. Ein abgeschlossenes Protokoll bleibt als Text erhalten. Mit **Nächste HV aus dieser Planung** werden Titel, Bereiche, Rollen im Ablauf, Uhrzeiten, relative Regeln und Verantwortliche der echten HV kopiert. Prüft sie vor dem Einsatz. Es werden keine Ergebnisse und festen Termine übernommen.

## Beschlussliste

The app imports **162 non-empty text entries** from `Vorlage/Beschlussliste alphabetisch aktuell hoch.docx`, including original paragraph text and source references. Empty separator rows and heading-only rows are not decisions. Blank headings continue the previous heading; parenthesized subheadings inherit the preceding topic. These inferred labels and original headings/row numbers are recorded in the notes. Alphabetical cross-references and duplicate mentions remain separate records.

All imported decisions initially say **Gültigkeit prüfen**. The app does not infer that a historical decision is still valid, detect repeals automatically, or decode ambiguous reference codes into dates. After reviewing the source and later decisions, edit the status to **Gültig**, **Ersetzt** or **Aufgehoben**, enter a date if known and record successor references in the notes.

Search full text/references/notes, filter by topic or validity, and add, edit or delete decisions. Historical newsletter decisions remain part of this source register; they do not create newsletter activities in the annual plan.

## Vorstandssitzungen

Unter **Übersicht → + Sitzung planen** wird eine Vorstandssitzung mit Traktanden und Protokoll angelegt. Die Übersicht erinnert an vergangene Vorstandssitzungen, deren Protokoll noch offen ist. Vor dem Abschluss muss ein Datum gesetzt sein.

Eine Person führt durch die Traktanden und erfasst Ergebnisse, Aufgaben und Beschlüsse. Bei **Vertagen** wird der Punkt in die nächste Vorstandssitzung übernommen. Ein festgelegter Folgetermin wird beim Abschluss angelegt, sofern er noch fehlt. Nach dem Schreiben auf die Speicheranzeige achten. Bei einem Konflikt den ungesicherten Text vor dem Neuladen kopieren.

### Zwischen den Vorstandssitzungen

- Unter **+ Eintrag** eine Working Session, ein kleines Treffen, Sekretariatsarbeit oder eine weitere Aktivität erfassen. Datum, Beteiligte, Stand und eine kurze Notiz genügen. Zugehörige Aufgaben lassen sich direkt ergänzen. Es gibt keine Traktanden und keinen eigenen Protokollabschluss. Ergebnisse älterer Working Sessions bleiben erhalten.
- Unter **Pendenzen → + Aufgabe** eine einzelne Aufgabe anlegen. Das Datum des Eintrags bestimmt den Rückblick. Die Frist steuert die Pendenzenliste und den Jahreskalender.
- In der **Jahresplanung** bei einer Aktivität das Ergebnis für den Vorstand festhalten. Beim Kopieren ins Folgejahr beginnt die neue Planung ohne das Vorjahresergebnis.

### Zuständigkeit auswählen

Unter **Verantwortlich** stehen die Mitglieder aus der geschützten Vorstandsliste zur Auswahl. Das gilt auch für die direkte Zuweisung im Jahresplan, in den Pendenzen, bei Sitzungsaufgaben und in der HV-Planung. Bei verknüpften Einträgen speichert die App die Änderung an der Quelle. **Andere Person oder Team …** lässt eigene Angaben zu. **Zuständigkeit offen** löscht die Zuweisung.

Die Farbpalette der Oberfläche basiert auf der [NAKA-Farbvorlage](https://www.naka.ch/themes/iaka.ch/CI_naka.css). Die Farben sind lokal hinterlegt. Es werden keine Ressourcen von der Vereinsseite geladen.

### Automatischer Rückblick

**Protokoll mit Rückblick** zeigt die Einträge nach der letzten datierten Vorstandssitzung bis und mit der gewählten Sitzung. Eine Working Session unterbricht diesen Zeitraum nicht. Bei zwei Terminen am selben Tag zählt die Uhrzeit. Ohne Uhrzeit werden Tätigkeiten der Sitzung an diesem Tag zugeordnet. Ist die nächste Vorstandssitzung noch offen, genügt es, ihren Termin später festzulegen.

Auch erledigte Aufgaben, neue oder aktualisierte Pendenzen, verknüpfte HV-Aufgaben und Termine aus der Jahresplanung erscheinen im Rückblick. Beim ersten Vorstandsprotokoll beginnt der Rückblick für Jahresplantermine mit dem Jahresanfang. Die App führt keine Historie aller Zwischenstände. Sie zeigt den aktuellen Stand der Einträge. Mit **Bearbeiten** lässt sich die Quelle direkt korrigieren. Interne Hinweise aus den Sitzungsdetails und dem HV-Regiebuch werden nicht übernommen.

Der Rückblick aktualisiert sich getrennt vom frei bearbeitbaren Protokollentwurf. Ausdruck, Word-Export und Abschluss führen beide Teile zusammen. **Neu erstellen** ersetzt den manuellen Entwurf. Abgeschlossene Protokolle bleiben unverändert. Nachträge zu einem abgeschlossenen Zeitraum erscheinen im nächsten Rückblick.

### Jahresplanung und Anwesenheit

Bei noch nicht bearbeiteten Vorstandssitzungen wird der nächste HV-Termin als Traktandum verknüpft. Offene Jahresplanaktivitäten im gewählten Zeitraum werden automatisch ergänzt, auch wenn sie nach der Sitzungsvorbereitung eingetragen wurden. Die Voreinstellung beträgt 60 Tage ab Sitzung. **Nur manuell** schaltet die automatische Übernahme der Jahresplanaktivitäten aus. Entfernte Traktanden bleiben als Vorschläge verfügbar.

Unter **Sitzung bearbeiten** die Anwesenden und die Protokollführung getrennt auswählen. Weitere Personen können als Text ergänzt werden. Nach Änderungen einen bereits bearbeiteten Protokollentwurf prüfen. Die Personenauswahl ist keine Zugriffsbeschränkung. Die Liste stammt aus dem geschützten Arbeitsbereich (management.roster), gehört zum privaten Gesamtbackup und darf nicht in den öffentlichen Quellcode gelangen.

### Sitzungsunterlagen ablegen

Die nächste HV erscheint auf der Übersicht und als Traktandum neuer Vorstandssitzungen. Bei bereits geplanten Sitzungen lässt sie sich über Vorschläge aufnehmen. Aufgaben aus der HV behalten ihre ursprüngliche Zuordnung.

Unter **Zum Protokoll** den Text prüfen und als bearbeitbare RTF-Datei für Word exportieren. Abgeschlossene Protokolle verwenden den eingefrorenen Text. Unter **Pendenzen** zuerst Status und Suchbegriff wählen, dann **Auswahl als CSV** verwenden. Dateien werden lokal heruntergeladen und können in der bestehenden Vereinsablage abgelegt werden. Die Exporte ersetzen kein Gesamtbackup.

### Tests

Run `node tests/journal.js` to check date boundaries, rescheduling and corrections. Run `python tests/workflow.py` with Chromium and Python Playwright installed. It uses synthetic data and local routes, then runs the mock connector suite.

## Saving and backups

**Offline mode:** Changes are saved automatically in this browser's local storage. Keep using the same browser and file location: moving the app, private browsing or deleting browser data can make saved data unavailable. Offline tabs do not synchronize automatically; avoid editing in multiple tabs at the same time.

The VS Code preview and Microsoft Edge have separate saved plans. Open `C:\Code\NAKA Jahresplanung\index.html` in Edge and reload with **Ctrl+F5** to load the updated app. The version is shown below the planner; its scripts and stylesheet have versioned URLs to avoid stale cached assets. The one-time cleanup applies in Edge too, but personal activity changes still do not synchronize between browsers: use backup export/import to transfer them.

**Export backups regularly.** **Gesamtbackup exportieren** includes all records, all years, minutes, linked tasks, source notes and import history, regardless of the visible filters. Offline data is saved together under the existing `naka-yearplan-v1` browser-storage key. In team mode it is saved together in Supabase instead. A failed write does not apply the attempted change.

Loading a validated new backup replaces all records after confirmation. **Older planner-only version-1 backups replace only the annual activities and leave the three management areas intact.** Older backups without provisional flags or import history remain supported. Invalid management data, duplicate IDs, invalid calendar dates, unknown statuses and unsupported versions reject the entire import before anything is changed. Files are limited to 5 MB. Corrupt local data blocks edits until a valid backup is restored; it is not silently overwritten.

The bundled catalogs are snapshots, not live Excel/Word imports. Excel/Word import/export, file attachments, and simultaneous text editing are not included. Minutes are editable plain text; use the area's print button to print the visible information and expand notes beforehand if needed.

The offline version uses no network services. The shared version contacts only the configured Supabase project; no external JavaScript libraries or fonts are loaded.

## Supabase and GitHub Pages setup

### 1. Protect and initialize the database

In the Supabase project dashboard:

1. Open **SQL Editor**, paste [supabase/setup.sql](supabase/setup.sql), and run it. It creates a single shared workspace and an approved-user list. It can be rerun without replacing existing team data.
2. Under **Authentication**, disable **Allow new users to sign up**. Keep the email/password provider enabled. Configure a minimum password length of 12 or more.
3. Use **Authentication > Users** to invite your 4-5 colleagues, including yourself. For reliable invitations and password recovery to arbitrary email addresses, configure a custom SMTP provider: Supabase's default email service has delivery restrictions and low limits. Alternatively, create confirmed users with individual temporary passwords in the dashboard and distribute them privately. Never share passwords or secret/service-role keys in source code or chat.
4. After creating/inviting each account, approve it using its email in the SQL Editor:

   ```sql
   insert into public.naka_members (user_id)
   select id from auth.users where lower(email) = lower('REPLACE_WITH_APPROVED_EMAIL')
   on conflict (user_id) do nothing;
   ```

   The command must report one inserted row (or the user must already be a member). Creating an Auth account alone does **not** give access. Repeat for each approved user. An administrator can remove access with:

   ```sql
   delete from public.naka_members
   where user_id in (
     select id from auth.users where lower(email) = lower('REPLACE_WITH_REMOVED_EMAIL')
   );
   ```

The public browser key is deliberately present in [supabase-config.js](supabase-config.js). It is not a secret and does not grant data access by itself. Database row-level security grants read/write access only to approved authenticated users. Users cannot approve themselves, insert/delete the workspace or change its identity. All approved team members have equal editing and backup/import privileges; this version has no read-only role.

Never disable RLS or add public read/write policies to make a connection error disappear.

### 2. Build and publish the frontend

Keep the GitHub repository private if your plan supports GitHub Pages for private repositories. A private repository does **not** make a normal Pages website private: its frontend is public; the data is protected by Supabase. If Pages is unavailable for your private repository, the same built folder can be deployed to another static host.

Run in PowerShell:

```powershell
.\build-web.ps1
```

The build produces exactly ten files under `dist`: HTML, stylesheet, application scripts, Supabase's public configuration and `.nojekyll`. It never copies `Vorlage`, `management-data.js`, `template-activities.js`, backups or source records. It can safely overwrite a previous build; if unexpected files exist in `dist`, it stops for inspection without deleting them. The `.gitignore` also excludes internal catalogs, source documents, backups and generated output.

Publish using the included [.github/workflows/pages.yml](.github/workflows/pages.yml). After pushing the tracked source files to `main`, set **Repository Settings > Pages > Source** to **GitHub Actions**, then run the workflow or push again. It builds and uploads **only `dist`**. Do not select deployment from the repository root.

Expected project URL:

```text
https://remsnems21-gif.github.io/NAKA_Jahresplannung/
```

Use the URL actually shown by GitHub Pages if it differs.

### 3. Configure authentication redirects

In **Supabase > Authentication > URL Configuration**, set the Site URL to the exact published URL above and add that same URL to the redirect allowlist. Include the trailing slash. Do this **before** sending invitations. Avoid wildcard redirect URLs.

Invitations and password-recovery links open the app's password form. The app removes tokens from the URL, verifies them with Supabase, and keeps tokens only in memory. An invalid/expired invite must be resent by the administrator. The login form does not offer public registration.

### 4. Import the association information privately

1. In your existing offline app, export a **Gesamtbackup**. Keep that file private.
2. Open the published app, sign in with an approved account, and choose **Backup laden**.
3. Confirm replacement of the shared workspace. The approved team then sees the same six areas.

The web version starts empty on purpose. It never silently uploads browser-local records or includes historical source documents in publicly downloadable assets.

### Shared editing and failures

The app checks for team updates every 20 seconds while the page is visible and no editor is open. **Teamdaten neu laden** refreshes immediately after closing an editor. Every write includes a revision condition, enforced together with a database trigger; an older view cannot overwrite a newer save. This is optimistic conflict detection, not simultaneous collaborative text editing.

If a colleague saves first, your save is rejected and the editor stays open. Copy your unsaved text, close the dialog, reload team data, then reapply the change. There is no automatic merge. A lost network response may mean a write reached the server even though confirmation failed: reload and inspect before retrying.

Team mode never falls back to local saving. Offline, permission, session and quota failures are shown explicitly. Membership removal prevents future reads/writes; information already viewed or exported cannot be recalled remotely. After reload or sign-out, authentication is required again. Supabase Free projects may pause after inactivity; unpause them in the dashboard if needed.

### Validation

Open [tests/cloud.html](tests/cloud.html) directly in a modern browser for synthetic cloud-connector tests. The test mocks every request and sends no credentials or records to Supabase. Live deployment still requires the SQL rules, approved accounts, redirect settings and an authenticated end-to-end check in your project.

## NAKA 2.0 – Profil, Kalender und Erinnerungen

Unter **Übersicht → Kalender verbinden** den eigenen Namen wählen. Die Ansicht «Meine Aufgaben» verwendet exakt diese Zuständigkeit. Im Offline-Modus gilt die Auswahl bis zum Neuladen. Alle Teammitglieder haben weiter Zugriff auf die gemeinsame Planung.

ICS-Dateien sind Momentaufnahmen. Für Aktualisierungen den persönlichen Link als Internetkalender in Outlook, in Google Kalender unter «Weitere Kalender → Per URL» oder in Apple Kalender unter «Neues Kalenderabonnement» hinzufügen. Die Anbieter bestimmen den Aktualisierungsrhythmus. Der Link gibt Zugriff auf die ausgewählten Titel und Termine aller Jahre. Privat halten und bei Verlust widerrufen. Ein neuer Link ersetzt den bisherigen. Bereits importierte Daten können im Kalender verbleiben.

«Jahr übernehmen» kopiert Aktivitäten mit Start im ausgewählten Jahr. Gleiche Titel, Zeiträume, Bereiche und Verantwortliche werden übersprungen. Der 29. Februar wird bei Bedarf zum 28. Februar. Sitzungen, Protokolle und Pendenzen werden nicht dupliziert.

### Einrichtung für neue Teaminstallationen

1. Nach setup.sql die einmalige Migration supabase/naka2.sql ausführen. Bei einer anderen Projekt-ID die URL im Cron-Auftrag, die Webkonfiguration und die CSP anpassen. Der private Snapshot enthält die Planungsdaten vor der Migration. Die persönlichen Einstellungen und Abo-Schlüssel sind vom exportierbaren Gesamtbackup getrennt.
2. Die Edge Function naka-calendar mit index.js und der gemeinsamen calendar.js bereitstellen. Bei einem flachen Upload den relativen Import auf ./calendar.js ändern. JWT-Prüfung nur für diese Funktion deaktivieren. Sie prüft selbst den geheimen Abo-Schlüssel bzw. den Cron-Header. Keine Service-Schlüssel in die Web-App übernehmen.
3. Für den optionalen Versand im Supabase Vault resend_api_key und naka_sender (verifizierte Resend-Absenderadresse) hinterlegen. Mitglieder aktivieren den Versand einzeln im Profil. Der Cron-Auftrag läuft um 07:00 UTC mit einem zweiten Versuch um 07:30 UTC. Ohne beide Einstellungen ruht der Versand. Eine Sammelmail enthält offene eigene Aufgaben und Aktivitäten 7 und 1 Tag vor Frist sowie 1 Tag danach. Fehler in den Edge-Function-Logs und den pg_net-Antworten prüfen.
4. Vor der Veröffentlichung node tests/calendar.js, node tests/journal.js und python tests/workflow.py ausführen. Nur das von build-web.ps1 erstellte dist veröffentlichen.
