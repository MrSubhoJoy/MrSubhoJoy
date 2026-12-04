# AVS Employee Attendance

Employee Attendance & Field Bike Odometer Tracking System — Google Sheets database + Google AppSheet front-end.

| | |
|---|---|
| **Database** | [AVS Employee Attendance](https://docs.google.com/spreadsheets/d/1xCTMpftj6RYByV8XwyFr0K3NzBZ-CsqsbVJuFTkPr3w/edit) (9 tabs) |
| **Front-end** | Google AppSheet (build in progress) |
| **Build guide** | [AVS_Employee_Attendance_AppSheet_Setup.md](AVS_Employee_Attendance_AppSheet_Setup.md) |
| **How to run** | [RUN_GUIDE.md](RUN_GUIDE.md) (Hindi/English step-by-step) |
| **Visual guide** | [VISUAL_GUIDE.md](VISUAL_GUIDE.md) — 5 annotated screenshots (`visual-guide/`) |
| **Config tracker** | `AppSheet_Setup` tab inside the spreadsheet (48 numbered steps) |
| **Main admin** | SHUBH BIJAY BAURI · `mrsubhojoy@gmail.com` · `AVS_JH_011` |

## Status

- **Step 1 — Sheets database: live, awaiting sign-off**
  9 tabs with exact headers, keys, refs and seed data (Districts, Admins, Holidays, Settings).
- **Step 2 — AppSheet client**: tables, keys, refs, `UNIQUEID()`/`TODAY()`/`USEREMAIL()`/`NOW()` initial values, `DistrictName` virtual column, `TotalDistance` formula, duplicate guards, slices.
- **Step 3 — Views / dashboard / WhatsApp / security.**

## Data model

`Employees` · `Attendance` · `BikeReading` · `LeaveRequests` · `Holidays` · `Districts` · `Admins` · `Settings` · `AppSheet_Setup`

`Attendance.EmployeeID → Employees.EmployeeID → Districts.DistrictID`, giving the virtual column
`DistrictName = [EmployeeID].[District].[DistrictName]` that drives the district chart.

## Notes

Six defects in the original specification are documented with fixes in the build guide
(`ENCODEURL` line breaks, `Initial value HERE()` on an existing row, missing bike-rider gate,
missing evening ≥ morning guard, no `REGEXMATCH` in AppSheet, key-type dependency in the duplicate guard).
