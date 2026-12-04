/**
 * ============================================================================
 *  AVS EMPLOYEE ATTENDANCE - ONE FILE APP (Google Apps Script)
 * ============================================================================
 *  KAISE LAGAYEIN:
 *   1. Sheet kholo  ->  menu: Extensions  ->  Apps Script
 *   2. Purana code (function myFunction...) SAB select karke DELETE karo
 *   3. Is poori file ka content paste karo  ->  Ctrl+S (Save)
 *   4. Deploy -> New deployment -> gear -> Web app
 *      Execute as = Me   |   Who has access = Anyone  -> Deploy -> Allow
 *   5. Web app URL phone me kholo -> Add to Home Screen
 *
 *  NOTE: HTML file alag banane ki zarurat NAHI - UI isi file ke neeche hai.
 * ============================================================================
 */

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

/** '12/4/2026' ya '2026-12-04' ya Date -> '2026-12-04' */
function normDate_(v) {
  if (!v) return '';
  if (v instanceof Date) return tzDate_(v);
  var t = String(v).trim();
  var m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(t);
  if (m) {
    var d = ('0' + m[1]).slice(-2), mo = ('0' + m[2]).slice(-2);
    return m[3] + '-' + mo + '-' + d;
  }
  return t;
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
 * JPEG me ek chhota EXIF block daal deta hai jisme GPS lat/long hota hai.
 * Isse photo phone/PC par kholne par "location" dikhti hai.
 * Kuch bhi gadbad ho to null lautata hai aur photo bina EXIF chali jati hai.
 */
function addGpsExif_(bytes, lat, lng, comment) {
  try {
    if (!(bytes[0] === 0xFF && bytes[1] === 0xD8)) return null;   // JPEG nahi hai

    // SOS (0xFFDA) dhoondo - usse pehle naya APP1 segment daalenge
    var n = bytes.length, pos = 2;
    while (pos < n - 3) {
      if (bytes[pos] !== 0xFF) { pos++; continue; }
      var m = bytes[pos + 1];
      if (m === 0xDA) break;
      pos += 2 + ((bytes[pos + 2] << 8) | bytes[pos + 3]);
    }
    if (pos >= n - 3) return null;

    /* ---- TIFF layout (little endian) ----
       header 8 | IFD0 @8 (1 entry, 18 bytes) | GPS IFD @26 (4 entries, 54 bytes)
       | rationals @80 (6 x 8 bytes = 48) -> total 128 bytes            */
    var t = [];
    function u16(v) { t.push(v & 0xFF, (v >> 8) & 0xFF); }
    function u32(v) { t.push(v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >>> 24) & 0xFF); }

    var GPS_IFD = 26, DATA = 80;

    function dms(v) {
      var a = Math.abs(v);
      var d = Math.floor(a);
      var mf = (a - d) * 60;
      var mi = Math.floor(mf);
      var s = Math.round((mf - mi) * 60 * 100);
      return [[d, 1], [mi, 1], [s, 100]];
    }

    // header
    t.push(0x49, 0x49, 0x2A, 0x00);
    u32(8);

    // IFD0 - sirf GPS pointer
    u16(1);
    u16(0x8825); u16(4); u32(1); u32(GPS_IFD);
    u32(0);

    // GPS IFD
    u16(4);
    u16(0x0001); u16(2); u32(2); t.push((lat >= 0 ? 0x4E : 0x53), 0, 0, 0);   // N / S
    u16(0x0002); u16(5); u32(3); u32(DATA);                                   // latitude  (3 rationals)
    u16(0x0003); u16(2); u32(2); t.push((lng >= 0 ? 0x45 : 0x57), 0, 0, 0);   // E / W
    u16(0x0004); u16(5); u32(3); u32(DATA + 24);                              // longitude (3 rationals)
    u32(0);

    // rational values: lat + lng
    var vals = dms(lat).concat(dms(lng));
    for (var i = 0; i < vals.length; i++) { u32(vals[i][0]); u32(vals[i][1]); }

    // APP1 segment: "Exif\0\0" + TIFF block
    var app1 = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00].concat(t);
    var segLen = app1.length + 2;
    if (segLen > 65533) return null;

    var out = bytes.slice(0, pos);
    out.push(0xFF, 0xE1, (segLen >> 8) & 0xFF, segLen & 0xFF);
    out = out.concat(app1, bytes.slice(pos));
    return out;
  } catch (e) {
    return null;
  }
}

function savePhoto_(payload) {
  if (!payload || !payload.data) return '';
  var parts = String(payload.data).split(',');
  var meta = parts[0];
  var b64 = parts[1];
  if (!b64) return '';
  var type = /:(.*?);/.exec(meta);
  type = type ? type[1] : 'image/jpeg';

  // GPS ko photo ke andar (EXIF) bhi likhte hain - photo app me kholne par location dikhti hai
  if (payload.lat != null && payload.lng != null && type.indexOf('jpeg') >= 0) {
    var text = Utilities.base64Decode(Utilities.base64Encode(b64));
    var withExif = addGpsExif_(text, Number(payload.lat), Number(payload.lng), payload.comment || '');
    if (withExif) b64 = Utilities.base64Encode(withExif);
  }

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

/* ------------------------------------------------------------------ GPS */
/**
 * lat/long -> readable address (best effort).
 * Google Maps key ki zarurat nahi - OpenStreetMap ka free reverse geocode use hota hai.
 * Fail ho jaye to bas "17.52, 85.31" jaisa text chala jata hai.
 */
function reverseGeocode_(lat, lng) {
  if (lat === '' || lng === '' || lat === null || lng === null) return '';
  var latN = Number(lat), lngN = Number(lng);
  if (isNaN(latN) || isNaN(lngN)) return '';
  try {
    var url = 'https://nominatim.openstreetmap.org/reverse?format=json&zoom=16&lat=' +
      latN + '&lon=' + lngN;
    var res = UrlFetchApp.fetch(url, {
      headers: { 'User-Agent': 'AVS-Attendance/1.2 (employee attendance app)' },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() === 200) {
      var j = JSON.parse(res.getContentText());
      if (j && j.display_name) return String(j.display_name);
    }
  } catch (e) { /* offline ya blocked - niche fallback */ }
  return latN.toFixed(5) + ', ' + lngN.toFixed(5);
}

function lat_(gps) {
  return (gps && gps.lat !== undefined && gps.lat !== '' && gps.lat !== null) ? Number(gps.lat) : '';
}
function lng_(gps) {
  return (gps && gps.lng !== undefined && gps.lng !== '' && gps.lng !== null) ? Number(gps.lng) : '';
}
function acc_(gps) {
  return (gps && gps.acc !== undefined && gps.acc !== '') ? Number(gps.acc) : '';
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
        district: e.District ? String(e.District) : '',
        place: String(e.EmployeeName || '') + ' / ' + String(e.WorkLocation || ''),
        joining: normDate_(e.JoiningDate),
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
        total: r.TotalDistance || '',
        lat: r.GPSLat === '' || r.GPSLat === undefined ? '' : r.GPSLat,
        lng: r.GPSLong === '' || r.GPSLong === undefined ? '' : r.GPSLong,
        address: r.GPSAddress ? String(r.GPSAddress) : '',
        accuracy: r.GPSAccuracy ? String(r.GPSAccuracy) : ''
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

    // GPS + readable address (selfie ke saath location bhi save hoti hai)
    var lat = lat_(data.gps), lng = lng_(data.gps), acc = acc_(data.gps);
    var address = '';
    if (lat !== '' && lng !== '') {
      address = (data.address && String(data.address).trim()) ? String(data.address).trim()
                                                             : reverseGeocode_(lat, lng);
    }

    var photoUrl = savePhoto_({
      data: data.photo,
      name: 'attendance_' + data.employeeId + '_' + today,
      lat: lat === '' ? null : lat,
      lng: lng === '' ? null : lng,
      comment: address ? ('Selfie attendance - ' + address) : 'Selfie attendance'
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
        case 'GPSLat': return lat;
        case 'GPSLong': return lng;
        case 'GPSAccuracy': return acc;
        case 'GPSAddress': return address;
        default: return '';
      }
    });
    sheet.appendRow(row);
    touchAdmin_();
    return { ok: true, total: total, photo: photoUrl, today: today, address: address };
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


/* ============================================================================
 *  UI (HTML) - chhote tukdon me (lambi line nahi, isliye copy safe)
 *  Yahan se neeche kuch badalne ki zarurat nahi.
 * ==========================================================================*/
var INDEX_HTML =
  "<!DOCTYPE html>\n<html>\n<head>\n<base target=\"_top\">\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>AVS Employee Attendance</title>\n<style>\n  :root{\n    --ink:#1a1a2e; --grey:#6e7687; --line:#dfe3ea; --blue:#1767d2;\n    --green:#16804c; --red:#d62828; --amber:#c67a00; --purple:#5a3c96; --bg:#f4f6fa;\n  }\n  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\n  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:var(--bg);color:var(--ink);padding-bottom:80px}\n  header{background:var(--ink);color:#fff;padding:16px 18px}\n  header h1{margin:0;font-size:18px;font-weight:700}\n  header p{margin:4px 0 0;font-size:12px;color:#b9c1d4}\n  .wrap{max-width:520px;margin:0 auto;padding:14px}\n  .card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:14px}\n  .card h2{margin:0 0 12px;font-size:15px;display:flex;align-items:center;gap:8px}\n  .dot{width:" +
  "9px;height:9px;border-radius:50%;display:inline-block}\n  label{display:block;font-size:12px;font-weight:700;color:var(--grey);margin:12px 0 6px}\n  label .req{color:var(--red)}\n  input,select,textarea{width:100%;padding:12px;border:1.5px solid #c8cfdb;border-radius:10px;font-size:15px;background:#fbfcfe;font-family:inherit}\n  input:focus,select:focus,textarea:focus{outline:none;border-color:var(--blue);background:#fff}\n  textarea{min-height:64px;resize:vertical}\n  .row{display:flex;gap:10px}\n  .row>*{flex:1}\n  button{border:0;border-radius:11px;padding:14px;font-size:15px;font-weight:700;width:100%;cursor:pointer;font-family:inherit}\n  button:active{transform:scale(.99)}\n  .b-blue{background:var(--blue);color:#fff}\n  .b-green{background:var(--green);color:#fff}\n  .b-purple{background:var(--purple);color:#fff}\n  .b-wa{background:#25d366;color:#0a2a14}\n  .b-ghost{background:#eef1f7;color:var(--ink)}\n  button:disabled{opacity:.55}\n  .tabs{display:flex;gap:6px;margin-bottom:14px}\n  .tab{fle" +
  "x:1;text-align:center;padding:11px 6px;border-radius:11px;font-size:13px;font-weight:700;background:#eef1f7;color:var(--grey);cursor:pointer}\n  .tab.on{background:var(--ink);color:#fff}\n  .thumb{width:100%;height:120px;border:1.5px dashed #b9c3d4;border-radius:10px;display:flex;align-items:center;justify-content:center;\n         color:var(--grey);font-size:13px;background:#fbfcfe;overflow:hidden;position:relative}\n  .thumb img{width:100%;height:100%;object-fit:cover}\n  .hint{font-size:11.5px;color:var(--grey);margin-top:6px;line-height:1.5}\n  .total{background:#eaf7ef;border:1.5px solid #8fd0ab;border-radius:10px;padding:12px;margin-top:12px}\n  .total b{font-size:26px;color:var(--green);display:block;margin-top:2px}\n  .msg{border-radius:10px;padding:12px;font-size:13.5px;margin-top:12px;line-height:1.5;display:none}\n  .msg.ok{display:block;background:#eaf7ef;border:1px solid #8fd0ab;color:#0f5a33}\n  .msg.err{display:block;background:#fdecec;border:1px solid #f0b4b4;color:#8c1c1c}\n  tab" +
  "le{width:100%;border-collapse:collapse;font-size:13px}\n  td,th{padding:9px 6px;border-bottom:1px solid #edf0f5;text-align:left}\n  th{color:var(--grey);font-size:11px;text-transform:uppercase;letter-spacing:.04em}\n  .pill{padding:3px 9px;border-radius:20px;font-size:11px;font-weight:700}\n  .p-present{background:#e6f6ec;color:#12683d}\n  .p-absent{background:#fdeaea;color:#a51d1d}\n  .p-leave{background:#fff4e0;color:#8a5400}\n  .p-pending{background:#f0edfa;color:#4a3080}\n  .p-closed{background:#e6f6ec;color:#12683d}\n  .hide{display:none}\n  .gps{border:1.5px solid #c8d6ea;background:#f3f8ff;border-radius:10px;padding:12px}\n  .gps.ok{border-color:#8fd0ab;background:#eefaf2}\n  .gps.err{border-color:#f0b4b4;background:#fdecec}\n  .gps-row{font-size:13px;color:var(--ink);line-height:1.5}\n  .gps-actions{margin-top:9px}\n  .sm{padding:9px 12px;font-size:13px;width:auto}\n  .who{font-size:11px;color:#8b93a6;text-align:center;margin-top:-4px;margin-bottom:12px}\n</style>\n</head>\n<body>\n<header>\n  <h1>" +
  "AVS Employee Attendance</h1>\n  <p id=\"sub\">loading...</p>\n</header>\n\n<div class=\"wrap\">\n  <div class=\"tabs\">\n    <div class=\"tab on\" data-tab=\"attendance\">Attendance</div>\n    <div class=\"tab\" data-tab=\"bike\">Bike Log</div>\n    <div class=\"tab\" data-tab=\"report\">Aaj ka Report</div>\n  </div>\n\n  <!-- ============ ATTENDANCE ============ -->\n  <section id=\"tab-attendance\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--blue)\"></span> Aaj ki Attendance</h2>\n      <label>Employee <span class=\"req\">*</span></label>\n      <select id=\"a-emp\"></select>\n      <div class=\"hint\" id=\"a-emp-info\">\u2014</div>\n\n      <label>Status <span class=\"req\">*</span></label>\n      <select id=\"a-status\">\n        <option>Present</option>\n        <option>Absent</option>\n        <option>Half Day</option>\n        <option>Approved Leave</option>\n        <option>Sunday Duty</option>\n        <option>Holiday Duty</option>\n      </select>\n\n      <div class=\"row\">\n        <div>\n          <label>Mor" +
  "ning Meter (KM)</label>\n          <input id=\"a-morning\" type=\"number\" step=\"0.01\" inputmode=\"decimal\" placeholder=\"4520.50\">\n        </div>\n        <div>\n          <label>Evening Meter (KM)</label>\n          <input id=\"a-evening\" type=\"number\" step=\"0.01\" inputmode=\"decimal\" placeholder=\"4538.20\">\n        </div>\n      </div>\n      <div class=\"total\" id=\"a-total\" style=\"display:none\">Total Distance<b id=\"a-total-val\">0.00 KM</b></div>\n\n      <label>Selfie <span class=\"req\">*</span></label>\n      <input id=\"a-photo\" type=\"file\" accept=\"image/*\" capture=\"user\" style=\"display:none\">\n      <div class=\"thumb\" id=\"a-photo-box\" onclick=\"document.getElementById('a-photo').click()\">\n        \ud83d\udcf7 Tap karke selfie lo\n      </div>\n      <div class=\"hint\">Front camera khulega. Photo ke saath neeche wali <b>location</b> bhi save hogi.</div>\n\n      <label>\ud83d\udccd Location</label>\n      <div class=\"gps\" id=\"a-gps\">\n        <div class=\"gps-row\"><span id=\"a-gps-text\">Location check nahi hui</span></div>\n        <" +
  "div class=\"gps-actions\">\n          <button class=\"b-ghost sm\" id=\"a-gps-btn\" type=\"button\">\ud83d\udccd MERI LOCATION LO</button>\n        </div>\n        <div class=\"hint\" id=\"a-gps-addr\"></div>\n      </div>\n\n      <label>Note</label>\n      <textarea id=\"a-note\" placeholder=\"jaise: Bike se field visit\"></textarea>\n\n      <div style=\"margin-top:16px\"><button class=\"b-blue\" id=\"a-save\">SAVE ATTENDANCE</button></div>\n      <div class=\"msg\" id=\"a-msg\"></div>\n    </div>\n  </section>\n\n  <!-- ============ BIKE ============ -->\n  <section id=\"tab-bike\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--green)\"></span> Subah - Bike Meter</h2>\n      <label>Rider <span class=\"req\">*</span></label>\n      <select id=\"b-emp\"></select>\n\n      <label>Bike Number</label>\n      <input id=\"b-bikeno\" placeholder=\"JH01AB1234\">\n\n      <label>Morning Meter Reading <span class=\"req\">*</span></label>\n      <input id=\"b-morning\" type=\"number\" step=\"0.01\" inputmode=\"decimal\" placeholder" +
  "=\"4520.50\">\n\n      <label>Morning Meter Photo <span class=\"req\">*</span></label>\n      <input id=\"b-photo\" type=\"file\" accept=\"image/*\" capture=\"environment\" style=\"display:none\">\n      <div class=\"thumb\" id=\"b-photo-box\" onclick=\"document.getElementById('b-photo').click()\">Tap karke meter photo lo / chuno</div>\n\n      <label>\ud83d\udccd Morning Location</label>\n      <div class=\"gps\" id=\"b-gps\">\n        <div class=\"gps-row\"><span id=\"b-gps-text\">Location check nahi hui</span></div>\n        <div class=\"gps-actions\"><button class=\"b-ghost sm\" id=\"b-gps-btn\" type=\"button\">\ud83d\udccd MERI LOCATION LO</button></div>\n        <div class=\"hint\" id=\"b-gps-addr\"></div>\n      </div>\n\n      <label>Purpose / Route</label>\n      <input id=\"b-route\" placeholder=\"Ranchi - Patratu - Ranchi\">\n\n      <div style=\"margin-top:16px\"><button class=\"b-green\" id=\"b-save\">SAVE MORNING</button></div>\n      <div class=\"msg\" id=\"b-msg\"></div>\n    </div>\n\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--purp" +
  "le)\"></span> Shaam - Night Closing</h2>\n      <label>Rider <span class=\"req\">*</span></label>\n      <select id=\"c-emp\"></select>\n      <div class=\"hint\" id=\"c-info\">Aaj ka morning meter: \u2014</div>\n\n      <label>Evening Meter Reading <span class=\"req\">*</span></label>\n      <input id=\"c-evening\" type=\"number\" step=\"0.01\" inputmode=\"decimal\" placeholder=\"4538.20\">\n\n      <label>Evening Meter Photo <span class=\"req\">*</span></label>\n      <input id=\"c-photo\" type=\"file\" accept=\"image/*\" capture=\"environment\" style=\"display:none\">\n      <div class=\"thumb\" id=\"c-photo-box\" onclick=\"document.getElementById('c-photo').click()\">Tap karke meter photo lo / chuno</div>\n\n      <label>\ud83d\udccd Evening Location</label>\n      <div class=\"gps\" id=\"c-gps\">\n        <div class=\"gps-row\"><span id=\"c-gps-text\">Location check nahi hui</span></div>\n        <div class=\"gps-actions\"><button class=\"b-ghost sm\" id=\"c-gps-btn\" type=\"button\">\ud83d\udccd MERI LOCATION LO</button></div>\n        <div class=\"hint\" id=\"c-gps-addr\"></div>" +
  "\n      </div>\n\n      <div class=\"total\" id=\"c-total\" style=\"display:none\">Total Distance<b id=\"c-total-val\">0.00 KM</b></div>\n\n      <div style=\"margin-top:16px\"><button class=\"b-purple\" id=\"c-save\">SAVE NIGHT CLOSING</button></div>\n      <div class=\"msg\" id=\"c-msg\"></div>\n    </div>\n  </section>\n\n  <!-- ============ REPORT ============ -->\n  <section id=\"tab-report\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--amber)\"></span> Aaj ki Attendance</h2>\n      <table id=\"r-att\"><thead><tr><th>Employee</th><th>Status</th><th>Location</th></tr></thead><tbody></tbody></table>\n      <div class=\"hint\" id=\"r-att-empty\">Aaj koi entry nahi.</div>\n    </div>\n\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--green)\"></span> Aaj ke Bike Log</h2>\n      <table id=\"r-bike\"><thead><tr><th>Rider</th><th>Morning</th><th>Evening</th><th>Total</th></tr></thead><tbody></tbody></table>\n      <div class=\"hint\" id=\"r-bike-empty\">Aaj koi bike en" +
  "try nahi.</div>\n    </div>\n\n    <div class=\"card\">\n      <h2>WhatsApp par bhejo</h2>\n      <div class=\"hint\">Poora aaj ka report ek message me. Group choose karne ka option khulega.</div>\n      <div style=\"margin-top:12px\"><button class=\"b-wa\" id=\"r-wa\">SHARE ON WHATSAPP</button></div>\n      <div style=\"margin-top:8px\"><button class=\"b-ghost\" id=\"r-refresh\">REFRESH</button></div>\n    </div>\n  </section>\n\n  <div class=\"who\" id=\"who\"></div>\n</div>\n\n<script>\nvar STATE = {\n  boot:null, today:null,\n  bikePhoto:null, bikeEveningPhoto:null, attPhoto:null,\n  gps: { att:null, bikeM:null, bikeE:null }\n};\n\n/* ------------------------------------------------------------------ GPS */\n/**\n * Phone se current location leta hai (accuracy ke saath) aur state me rakhta hai.\n * key: 'att' | 'bikeM' | 'bikeE'\n */\nfunction grabLocation(key, textId, boxId, addrId, btnId){\n  var btn = el(btnId), box = el(boxId), text = el(textId), addr = el(addrId);\n  if (!navigator.geolocation){\n    box.className = 'gps err" +
  "';\n    text.textContent = 'Is browser me location support nahi hai.';\n    return;\n  }\n  btn.disabled = true; btn.textContent = 'LOCATION AA RAHI HAI...';\n  box.className = 'gps';\n  text.textContent = 'GPS se location le rahe hain - 5-10 second lag sakte hain...';\n  navigator.geolocation.getCurrentPosition(function(pos){\n    var c = pos.coords;\n    STATE.gps[key] = { lat: c.latitude, lng: c.longitude, acc: Math.round(c.accuracy) };\n    box.className = 'gps ok';\n    text.innerHTML = '\u2705 <b>' + c.latitude.toFixed(5) + ', ' + c.longitude.toFixed(5) + '</b>' +\n                     '  (\u00b1' + Math.round(c.accuracy) + ' m)';\n    addr.textContent = 'Address app me dikhega aur sheet me save hoga.';\n    btn.disabled = false; btn.textContent = '\ud83d\udd04 LOCATION DOBARA LO';\n  }, function(err){\n    box.className = 'gps err';\n    var m = 'Location nahi mili.';\n    if (err.code === 1) m = 'Location ki permission band hai. Browser me Allow karo (lock icon > Location > Allow).';\n    if (err.code === 2) m = 'GPS" +
  " signal nahi mila. Khule aasman ke neeche try karo.';\n    if (err.code === 3) m = 'Location lene me time lag gaya. Dobara try karo.';\n    text.textContent = m;\n    btn.disabled = false; btn.textContent = '\ud83d\udccd MERI LOCATION LO';\n  }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });\n}\n\nfunction el(id){ return document.getElementById(id); }\nfunction esc(s){ return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];}); }\nfunction showMsg(id, text, ok){\n  var m = el(id); m.className = 'msg ' + (ok?'ok':'err'); m.textContent = text;\n}\n\n/* ---------------- tabs ---------------- */\ndocument.querySelectorAll('.tab').forEach(function(t){\n  t.addEventListener('click', function(){\n    document.querySelectorAll('.tab').forEach(function(x){ x.classList.remove('on'); });\n    t.classList.add('on');\n    ['attendance','bike','report'].forEach(function(n){\n      el('tab-'+n).classList.toggle('hide', n !== t.dataset.tab);\n    });\n    if" +
  " (t.dataset.tab === 'report') loadReport();\n  });\n});\n\n/* ---------------- photo pickers ---------------- */\nfunction wirePhoto(inputId, boxId, key, onChange){\n  el(inputId).addEventListener('change', function(e){\n    var f = e.target.files[0]; if(!f) return;\n    var r = new FileReader();\n    r.onload = function(){\n      // shrink big photos before upload\n      var img = new Image();\n      img.onload = function(){\n        var max = 1000, w = img.width, h = img.height;\n        if (w > max || h > max){ var s = Math.min(max/w, max/h); w = Math.round(w*s); h = Math.round(h*s); }\n        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;\n        cv.getContext('2d').drawImage(img, 0, 0, w, h);\n        var data = cv.toDataURL('image/jpeg', 0.72);\n        STATE[key] = data;\n        el(boxId).innerHTML = '<img src=\"' + data + '\">';\n        if (onChange) onChange();\n      };\n      img.src = r.result;\n    };\n    r.readAsDataURL(f);\n  });\n}\n\n/* ---------------- calc ----------" +
  "------ */\nfunction calcTotal(morningId, eveningId, boxId, valId){\n  var m = parseFloat(el(morningId).value), e = parseFloat(el(eveningId).value);\n  if (!isNaN(m) && !isNaN(e) && e >= m){\n    var t = Math.round((e - m) * 100) / 100;\n    el(valId).textContent = t.toFixed(2) + ' KM';\n    el(boxId).style.display = 'block';\n    return t;\n  }\n  el(boxId).style.display = 'none';\n  return null;\n}\n\n/* ---------------- init ---------------- */\nfunction init(){\n  el('sub').textContent = 'loading...';\n  google.script.run.withSuccessHandler(function(boot){\n    STATE.boot = boot;\n    var active = boot.employees.filter(function(e){ return e.active; });\n    var opts = active.map(function(e){\n      return '<option value=\"'+e.id+'\">'+esc(e.id)+' - '+esc(e.name)+'</option>';\n    }).join('');\n    el('a-emp').innerHTML = opts;\n    el('c-emp').innerHTML = opts;\n    el('b-emp').innerHTML = boot.bikes.map(function(e){\n      return '<option value=\"'+e.id+'\" data-bike=\"'+esc(e.bikeNo)+'\">'+esc(e.id)+' - '+esc(e" +
  ".name)+'</option>';\n    }).join('') || '<option value=\"\">koi bike rider nahi</option>';\n\n    el('sub').textContent = 'Aaj: ' + boot.today;\n    el('who').textContent = 'Logged in: ' + boot.user;\n\n    wirePhoto('a-photo','a-photo-box','attPhoto');\n    el('a-gps-btn').addEventListener('click', function(){\n      grabLocation('att', 'a-gps-text', 'a-gps', 'a-gps-addr', 'a-gps-btn');\n    });\n    el('b-gps-btn').addEventListener('click', function(){\n      grabLocation('bikeM', 'b-gps-text', 'b-gps', 'b-gps-addr', 'b-gps-btn');\n    });\n    el('c-gps-btn').addEventListener('click', function(){\n      grabLocation('bikeE', 'c-gps-text', 'c-gps', 'c-gps-addr', 'c-gps-btn');\n    });\n\n    // employee badalne par uski detail dikhao\n    el('a-emp').addEventListener('change', showEmpInfo);\n    showEmpInfo();\n\n    // page khulte hi location maango (attendance ke liye)\n    grabLocation('att', 'a-gps-text', 'a-gps', 'a-gps-addr', 'a-gps-btn');\n    wirePhoto('b-photo','b-photo-box','bikePhoto');\n    wirePh" +
  "oto('c-photo','c-photo-box','bikeEveningPhoto');\n    loadReport();\n  }).withFailureHandler(function(err){\n    el('sub').textContent = 'Error: ' + err.message;\n  }).getBootstrap();\n}\n\nfunction showEmpInfo(){\n  var id = el('a-emp').value;\n  var e = (STATE.boot ? STATE.boot.employees : []).filter(function(x){ return x.id === id; })[0];\n  el('a-emp-info').textContent = e\n    ? (e.bike ? '\ud83c\udfcd\ufe0f Company bike: ' + (e.bikeNo || 'number nahi bhara') : '\ud83d\udeab Company bike nahi') +\n      (e.place ? '  |  ' + e.place : '')\n    : '\u2014';\n}\n\n/* ---------------- attendance save ---------------- */\nel('a-morning').addEventListener('input', function(){ calcTotal('a-morning','a-evening','a-total','a-total-val'); });\nel('a-evening').addEventListener('input', function(){ calcTotal('a-morning','a-evening','a-total','a-total-val'); });\n\nel('a-save').addEventListener('click', function(){\n  var btn = el('a-save');\n\n  if (!STATE.attPhoto){\n    showMsg('a-msg', 'Selfie zaroori hai - \"Tap karke selfie lo\" par tap karo.', " +
  "false);\n    return;\n  }\n  if (!STATE.gps.att){\n    showMsg('a-msg', 'Location zaroori hai - \"MERI LOCATION LO\" dabao.', false);\n    return;\n  }\n\n  btn.disabled = true; btn.textContent = 'SAVING...';\n  var data = {\n    employeeId: el('a-emp').value,\n    status: el('a-status').value,\n    morningMeter: el('a-morning').value,\n    eveningMeter: el('a-evening').value,\n    note: el('a-note').value,\n    photo: STATE.attPhoto,\n    gps: STATE.gps.att\n  };\n  google.script.run.withSuccessHandler(function(res){\n    btn.disabled = false; btn.textContent = 'SAVE ATTENDANCE';\n    if (res && res.ok){\n      var extra = res.total ? ' Total distance: ' + res.total.toFixed(2) + ' KM.' : '';\n      showMsg('a-msg','Save ho gaya. Selfie + location dono sheet me aa gaye.' + extra +\n        (res.address ? '  \ud83d\udccd ' + res.address : ''), true);\n      el('a-note').value = ''; el('a-photo').value = '';\n      el('a-photo-box').innerHTML = '\ud83d\udcf7 Tap karke selfie lo'; STATE.attPhoto = null;\n      loadReport();\n    } else {\n" +
  "      showMsg('a-msg', (res && res.error) || 'Save nahi hua.', false);\n    }\n  }).withFailureHandler(function(err){\n    btn.disabled = false; btn.textContent = 'SAVE ATTENDANCE';\n    showMsg('a-msg', err.message, false);\n  }).saveAttendance(data);\n});\n\n/* ---------------- bike morning ---------------- */\nel('b-emp').addEventListener('change', function(){\n  var o = el('b-emp').selectedOptions[0];\n  el('b-bikeno').value = o ? (o.dataset.bike || '') : '';\n});\n\nel('b-save').addEventListener('click', function(){\n  var btn = el('b-save'); btn.disabled = true; btn.textContent = 'SAVING...';\n  if (!el('b-morning').value){ btn.disabled=false; btn.textContent='SAVE MORNING'; return showMsg('b-msg','Morning meter reading daalein.', false); }\n  if (!STATE.bikePhoto){ btn.disabled=false; btn.textContent='SAVE MORNING'; return showMsg('b-msg','Morning photo zaroori hai.', false); }\n\n  var data = {\n    employeeId: el('b-emp').value,\n    bikeNo: el('b-bikeno').value,\n    morningMeter: el('b-morning')." +
  "value,\n    route: el('b-route').value,\n    photo: STATE.bikePhoto,\n    gps: STATE.gps.bikeM\n  };\n  google.script.run.withSuccessHandler(function(res){\n    btn.disabled = false; btn.textContent = 'SAVE MORNING';\n    if (res && res.ok){\n      showMsg('b-msg','Morning save ho gaya. Shaam ko \"Night Closing\" me evening reading daalein.', true);\n      el('b-morning').value=''; el('b-route').value=''; el('b-photo').value='';\n      el('b-photo-box').innerHTML='Tap karke photo lo / chuno'; STATE.bikePhoto=null;\n      loadReport();\n    } else showMsg('b-msg', (res && res.error) || 'Save nahi hua.', false);\n  }).withFailureHandler(function(err){\n    btn.disabled = false; btn.textContent = 'SAVE MORNING'; showMsg('b-msg', err.message, false);\n  }).saveBikeMorning(data);\n});\n\n/* ---------------- bike evening ---------------- */\nfunction refreshClosingPreview(){\n  var mon = parseFloat(STATE.bikeMorning);\n  var eve = parseFloat(el('c-evening').value);\n  if (!isNaN(mon) && !isNaN(eve) && eve >= mon){\n" +
  "    el('c-total-val').textContent = (Math.round((eve - mon) * 100) / 100).toFixed(2) + ' KM';\n    el('c-total').style.display = 'block';\n  } else {\n    el('c-total').style.display = 'none';\n  }\n}\n\nel('c-evening').addEventListener('input', refreshClosingPreview);\nel('c-emp').addEventListener('change', function(){\n  var row = (STATE.bikes || []).filter(function(b){ return b.emp === el('c-emp').value; })[0];\n  STATE.bikeMorning = row ? row.morning : null;\n  el('c-info').textContent = row\n    ? 'Aaj ka morning meter: ' + row.morning + (row.closed ? '  |  shaam already close ho chuka hai' : '')\n    : 'Aaj ka morning log nahi mila - pehle morning entry karein.';\n  refreshClosingPreview();\n});\n\nel('c-save').addEventListener('click', function(){\n  var btn = el('c-save'); btn.disabled = true; btn.textContent = 'SAVING...';\n  if (!el('c-evening').value){ btn.disabled=false; btn.textContent='SAVE NIGHT CLOSING'; return showMsg('c-msg','Evening reading daalein.', false); }\n  var data = {\n    emplo" +
  "yeeId: el('c-emp').value,\n    eveningMeter: el('c-evening').value,\n    photo: STATE.bikeEveningPhoto,\n    gps: STATE.gps.bikeE\n  };\n  google.script.run.withSuccessHandler(function(res){\n    btn.disabled = false; btn.textContent = 'SAVE NIGHT CLOSING';\n    if (res && res.ok){\n      showMsg('c-msg','Close ho gaya. Total distance: ' + Number(res.total).toFixed(2) + ' KM', true);\n      el('c-evening').value=''; el('c-photo').value='';\n      el('c-photo-box').innerHTML='Tap karke photo lo / chuno'; STATE.bikeEveningPhoto=null;\n      el('c-total').style.display='none';\n      loadReport();\n    } else showMsg('c-msg', (res && res.error) || 'Save nahi hua.', false);\n  }).withFailureHandler(function(err){\n    btn.disabled = false; btn.textContent = 'SAVE NIGHT CLOSING'; showMsg('c-msg', err.message, false);\n  }).saveBikeEvening(data);\n});\n\n/* ---------------- report ---------------- */\nfunction nameOf(id){\n  if (!STATE.boot) return id;\n  for (var i=0;i<STATE.boot.employees.length;i++){\n    if (S" +
  "TATE.boot.employees[i].id === String(id)) return STATE.boot.employees[i].name;\n  }\n  return id;\n}\nfunction pill(status){\n  var cls = 'p-present';\n  if (/Absent/i.test(status)) cls='p-absent';\n  else if (/Leave|Half/i.test(status)) cls='p-leave';\n  return '<span class=\"pill '+cls+'\">'+esc(status)+'</span>';\n}\n\nfunction loadReport(){\n  google.script.run.withSuccessHandler(function(r){\n    STATE.today = r;\n    var body = el('r-att').querySelector('tbody');\n    body.innerHTML = r.attendance.map(function(a){\n      var loc = '';\n      if (a.lat !== '' && a.lng !== ''){\n        var map = 'https://www.google.com/maps?q=' + a.lat + ',' + a.lng;\n        loc = '<a href=\"'+map+'\" target=\"_blank\" style=\"color:var(--blue);font-weight:700\">\ud83d\udccd ' +\n              Number(a.lat).toFixed(4) + ', ' + Number(a.lng).toFixed(4) + '</a>';\n        if (a.accuracy) loc += '<div class=\"hint\" style=\"margin:2px 0 0\">\u00b1' + a.accuracy + ' m</div>';\n      } else loc = '<span class=\"hint\">\u2014</span>';\n      return '<tr><td>'" +
  "+esc(nameOf(a.emp))+'</td><td>'+pill(a.status)+'</td><td>'+loc+'</td></tr>';\n    }).join('');\n    el('r-att-empty').style.display = r.attendance.length ? 'none' : 'block';\n\n    var bb = el('r-bike').querySelector('tbody');\n    bb.innerHTML = r.bikes.map(function(b){\n      var m = b.morning===''?'\u2014':Number(b.morning).toFixed(2);\n      var e = b.closed?Number(b.evening).toFixed(2):'\u2014';\n      var t = b.closed?'<span class=\"pill p-closed\">'+Number(b.total).toFixed(2)+' KM</span>':'<span class=\"pill p-pending\">pending</span>';\n      return '<tr><td>'+esc(nameOf(b.emp))+'</td><td>'+m+'</td><td>'+e+'</td><td>'+t+'</td></tr>';\n    }).join('');\n    el('r-bike-empty').style.display = r.bikes.length ? 'none' : 'block';\n\n    // prefill night-closing with the selected rider's morning reading\n    STATE.bikes = r.bikes;\n    var sel = (STATE.bikes || []).filter(function(b){ return b.emp === el('c-emp').value; })[0] || STATE.bikes[0];\n    STATE.bikeMorning = sel ? sel.morning : null;\n    el('c-info').t" +
  "extContent = sel\n      ? 'Aaj ka morning meter: ' + sel.morning + (sel.closed ? '  |  shaam already close ho chuka hai' : '')\n      : 'Aaj ka morning log nahi mila - pehle morning entry karein.';\n    refreshClosingPreview();\n  }).withFailureHandler(function(err){\n    console.log(err);\n  }).getToday();\n}\n\nel('r-refresh').addEventListener('click', loadReport);\n\nel('r-wa').addEventListener('click', function(){\n  if (!STATE.today){ return; }\n  var lines = ['*AVS Attendance Report*', 'Date: ' + STATE.today.today, ''];\n  STATE.today.attendance.forEach(function(a){\n    var loc = (a.lat !== '' && a.lng !== '') ? ('  \ud83d\udccd https://www.google.com/maps?q=' + a.lat + ',' + a.lng) : '';\n    lines.push('- ' + nameOf(a.emp) + ': ' + a.status + loc);\n  });\n  if (STATE.today.bikes.length){\n    lines.push('', '*Bike Meter*');\n    STATE.today.bikes.forEach(function(b){\n      lines.push('- ' + nameOf(b.emp) + ': ' + (b.closed ? (Number(b.total).toFixed(2) + ' KM') : ('morning ' + b.morning + ', closing pendin" +
  "g')));\n    });\n  }\n  var text = lines.join('\\n');\n  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');\n});\n\ninit();\n</script>\n</body>\n</html>\n";

/* ============================================================================
 *  END OF FILE - agar aapko ye line dikh rahi hai to poora code paste hua hai.
 *  Agar nahi dikh rahi -> Ctrl+A karke Delete, phir poora code dobara paste karo.
 * ==========================================================================*/
