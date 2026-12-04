# AVS Employee Attendance

Employee Attendance & Field Bike Odometer Tracking System — Google Sheets database, with a free Google Apps Script web app **and** a Google AppSheet build guide.

## 👉 Start here

**[SETUP_FROM_SCRATCH.md](SETUP_FROM_SCRATCH.md)** — 7 steps, 15 minute, har step ka verify. Yahi se shuru karo.

| File | Kya hai |
|---|---|
| [V2_READY.md](V2_READY.md) | ⭐ **v2.1 — ready to use** (PIN keypad, Mera Mahina, self-service PIN) |
| [V2_UPGRADE.md](V2_UPGRADE.md) | v2.0 — Phase A+B (login, dashboard, approvals, leaves) |
| [COMPARISON.md](COMPARISON.md) | 🔍 **Spec vs code — kya kam hai** (honest hisaab) |
| [SETUP_FROM_SCRATCH.md](SETUP_FROM_SCRATCH.md) | ⭐⭐ **SHURU SE SETUP** — 7 steps, 15 minute, har step ka check |
| [CURRENT_STEP.md](CURRENT_STEP.md) | Chhota version + updates ka log | |
| **Code (one file)** → [Drive](https://drive.google.com/file/d/17iUG3GCH4uOnmJ7ocOT4u43ogCc3tvLI/view) · [GitHub](apps-script/AVS_App_OneFile.gs) | ⭐ **Sirf ye ek file paste karo** — backend + UI dono isi me |
| [apps-script/Code.gs](apps-script/Code.gs) + [Index.html](apps-script/Index.html) | Wahi app, 2-file version (optional, advanced) |
| [RUN_GUIDE.md](RUN_GUIDE.md) | AppSheet version chalane ka tareeka |
| [VISUAL_GUIDE.md](VISUAL_GUIDE.md) | 5 annotated screenshots (`visual-guide/`) |
| [AVS_Employee_Attendance_AppSheet_Setup.md](AVS_Employee_Attendance_AppSheet_Setup.md) | Poora 48-step AppSheet config |

## Database

[AVS Employee Attendance](https://docs.google.com/spreadsheets/d/1xCTMpftj6RYByV8XwyFr0K3NzBZ-CsqsbVJuFTkPr3w/edit) — 9 tabs:
`Employees` · `Attendance` · `BikeReading` · `LeaveRequests` · `Holidays` · `Districts` · `Admins` · `Settings` · `AppSheet_Setup`

Main admin: **SHUBH BIJAY BAURI** · `mrsubhojoy@gmail.com` · `AVS_JH_011`

## Two ways to run it

| | Apps Script web app (free) | AppSheet |
|---|---|---|
| Setup | 5 min, 2 file paste | 30–60 min, 48 steps |
| Cost | ₹0 | paid plan to publish |
| Access | link / home-screen shortcut | native app + install link |
| Data | same spreadsheet | same spreadsheet |

Both write to the same tabs with the same column layout, so you can start with the free app and switch (or run both) later.

## v2.0 features

- **PIN login** — admin + per-employee (6-hour session, `MarkedByEmail` is the real person now)
- **Roles** — employees see only their own data; server-side guards
- **Dashboard** — present/absent/leave/half-day, monthly KM, pending verify, district-wise chart, holidays
- **Approvals** — bike log Verified/Rejected, attendance corrections (EntryMode = Correction)
- **Leave management** — apply/approve/reject; approval auto-converts that day's marked attendance
- **District dropdown**, Fuel (₹), Notes, Entry Mode

## Selfie + GPS attendance (v1.2)

- selfie from the **front camera**, required
- phone **GPS**: lat, long, accuracy (± metres), plus a readable address (OpenStreetMap, no API key)
- the GPS is also written into the **JPEG EXIF** of the photo itself, so the location travels with the image
- 4 extra sheet columns: `GPSLat`, `GPSLong`, `GPSAccuracy`, `GPSAddress` (Attendance!O:R)
- report + WhatsApp message carry a **Google Maps link** per employee

## What the app enforces

- duplicate attendance blocked (one employee, one day)
- total distance = `ROUND(evening - morning, 2)`, auto
- evening reading cannot be lower than morning
- `AttendanceID` / `MarkedByEmail` / `EntryTimestamp` filled automatically
- photos uploaded to the `AVS Attendance Photos` Drive folder, URL stored in the sheet
- one-tap WhatsApp report of the day
