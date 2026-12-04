/**
 * AVS Employee Attendance - free web app backend (Google Apps Script)
 * Writes into the SAME spreadsheet tabs that AppSheet uses.
 *
 * Install: Spreadsheet > Extensions > Apps Script > paste this file as Code.gs
 *          (+ create Index.html) > Deploy > New deployment > Web app.
 */

var SHEET_EMPLOYEES = 'Employees';
var SHEET_ATTENDANCE = 'Attendance';
var SHEET_BIKE = 'BikeReading';
var SHEET_ADMINS = 'Admins';
var PHOTO_FOLDER = 'AVS Attendance Photos';

/* ------------------------------------------------------------------ helpers */
function ss_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Script ko spreadsheet se bind karein (Extensions > Apps Script).');
  return ss;
}

function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Tab nahi mila: ' + name);
  return sh;
}

function headers_(name) {
  return sheet_(name).getRange(1, 1, 1, sheet_(name).getLastColumn()).getValues()[0];
}

/** rows of a sheet as objects keyed by header name */
function rows_(name) {
  var sh = sheet_(name);
  var values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  var head = values[0];
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var o = { _row: r + 1 };
    for (var c = 0; c < head.length; c++) {
      o[String(head[c])] = values[r][c];
    }
    out.push(o);
  }
  return out;
}

function col_(name, header) {
  var h = headers_(name);
  var idx = h.indexOf(header);
  if (idx < 0) throw new Error(header + ' column "' + name + '" tab me nahi mila');
  return idx + 1; // 1-based
}

function uniqueId_(prefix) {
  return prefix + Utilities.getUuid().replace(/-/g, '').substring(0, 12).toUpperCase();
}

function todayStr_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function now_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
}

function tzDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v).substring(0, 10);
}

/** Yes / YES / TRUE / TRUE-ish ko ek jaisa samjho (sheet me kabhi boolean aa jata hai) */
function isYes_(v) {
  var t = String(v).trim().toLowerCase();
  return t === 'yes' || t === 'y' || t === 'true' || t === 'haan' || t === '1';
}

/** who is logged in - used for MarkedByEmail + admin checks */
function userEmail_() {
  var e = '';
  try { e = Session.getActiveUser().getEmail(); } catch (err) { e = ''; }
  if (!e) e = Session.getEffectiveUser().getEmail();
  return e || 'unknown';
}

function touchAdmin_() {
  try {
    var sh = sheet_(SHEET_ADMINS);
    var emails = rows_(SHEET_ADMINS);
    var me = userEmail_();
    for (var i = 0; i < emails.length; i++) {
      if (String(emails[i].Email).toLowerCase() === me.toLowerCase()) {
        sh.getRange(emails[i]._row, col_(SHEET_ADMINS, 'LastActive')).setValue(now_());
      }
    }
  } catch (e) { /* non fatal */ }
}

/* ------------------------------------------------------------------ photo */
/**
 * Saves a base64 image into Drive and returns a shareable URL.
 * payload: { data: 'data:image/jpeg;base64,...', name: 'attendance_...' }
 */
function savePhoto_(payload) {
  if (!payload || !payload.data) return '';
  var parts = String(payload.data).split(',');
  var meta = parts[0];
  var b64 = parts[1];
  if (!b64) return '';
  var type = /:(.*?);/.exec(meta);
  type = type ? type[1] : 'image/jpeg';
  var bytes = Utilities.base64Decode(b64);
  var blob = Utilities.newBlob(bytes, type, payload.name || ('photo_' + Date.now() + '.jpg'));

  var latest = '';
  var it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  var folder = it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);

  // poori photo Drive me
  var file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) { /* domain may block link sharing - keep private */ }
  latest = file.getUrl();

  // chhoti thumbnail (sheet me embed karne ke liye) -> same folder
  try {
    var small = Utilities.newBlob(
      blob.getAs('image/jpeg').setQuality(35).getBytes(), 'image/jpeg', 'thumb_' + blob.getName());
    var thumb = folder.createFile(small);
    try {
      thumb.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e2) {}
    latest = thumb.getUrl() + '\n' + latest;
  } catch (e3) { /* thumbnail failed - plain URL hi bhej do */ }

  return latest;
}

/* ------------------------------------------------------------------ reads */
/** Employees list + today's open rides, for the form */
function getBootstrap() {
  var employees = rows_(SHEET_EMPLOYEES)
    .filter(function (e) { return e.EmployeeID; })
    .map(function (e) {
      return {
        id: String(e.EmployeeID),
        name: String(e.EmployeeName || e.EmployeeID),
        bike: isYes_(e.HasCompanyBike),
        bikeNo: e.AssignedBikeNo ? String(e.AssignedBikeNo) : '',
        active: String(e.EmploymentStatus || 'Active').toLowerCase() !== 'inactive'
      };
    });

  return {
    employees: employees,
    today: todayStr_(),
    user: userEmail_(),
    bikes: employees.filter(function (e) { return e.bike && e.active; })
  };
}

/** today's attendance + bike rows, for the "Aaj ka report" tab */
function getToday() {
  var today = todayStr_();
  var att = rows_(SHEET_ATTENDANCE)
    .filter(function (r) { return tzDate_(r.AttendanceDate) === today; })
    .map(function (r) {
      return {
        emp: String(r.EmployeeID),
        status: String(r.AttendanceStatus),
        note: r.ReasonOrNote ? String(r.ReasonOrNote) : '',
        photo: r.PhotoProof ? String(r.PhotoProof) : '',
        total: r.TotalDistance || ''
      };
    });

  var bikes = rows_(SHEET_BIKE)
    .filter(function (r) { return tzDate_(r.ReadingDate) === today; })
    .map(function (r) {
      return {
        row: r._row,
        emp: String(r.EmployeeID),
        bikeNo: String(r.BikeNumber || ''),
        morning: r.MorningMeterReading,
        evening: r.EveningMeterReading,
        total: r.TotalDistance,
        closed: r.EveningMeterReading !== '' && r.EveningMeterReading !== null && r.EveningMeterReading !== undefined
      };
    });

  return { today: today, attendance: att, bikes: bikes };
}

/* ------------------------------------------------------------------ writes */
function saveAttendance(data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!data || !data.employeeId) throw new Error('Employee select karein.');
    var today = todayStr_();

    var emp = rows_(SHEET_EMPLOYEES).filter(function (e) {
      return String(e.EmployeeID) === String(data.employeeId);
    })[0];
    if (emp && String(emp.EmploymentStatus || 'Active').toLowerCase() === 'inactive') {
      throw new Error('Ye employee Inactive hai - attendance nahi lag sakti.');
    }

    // duplicate guard: same employee + same date
    var dup = rows_(SHEET_ATTENDANCE).filter(function (r) {
      return String(r.EmployeeID) === String(data.employeeId) && tzDate_(r.AttendanceDate) === today;
    });
    if (dup.length) {
      throw new Error('Aaj ki attendance pehle se lagi hai (' + data.employeeId + '). Dobara nahi ho sakti.');
    }

    var photoUrl = savePhoto_({
      data: data.photo,
      name: 'attendance_' + data.employeeId + '_' + today
    });

    var morning = data.morningMeter === '' || data.morningMeter === null ? '' : Number(data.morningMeter);
    var evening = data.eveningMeter === '' || data.eveningMeter === null ? '' : Number(data.eveningMeter);
    var total = (morning !== '' && evening !== '' && evening >= morning)
      ? Math.round((evening - morning) * 100) / 100 : 0;

    var sheet = sheet_(SHEET_ATTENDANCE);
    var head = headers_(SHEET_ATTENDANCE);
    var row = head.map(function (h) {
      switch (h) {
        case 'AttendanceID': return uniqueId_('ATT_');
        case 'AttendanceDate': return today;
        case 'EmployeeID': return data.employeeId;
        case 'AttendanceStatus': return data.status || 'Present';
        case 'EntryMode': return 'App Entry';
        case 'MarkedByEmail': return userEmail_();
        case 'EntryTimestamp': return now_();
        case 'ReasonOrNote': return data.note || '';
        case 'PhotoProof': return photoUrl;
        case 'MorningMeterReading': return morning;
        case 'MorningMeterPhoto': return photoUrl;
        case 'EveningMeterReading': return evening;
        case 'EveningMeterPhoto': return '';
        case 'TotalDistance': return total;
        default: return '';
      }
    });
    sheet.appendRow(row);
    touchAdmin_();
    return { ok: true, total: total, photo: photoUrl, today: today };
  } finally {
    lock.releaseLock();
  }
}

function saveBikeMorning(data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!data || !data.employeeId) throw new Error('Rider select karein.');
    var today = todayStr_();

    var rider = rows_(SHEET_EMPLOYEES).filter(function (e) {
      return String(e.EmployeeID) === String(data.employeeId);
    })[0];
    if (rider && !isYes_(rider.HasCompanyBike)) {
      throw new Error('Is employee ke paas company bike nahi hai (HasCompanyBike = No).');
    }

    var dup = rows_(SHEET_BIKE).filter(function (r) {
      return String(r.EmployeeID) === String(data.employeeId) && tzDate_(r.ReadingDate) === today;
    });
    if (dup.length) throw new Error('Aaj ka bike log pehle se hai. Shaam me wahi row kholein.');

    var photoUrl = savePhoto_({ data: data.photo, name: 'bike_morning_' + data.employeeId + '_' + today });
    var gps = '';
    if (data.gps && data.gps.lat) gps = data.gps.lat + ',' + data.gps.lng;

    var sheet = sheet_(SHEET_BIKE);
    var head = headers_(SHEET_BIKE);
    var row = head.map(function (h) {
      switch (h) {
        case 'ReadingID': return uniqueId_('BR_');
        case 'ReadingDate': return today;
        case 'EmployeeID': return data.employeeId;
        case 'BikeNumber': return data.bikeNo || '';
        case 'MorningMeterReading': return data.morningMeter === '' ? '' : Number(data.morningMeter);
        case 'MorningMeterPhoto': return photoUrl;
        case 'MorningGPS': return gps;
        case 'TotalDistance': return 0;
        case 'FuelAmount': return data.fuel === '' || data.fuel === undefined ? '' : Number(data.fuel);
        case 'PurposeOrRoute': return data.route || '';
        case 'MarkedByEmail': return userEmail_();
        case 'EntryTimestamp': return now_();
        case 'ApprovalStatus': return 'Pending';
        default: return '';
      }
    });
    sheet.appendRow(row);
    touchAdmin_();
    return { ok: true, photo: photoUrl, today: today };
  } finally {
    lock.releaseLock();
  }
}

/** night closing: update today's row for this rider */
function saveBikeEvening(data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!data || !data.employeeId) throw new Error('Rider select karein.');
    var today = todayStr_();
    var open = rows_(SHEET_BIKE).filter(function (r) {
      return String(r.EmployeeID) === String(data.employeeId) &&
        tzDate_(r.ReadingDate) === today;
    });
    if (!open.length) throw new Error('Aaj ka morning log nahi mila. Pehle morning entry karein.');

    var rec = open[0];
    var morning = Number(rec.MorningMeterReading);
    var evening = Number(data.eveningMeter);
    if (isNaN(evening)) throw new Error('Evening reading number me daalein.');
    if (!isNaN(morning) && evening < morning) {
      throw new Error('Evening reading morning (' + morning + ') se chhoti nahi ho sakti.');
    }
    var total = Math.round((evening - morning) * 100) / 100;

    var photoUrl = data.photo ? savePhoto_({ data: data.photo, name: 'bike_evening_' + data.employeeId + '_' + today }) : '';
    var gps = data.gps && data.gps.lat ? (data.gps.lat + ',' + data.gps.lng) : '';

    var sh = sheet_(SHEET_BIKE);
    if (evening) sh.getRange(rec._row, col_(SHEET_BIKE, 'EveningMeterReading')).setValue(evening);
    if (photoUrl) sh.getRange(rec._row, col_(SHEET_BIKE, 'EveningMeterPhoto')).setValue(photoUrl);
    if (gps) sh.getRange(rec._row, col_(SHEET_BIKE, 'EveningGPS')).setValue(gps);
    sh.getRange(rec._row, col_(SHEET_BIKE, 'TotalDistance')).setValue(total);
    if (data.notes) sh.getRange(rec._row, col_(SHEET_BIKE, 'Notes')).setValue(data.notes);

    return { ok: true, total: total, photo: photoUrl, morning: morning, today: today };
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ web app */
/**
 * Poora app EK hi file me hai - HTML neeche INDEX_HTML variable me hai.
 * Isliye naya HTML file banane ki zarurat nahi: sirf ye file paste karo.
 */
function doGet() {
  return HtmlService.createHtmlOutput(INDEX_HTML)
    .setTitle('AVS Employee Attendance')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
