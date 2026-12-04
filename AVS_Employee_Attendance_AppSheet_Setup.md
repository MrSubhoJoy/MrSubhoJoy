# AVS Employee Attendance — Build Guide

**System:** Employee Attendance + Field Bike Odometer Tracking
**Database:** Google Sheets → **https://docs.google.com/spreadsheets/d/1xCTMpftj6RYByV8XwyFr0K3NzBZ-CsqsbVJuFTkPr3w/edit**
**Front-end:** Google AppSheet (build stage: Step 1 — data layer is live)
**Config tracker tab:** `AppSheet_Setup` (inside the sheet, 48 rows, step-numbered)

---

## STEP 1 — Sheets database (DONE — please verify)

9 tabs, exact names, exact headers. Frozen header rows on Employees, Attendance, BikeReading.

| # | Tab | Columns | Seed data |
|---|-----|---------|-----------|
| 1 | Employees | 11 | 3 sample rows (delete before go-live) |
| 2 | Attendance | 14 | empty |
| 3 | BikeReading | 17 | empty |
| 4 | LeaveRequests | 10 | empty |
| 5 | Holidays | 6 | 5 Jharkhand/National holidays 2026 |
| 6 | Districts | 4 | Ranchi, Dhanbad, Bokaro, Pakur, Giridih |
| 7 | Admins | 6 | AVS_JH_011 · SHUBH BIJAY BAURI · mrsubhojoy@gmail.com · Active · Main Admin |
| 8 | Settings | 3 | 19 keys (work hours, WhatsApp mode, KM alert limit…) |
| 9 | AppSheet_Setup | 7 | 48 numbered configuration rows |

**Verify this before we continue:**
1. Open the link — do you see all 9 tabs in the order above?
2. Employees / Attendance / BikeReading headers match the brief column-for-column?
3. Are the two placeholder values **09:00 / 18:00** correct work hours, and is **DATE-first (YYYY-MM-DD)** formatting OK for you, or do you want DD/MM/YYYY?
4. Should I keep the 3 sample employees (useful for testing) or clear them now?

---

## STEP 2 — Connect AppSheet (tables, keys, formulas)

**2.1 Create the app:** AppSheet → *Create → App → Start with existing data* → choose the `AVS Employee Attendance` spreadsheet → App name `AVS Employee Attendance` → category *Custom*.

**2.2 Table types** (Data → Tables → pick each table → *Type*):
`Districts`, `Employees`, `Attendance`, `BikeReading`, `LeaveRequests`, `Holidays` = **native tables**.
`Admins` and `Settings` = **read-only** (Updates: `READ_ONLY`).
`AppSheet_Setup` = **READ_ONLY + hide** (it is documentation only).

**2.3 Keys and labels**

| Table | Key | Label |
|---|---|---|
| Employees | `EmployeeID` | `EmployeeName` |
| Attendance | `AttendanceID` | auto |
| BikeReading | `ReadingID` | auto |
| Districts | `DistrictID` | `DistrictName` |
| LeaveRequests | `LeaveRequestID` | auto |
| Holidays | `HolidayID` | `HolidayName` |
| Admins | `AdminID` | `AdminName` |

**2.4 Refs:** `Employees[District] → Districts`. `Attendance[EmployeeID] → Employees`.
`BikeReading[EmployeeID] → Employees` **plus** Valid If checking the bike flag (see 2.7).
`LeaveRequests[EmployeeID] → Employees`.

**2.5 Auto fields**

```
Attendance[AttendanceID]      Initial value: UNIQUEID()            Editable OFF
Attendance[AttendanceDate]    Initial value: TODAY()
Attendance[MarkedByEmail]     Initial value: USEREMAIL()           Editable OFF, Show OFF
Attendance[EntryTimestamp]    Initial value: NOW()                 Editable OFF, Show OFF
BikeReading[ReadingID]        Initial value: UNIQUEID()
BikeReading[ReadingDate]      Initial value: TODAY()
BikeReading[MarkedByEmail]    Initial value: USEREMAIL()           Editable OFF
BikeReading[EntryTimestamp]   Initial value: NOW()                 Editable OFF
BikeReading[ApprovalStatus]   Initial value: "Pending"
```

**2.6 Virtual column (Attendance)** — type `Text`

```
DistrictName   App formula:  [EmployeeID].[District].[DistrictName]
```

**2.7 Core formulas (verbatim from your spec, plus the guards)**

Total distance (Attendance **and** BikeReading, Type Decimal, 2 dp, Editable OFF):

```
IF(ISNOTBLANK([EveningMeterReading]), ROUND([EveningMeterReading] - [MorningMeterReading], 2), 0)
```

Duplicate attendance (Attendance → EmployeeID → Data Validity → Valid If):

```
COUNT(SELECT(Attendance[AttendanceID],
  AND([EmployeeID] = [_THIS],
      [AttendanceDate] = [_THISROW].[AttendanceDate],
      [AttendanceID] <> [_THISROW].[AttendanceID]))) = 0
```

Duplicate bike reading (BikeReading → EmployeeID → Valid If):

```
COUNT(SELECT(BikeReading[ReadingID],
  AND([EmployeeID] = [_THIS],
      [ReadingDate] = [_THISROW].[ReadingDate],
      [ReadingID] <> [_THISROW].[ReadingID]))) = 0
```

Slices (Data → Slices):

```
Present Today   Attendance   AND([AttendanceDate] = TODAY(), [AttendanceStatus] = "Present")
Absent Today    Attendance   AND([AttendanceDate] = TODAY(), [AttendanceStatus] = "Absent")
Ride Not Closed BikeReading  AND(ISNOTBLANK([MorningMeterReading]), ISBLANK([EveningMeterReading]))
```

**2.8 Six corrections to apply (your spec has real defects here)**

| # | Issue in the brief | Fix |
|---|---|---|
| 1 | `ENCODEURL(CONCATENATE("… \n …"))` — the literal `\n` does not produce a line break in AppSheet and is not URL-encoded | Wrap the message, then `SUBSTITUTE(ENCODEURL(msg), "%7C", "%0A")` using a `\|` placeholder. Working expressions are in `AppSheet_Setup` rows 6.1 / 6.2 |
| 2 | `BikeReading[EveningGPS]` with `Initial value HERE()` — initial values only fire on **row creation** | Nothing will stamp evening GPS at night closing. Add action **Stamp Evening GPS** = *Data: set columns* `EveningGPS = HERE()`, show it in the closing view |
| 3 | Duplicate guard excludes `[_THISROW].[AttendanceID]` | Safe only because the key is Text + `UNIQUEID()`. If you ever switch to a Number key it silently blocks the first save — keep the key Text |
| 4 | `BikeReading` accepts any employee | Add `Employees[HasCompanyBike] = "Yes"` to the BikeReading ref's Valid If, otherwise non-riders can log meter readings |
| 5 | No guard that evening ≥ morning | `OR(ISBLANK([EveningMeterReading]), [EveningMeterReading] >= [MorningMeterReading])` — blocks refunded kilometers |
| 6 | `AVS_JH_XXX` format only described | AppSheet has **no REGEXMATCH**. Use `AND(LEN([EmployeeID]) = 10, LEFT([EmployeeID], 7) = "AVS_JH_", ISNUMBER(NUMBER(RIGHT([EmployeeID], 3))))` |

---

## STEP 3 — Views, dashboard, WhatsApp, security

**3.1 Mark Attendance** — Form, source `Attendance`, position First.
Visible order: `AttendanceDate, EmployeeID, AttendanceStatus, EntryMode, MorningMeterReading, MorningMeterPhoto, ReasonOrNote`.
`Show? = OFF` on `AttendanceID, MarkedByEmail, EntryTimestamp, TotalDistance, PhotoProof`.

**3.2 Bike Log** — Form + Table, source `BikeReading`, position Menu.
Morning: `ReadingDate, EmployeeID, BikeNumber, MorningMeterReading, MorningMeterPhoto, PurposeOrRoute`.
Night closing: second **Form view on the `Ride Not Closed` slice**, columns `EveningMeterReading, EveningMeterPhoto, Notes` + the *Stamp Evening GPS* action. Rider opens the saved row, enters the closing reading, `TotalDistance` recalculates on save.

**3.3 Admin Dashboard** — Dashboard view, position First, 4 panels:
`Attendance History` (Table, `AttendanceDate DESC`) · `Present Today` (Table on slice) · `Absent Today` (Table on slice) · `District Attendance` (Chart → Column, **Chart columns** `AttendanceStatus`, **Group by** `DistrictName`, aggregate `COUNT`).
Format rules on `AttendanceStatus`: Present = green, Absent = red, Approved Leave = orange, Half Day = amber, Sunday Duty = blue, Holiday Duty = teal.

**3.4 WhatsApp actions** — Behavior → *External: go to a website*, on both tables, attached to **Form Saved** and shown as prominent buttons in Detail views. Condition to fire: `ISNOTBLANK([EmployeeID])`. Recommend also gating on `ISNOTBLANK([EveningMeterReading])` so a report is shared once at night, not twice.

Delivery limits worth knowing:
- `https://wa.me/?text=` opens the **share picker** — the user still taps the group. No API can post into a group automatically.
- To pre-address one person: `https://wa.me/91XXXXXXXXXX?text=…` (needs a `ContactNumber` column — I can add one).
- Images are **never** sent by a link; share the AppSheet photo URL in a second action or attach it manually.

**3.5 Security** — Require user sign-in **ON**, provider Google. Share first with `mrsubhojoy@gmail.com`. Optional app-level privacy filter on every table: `IN(USEREMAIL(), Admins[Email])`. `Attendance` updates: `IFS(USEREMAIL() = "mrsubhojoy@gmail.com", "ALL_CHANGES", "ADDS_AND_UPDATES")`.

---

## GitHub reference repos (you asked for a search — closest matches)

Full GitHub search run: `appsheet attendance`, `appsheet odometer`, `appsheet field staff tracking`, `bike meter reading app`, `meter reading appsheet`, `topic:appsheet`, `topic:appsheet-app`. **No repo exists for this exact system** (AppSheet attendance + bike odometer + WhatsApp), so there is nothing to clone outright — these are the nearest things to borrow structure from:

| Repo | ⭐ | Why it matters to us |
|---|---|---|
| [alim8rby/OPD_Operations_System](https://github.com/alim8rby/OPD_Operations_System) | 0 | **Closest match by far.** MIT, Mermaid ER diagram, `docs/RULES.md` of real AppSheet expressions, decision log, ops runbook. Same problem shape: attendance + roles + audit. Borrow its rules-doc structure and ER diagram approach. |
| [Ashish11211/company-profile-appsheet](https://github.com/Ashish11211/company-profile-appsheet) | 9 | AppSheet employee management (employees, leave, tasks) on Sheets — same table pattern as our `Employees` + `LeaveRequests`, with mobile screenshots. README only, but a good sanity check on UX. |
| [shubhadeepmandal394/tcs-remote-internship](https://github.com/shubhadeepmandal394/tcs-remote-internship) | 15 | MIT, AppSheet attendance app with a live public demo link + report template. Best reference for what a *documented* AppSheet attendance submission looks like. |
| [Ankkit0413/Inventory-Management-App-with-Real-Time-Reporting](https://github.com/Ankkit0413/Inventory-Management-App-with-Real-Time-Reporting) | 7 | AppSheet + Sheets + Looker Studio reporting pattern; useful if you later want a read-only district dashboard outside AppSheet. |
| [W3JDev/Employe-Attendence-System-Google-Sheet-Appscript-Project](https://github.com/W3JDev/Employe-Attendence-System-Google-Sheet-Appscript-Project) | 8 | Apps Script attendance instead of AppSheet — reference only if you ever want a custom web form (punch in/out + payroll export). |
| [kumbharadi3106-collab/Transport-Tracking-App](https://github.com/kumbharadi3106-collab/Transport-Tracking-App) | 0 | AppSheet vehicle/route tracking with attendance logging — nearest thing to the odometer half of our system (README only). |
| [IslomIlkhomov/appsheet-mcp-server](https://github.com/IslomIlkhomov/appsheet-mcp-server) · [GreatScott/py-appsheet](https://github.com/GreatScott/py-appsheet) | 13 / 24 | Tooling, not templates — useful if you want to bulk-load ~40 employees or export reports programmatically. |

Excluded on purpose: everything under `topic:attendance-system` (Unifiedtransform, ChurchCRM, RosarioSIS, Face-Recognition-Attendance) — those are full self-hosted apps that replace AppSheet rather than help build it.

---

## Go-live checklist

- [ ] 40 real employees loaded, `EmployeeID` = `AVS_JH_001` … `AVS_JH_040`, districts linked
- [ ] Sample rows deleted
- [ ] Admin row = your real email, app shared to admin list only
- [ ] Pilot: 3 riders + 1 admin for 2 days
- [ ] Night-closing compliance checked against the `Ride Not Closed` slice
- [ ] WhatsApp report verified on one real phone (line breaks + emoji intact)
