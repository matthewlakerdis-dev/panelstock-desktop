# PanelStock desktop

**User Access → Bulk upload** imports up to 100 users from a CSV UTF-8 file. Download the template, fill in display name plus optional username, email, phone, title, location, roles and Web/App/Site access, then review before creating accounts. Separate multiple existing role names with a semicolon; blank role values use normal default task access, and blank app values allow access. Existing usernames are skipped, and duplicate usernames or invalid rows must be corrected. Uploaded users are standard accounts awaiting PIN setup through **Send invite**. Partial uploads show per-row results, support a status check before retrying remaining users, and provide a CSV results download.

In **Work → Site Orders**, **Active orders PDF** downloads a fresh branded report
of all current active orders, grouped by project and order number. It includes
orders ready for dispatch and excludes dispatched/cancelled orders, independently
of the selected list tab, search or grouping. Order details, delivery dates,
contacts, notes and ordered item quantities are included; permitted admin notes
follow their existing visibility rules. Dates use Brisbane time. The report is
available to users with Site Orders view access. Deploy the companion Worker
report API before publishing this control.

**Active orders PDF** opens a filter dialog for All active orders/My orders,
Project, Order type, active Status and Delivery schedule. Optional From/To dates
apply to Date ordered, Requested delivery or Scheduled delivery, inclusively in
Brisbane time. All selected filters are combined. The PDF retains compact layout
A and prints the filters used, including when no orders match. Reset restores all
active orders, and the screen's order-list filters stay unchanged. Download uses
fresh server data; deploy the companion Worker filter support before this UI.

Desktop browser interface for the same inventory used by `matthewlakerdis-dev/panelstock`.

**Work → Purchase Requests** is the native Lennox request form, request history,
verified Nexvia PO status and confirmation-email status. It uses existing
PanelStock sessions and dedicated default-off purchase-request permissions.
Deploy the companion Worker request API before publishing this frontend. The
Synology adapter and setup instructions are in the backend repository's
[`integrations/nexvia/WEB-REQUESTS.md`](https://github.com/matthewlakerdis-dev/panelstock/blob/main/integrations/nexvia/WEB-REQUESTS.md).
The browser never connects directly to the NAS. Suppliers, services, COS and tax
choices load automatically before project selection, including when their saved
snapshot has expired. Only Extent of Work depends on the selected project.
Choice freshness uses server time and elapsed browser time, so an inaccurate
device clock does not block newly verified menus or extend their expiry.
Saved Extent of Work lists preload for current projects and stay selectable
while Nexvia verifies current choices. Submission still requires the fresh
project catalog; a project with no saved list needs its first Nexvia read.
PDFs are saved for review; no-PDF creation checks the selected EOW's native
allocation before submitting to Nexvia.

This release must ship together with the mobile app and the new Cloudflare Worker. It replaces the shared backend credential with individual sessions, persists immutable stock/activity batches before sending, rejects conflicting edits without dropping pending work, excludes voided dispatches from jobs, and removes the 800-entry history cap.

The authoritative Worker implementation, full integration tests, and deployment/rollback checklist are in the mobile repository under `worker/` and `RELEASE.md`. Do not merge this frontend into a live deployment independently of that release.

The mobile repository README also documents the active Site Orders app, XLSX-to-PDF converter, CNC tracker and Daily Schedule TV display that share the production Worker.

The standalone Lennox Facades attendance station is hosted at [web.panelstockhq.com/sign-in/](https://web.panelstockhq.com/sign-in/), with administration at [web.panelstockhq.com/sign-in/manage](https://web.panelstockhq.com/sign-in/manage). These static pages use the production Worker for attendance and administrator sessions. The production Pages build copies `sign-in/` alongside the inventory app; GitHub Pages adds a trailing slash to the administration URL.

The attendance pages are compiled from `worker/src/attendance-page.js` by `worker/scripts/build-attendance-compatible.mjs` in the mobile repository. With the repositories checked out beside each other, run `node ../panelstock/worker/scripts/build-attendance.mjs --output-directory ./sign-in` from this repository. Regenerate and publish both HTML entry points and the Home Screen icon together when changing that interface. The generated pages use ES5 scripts and hashed CSP, keep the API fixed to the production Worker, and preserve its administrator and kiosk token authentication.

On iOS 10.3.4, open the live sign-in page in Safari and choose **Share → Add to Home Screen**. Open **Lennox Sign In** and connect using an existing administrator username and PIN if setup appears. This replaces the prior station link, as stated before connecting. Only station access is retained; the temporary administrator session is logged out. Visitors and contractors require full name, company and person visiting. Employees require full name and person visiting, with optional phone/email and no company field. Required labels have red asterisks and reason for visit is removed. Install this live page for real attendance; an older **Lennox Test** icon keeps opening the separate demo environment.

The sign-in station starts with **Sign in** or **Sign out**. Arrivals select Visitor, Contractor or Employee before the details screen. Visitors acknowledge host-provided safety instructions and answer workshop access plus conditional PPE questions. Contractors acknowledge site safety instructions from their Lennox Facades contact and answer workshop/work-area access plus conditional PPE questions. No PPE records the answer and prompts them to speak to their host or contact before entering the area or starting work. Sign out opens the full on-site roster. Completed and idle forms reset to the action choice, clearing safety answers. Administrators can review answers in the register and CSV; older records remain **Not collected**. The administrator sidebar has a **Sign-in register** link directly beneath **Safety**, opening the management page in a new tab.

Visitors and contractors also answer required Yes/No questions about emergency procedures and the assembly point, permitted areas, and hazard/incident contacts. Contractors carrying out work additionally answer whether they have completed the required induction and discussed today's work, hazards and controls with their Lennox Facades contact. No answers save with a follow-up reminder before entry/work; sign-in records attendance without approving work or verifying induction. The register and CSV preserve the answers, distinguish **Not collected** from **Not applicable**, and keep them off the public sign-out list.

`panelstock-client.js` must remain identical in both repositories. Node 22+ is required for `npm test`; tests inspect the embedded scripts and job filtering without accessing production.

One editing tab per app origin is allowed. Pending changes remain tied to the user who created them. Conflicts require review; no automatic overwrite is performed. Existing open sessions can queue offline changes, but login verification after a reload requires a connection. Device storage failures stop editing and offer export; unsaved work must be reconciled before discarding it.

## Standard operating procedures

[Open the approved SOP (PDF)](PanelStock_SOP.pdf). Both apps use the same user-supplied document. Replace this PDF in both repositories together; do not regenerate it from the retired SOP builders. The app download remains under Settings.

Site Orders require Villa for new Gate orders, or Location with separate optional Notes for Panels. Saved drafts retain these fields. Gate progress uses Drawn and total order area (m²), required when completing Drawn. Fabricated/QA and Ready for dispatch continue to update from QA.

Site Order forms use the same Order details, Site contact, Requested delivery and Notes sections for every type. Gate Villa and Panel Location appear within Order details; Notes is optional for all types. Older note text is restored into the common editor, with distinct historical text retained separately when both saved note fields contain content.

## 50 × 30 mm offcut stickers

Offcut label printing is restricted to signed-in administrators. The shared CNC tracker does not offer printing, and its former label URL returns 404 even with a valid share token. In the app CNC Tracker, admins use **Print offcut labels** beside an order or sheet to reprint its retained pieces. Each physical offcut gets one 50 × 30 mm label, including equal-sized pieces, without duplicating labels for panels sharing a sheet. Group printing includes records hidden by search or status filters. Completed sheets use their saved offcut details; historical completions without saved offcut dimensions cannot be reprinted. Printing does not complete a cut or add stock.

Retaining offcuts in CNC scheduling opens the label preview for admins after the schedule is saved locally; the system print dialog does not open automatically. Each retained physical piece gets one 50 × 30 mm sticker; multiple panels on the same sheet do not duplicate its labels. The sticker has three large, centred fields: dimensions, thickness and material, then colour/finish. Proposed pieces remain outside SOH until the operator confirms the completed cut. Matching offcuts continue to share their existing stock line and SKU.

Use **Print offcut labels** in the CNC tracker to reprint the currently filtered pending work. In SOH, use the offcut's **Manage → Print offcut label** action, or its stock-detail print action. Workshop profile offcuts are supported too. Each manual print defaults to one physical piece.

For a **NIIMBOT B1 connected to Windows by USB**, install the model-compatible Windows software/driver from the [NIIMBOT download centre](https://www.niimbot.com/us/downloadCenter), then select the B1 in the browser/system print dialog if it is available. Set paper to **50 mm wide × 30 mm high**, **100% / Actual size**, zero margins, and browser headers/footers off. Print one test sticker to check alignment before a batch.

The preview provides **Download 50 × 30 mm PDF**. It generates one exact-size PDF page per label without using the phone's print dialog or its A4 default. Import that PDF into printing software that supports PDF and select matching 50 × 30 mm label media at actual size. **Print from browser** remains available for installed label printer drivers; the website cannot override a printer's available paper sizes. If your installed NIIMBOT software accepts images rather than PDFs, convert each PDF page to a high-contrast image and import it at the original label size. Printing uses the installed print driver or this file hand-off. `offcut-labels.js` is shared verbatim by the desktop and mobile apps.

Ungrouped Site Order list headings show order number, project, order type and location/Villa, separated by hyphens. Older Panel locations remain available; Notes are not used as locations for non-panel orders. Grouped headings show order number, order type and location/Villa, with the project shown once in the group heading.

Web Site Order dispatch and Production Tracker dispatch links load the saved Dispatch settings: the first vehicle and eligible default driver are preselected, with other saved choices and external transport/driver entries available. Opening a Site Order rechecks current readiness and settings. Refreshing an open form preserves edited delivery details; uncertain retries retain the dispatch ID. Panel loads continue through their production, coating and QA checks.

The web dispatch address prefills from the Site Order's saved project address. Tracker panel-load dispatch uses the selected load's site address, falling back to the order's project address. Missing addresses remain blank and required; the destination stays editable and survives a status refresh. Release the matching Worker address-summary change before this frontend.

View order includes Admin notes for admins and the order requester. Admins add notes without editing the submitted order; requesters see a read-only list with author and Brisbane timestamp. Notes use a separate, retry-safe API and remain separate from the order's submitted Notes, PDF and Excel. Release the matching Worker/Site notification-and-notes API before this frontend.


Excel Production Tracker links for Open PDF, Action and Schedule delivery first try an existing signed-in PanelStock web tab. A free tab displays the requested PDF or action without navigating away from an unfinished order form. An existing tracker dialog is left alone; when no free tab responds, the link opens normally in its new tab. The handoff confirms that a reused tab has come to the front before opening the action. If focus is blocked, or an older tab cannot confirm focus, the action opens in the tab launched by Excel using the saved sign-in. Closing the temporary relay is best effort. The temporary relay never loads the session client or syncs drafts/outboxes. PDF previews use the existing short-lived, single-use PDF ticket; no credentials or PDF tickets are broadcast between tabs.

New order choices replace Gate with Bin Gate and Buggy Gate. Both use the existing Gate production workflow and require Villa plus Colour: Spruce or Norwegian Beech. The field starts blank, persists with drafts, and is also required when correcting a mistaken Panel order into a Gate. The server appends one uppercase colour suffix to every item and safely replaces a previous selection. Existing Gate production and receipt edit locks continue to apply. Release the companion Worker/Site colour change before this form update.

Historical orders labelled Gate retain their type and production/QA links. The generic Gate choice is hidden in new-order and correction selectors; older saved/queued Gate requests stay compatible. No existing order is guessed into a new subtype.

Gate Progress appears under Work for users with Site Orders view access. New component-based gates are configured and monitored there; existing gates with recorded QA retain the Site Orders production form. Dispatch remains in the normal Dispatch page, and signed full-order receipt updates component delivery progress.


Site Order Location is available for every non-Gate order type. Panels, Fabrication and Fibre Cement require it when creating or saving an order, including order-type corrections; other types may leave it blank. Gates continue to use required Villa and Colour. Location and Notes stay separate, and older order records are not rewritten. Incomplete drafts remain supported.

Expanded Site Orders put their action toolbar above Items, aligned to the right. The duplicate Created caption is removed; Date ordered remains in the summary. Add schedule entry opens the existing schedule editor for permitted schedulers, preselecting the current active project and order using fresh schedule data and saved schedule hours. It leaves the assignee blank, respects general/CNC permissions, and preserves the order list position and expansion when cancelled or saved. Stale, cancelled, dispatched or unavailable-project orders must be reviewed before scheduling. Release the matching Worker/Site Location rules first.


Admins configure independent minimum Site Order lead times in working days (Monday–Friday), from 0 to 365 days. Web: Orders → Order settings → Minimum order lead times. Site app: Settings → Minimum order lead times. Counting starts the day after submission using Brisbane dates and skips weekends. Each unconfigured/new type starts at 0 (no minimum); production settings are not populated by deployment. Public holidays are counted as weekdays.

The selected type shows the earliest requested delivery date and disables earlier calendar dates. New submissions, including offline/draft submissions and older clients, are checked again by the Worker against the current settings. Successful request retries remain idempotent. Existing requested dates are retained during unrelated edits, status changes, delivery scheduling and dedicated administrator type corrections; changing a date or type through the normal order editor must meet the current rule. Lead time settings use an admin-only audited save and reject stale settings. No existing orders are migrated.

Expanded order Status and Apply controls now share the top-right toolbar with View order, scheduling, editing and exports. The controls wrap together at smaller widths. Release the companion Worker/Site lead-time API before this web update.


Each Site Order has a Production plan. The planning rows are Order stock, Drawn / Toolpath, CNC, Fabrication, Powder coating and Site delivery. Drawn / Toolpath, CNC and Fabrication each have their own planned date for panel orders. Powder coating uses a send date and a read-only pickup date calculated five working days later (Monday–Friday; the send day is excluded). Production rows support N/A, an optional responsible person and notes. Stock delivery, Final QA and Ready for dispatch are not planning rows.

Fabrication orders use Order, Fabrication and Schedule delivery. Powder coating is optional and defaults off; enabling it adds send and pickup dates using the configured working-day turnaround. Disabling it removes its scheduled activities and preserves the fabrication date. The order list and Schedule use the same applicable stages.

Site Orders lists check for changes every five seconds while visible and on return to the app. Background reads preserve scroll position and expanded web rows, skip unchanged lists, pause during edits/saves, and ignore stale replies after account changes or navigation. They do not reload the page.


Admins and users with Site Orders view plus Manage schedule access can edit production dates. Order viewers can read plans; dispatched/cancelled orders are read-only. Site delivery reuses the existing confirmed delivery date/time and remains admin-only. Changing that date and saving its plan commit together through the existing delivery workflow and notifications. Plan-only changes do not change actual production, QA, dispatch, requested dates, order items, attachments, PDFs or tracker columns.

Saved dates appear as linked Production plans milestones above the existing web Schedule bookings, using its date range and person filters. Clicking a milestone opens the same plan. Milestones are derived from the saved plan and order, with stable IDs; editing dates or choosing N/A updates them without creating person/vehicle bookings. Closed/deleted orders stop contributing milestones. Existing bookings and public TV schedule behavior are preserved.

The plan editor retains edits on save errors and conflicts, offers an explicit reload, and freezes editing after an uncertain response so retry checks the same save. It restores focus and keeps the order expanded when closing or saving. Its timeline warns when planned production extends past the requested/confirmed delivery target. Release the companion Worker API first.

**Work → Site Orders → Materials to order** is shared by administrators and users
with both View site orders and Manage site orders access. Every order created
through the Worker after this release joins automatically, across all order
types. Existing orders and drafts are not enrolled. Managers tick each item
Ordered or choose Not required; all items accounted for moves the order to
Completed, where decisions can be reopened. Search, project filtering, quantities,
request/scheduled delivery dates and server-recorded user/time remain visible.
Changes are saved to the shared server, with conflict checks and identical retries
for uncertain responses. Item quantity/description or project/type/location changes
require affected materials to be checked again. This checklist does not create a
purchase order or change production/dispatch status. Deploy the companion Worker
materials API before publishing this interface.

In **Site Orders → View**, submitted **Panels** orders have an **Add PDFs** action
for everyone who can view the order, including another team member's order. Choose
one or more PDFs, then **Upload attachments**. Existing requester/manager file and
camera controls remain available with their previous permissions. PDFs follow the
existing per-file/order limits and appended order-sheet/email flow; uploading does
not edit order items or production progress. Deploy the companion Worker PDF-only
permission and follow-up-email support before publishing this control.


**Work → Panel Progress** opens a native page beside Gate Progress under existing
View site orders access. Project, order/location, CNC sheet and panel rows share
current drawing, production, QA, coating, dispatch and signed delivery progress.
Expand/collapse, search and active/delivered filters retain their state during
five-second background updates. Details show QA evidence only to QA users;
Panel QA overview PDFs retain the existing administrator restriction. Order
managers can update Drawn using the existing conflict-checked save. CNC, QA and
Dispatch links use the normal application navigation and their existing permissions.

The Worker serves the scoped client at `/panel-progress/client.js` and requires
sign-in for `/panel-progress/orders`. This page introduces no separate production
register. Release the companion Worker first; published checks verify the exact
native page and available client without creating or changing production records.
