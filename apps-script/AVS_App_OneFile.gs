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
var SHEET_LEAVE = 'LeaveRequests';
var PHOTO_FOLDER = 'AVS Attendance Photos';
var APP_VERSION = '2.1';
var SHEET_HOLIDAYS = 'Holidays';
var SHEET_DISTRICTS = 'Districts';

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

function touchAdmin_(whoEmail) {
  try {
    var sh = sheet_(SHEET_ADMINS);
    var emails = rows_(SHEET_ADMINS);
    var me = whoEmail || userEmail_();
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

/* ------------------------------------------------------- sessions + PIN */
/**
 * Login session 6 ghante ke liye cache me rakhte hain.
 * token = random id; cache me { emp: 'AVS_JH_001'|'', admin: true|false, name: '' }
 */
var SESSION_HOURS = 6;

function token_() {
  return 'avs_' + Utilities.getUuid().replace(/-/g, '');
}

function sessionSet_(token, sess) {
  CacheService.getScriptCache().put('S:' + token, JSON.stringify(sess), SESSION_HOURS * 3600);
}

function sessionGet_(token) {
  if (!token) return null;
  var raw = CacheService.getScriptCache().get('S:' + token);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

/** PIN check - Employees!AppPIN (L/M columns) aur Admins!AppPIN (G) */
/** admin PIN match -> session object (warna null) */
function adminByPin_(pin) {
  var admins = rows_(SHEET_ADMINS);
  for (var i = 0; i < admins.length; i++) {
    var a = admins[i];
    if (String(a.AppPIN || '').trim() === String(pin) &&
        String(a.AdminStatus || 'Active').toLowerCase() !== 'inactive') {
      return { admin: true, emp: '', name: String(a.AdminName || 'Admin'), email: String(a.Email || '') };
    }
  }
  return null;
}

/** employee + PIN match -> session object (warna null) */
function employeeByPin_(pin, empId) {
  var emps = rows_(SHEET_EMPLOYEES);
  for (var j = 0; j < emps.length; j++) {
    var e = emps[j];
    if (empId && String(e.EmployeeID) !== String(empId)) continue;
    if (!String(e.AppPIN || '').trim()) continue;
    if (String(e.AppPIN).trim() !== String(pin)) continue;
    if (String(e.EmploymentStatus || 'Active').toLowerCase() === 'inactive') {
      throw new Error('Ye employee Inactive hai. Admin se baat karein.');
    }
    return {
      admin: false,
      emp: String(e.EmployeeID),
      name: String(e.EmployeeName || e.EmployeeID),
      email: String(e.Email || '')
    };
  }
  return null;
}

function startSession_(sess) {
  var t = token_();
  sessionSet_(t, sess);
  if (sess.admin) touchAdmin_(sess.email);
  return { ok: true, token: t, session: sess };
}

/** naam + PIN (employee) ya sirf admin PIN */
function login(data) {
  var pin = String((data && data.pin) || '').trim();
  var empId = String((data && data.employeeId) || '').trim();
  if (!pin) throw new Error('PIN daalein.');

  var a = adminByPin_(pin);
  if (a && !empId) return startSession_(a);

  if (empId) {
    var e = employeeByPin_(pin, empId);
    if (e) return startSession_(e);
    throw new Error('Employee ya PIN galat hai.');
  }

  throw new Error('PIN galat hai. Pehle apna naam chuno, phir PIN daalo. (Admin sirf PIN se login karta hai.)');
}

/**
 * Sirf PIN se login - phone ke keypad se (naam chunne ki zarurat nahi).
 * Admin PIN pehle check hota hai, phir employee PIN.
 */
function loginByPin(pin) {
  pin = String(pin || '').trim();
  if (!pin) throw new Error('PIN daalein.');
  var a = adminByPin_(pin);
  if (a) return startSession_(a);
  var e = employeeByPin_(pin, '');
  if (e) return startSession_(e);
  throw new Error('PIN galat hai. Dobara try karo ya admin se naya PIN lo.');
}

/** page khulte hi purana token zinda hai ya nahi */
function resumeSession(token) {
  var s = sessionGet_(token);
  if (!s) return { ok: false };
  return { ok: true, session: s };
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove('S:' + token);
  return { ok: true };
}

/** admin-only kaam ke liye guard */
function mustAdmin_(token) {
  var s = sessionGet_(token);
  if (!s || !s.admin) throw new Error('Sirf admin ye kar sakta hai - admin PIN se login karo.');
  return s;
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
    version: APP_VERSION,
    user: userEmail_(),
    bikes: employees.filter(function (e) { return e.bike && e.active; }),
    districts: rows_('Districts')
      .filter(function (d) { return d.DistrictID && String(d.Active || 'Yes').toLowerCase() !== 'no'; })
      .map(function (d) {
        return {
          id: String(d.DistrictID),
          name: String(d.DistrictName || d.DistrictID)
        };
      })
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
function saveAttendance(token, data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!data || !data.employeeId) throw new Error('Employee select karein.');
    var sess = sessionGet_(token);
    if (!sess) throw new Error('Login expire ho gaya - page refresh karke dobara login karo.');
    if (!sess.admin && sess.emp && String(sess.emp) !== String(data.employeeId)) {
      throw new Error('Aap sirf apni hi attendance laga sakte hain (' + sess.emp + ').');
    }
    // admin purani date par manual entry kar sakta hai, baaki aaj hi
    var today = (sess.admin && data.date) ? normDate_(data.date) : todayStr_();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error('Date galat hai (yyyy-mm-dd).');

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

    // employee ke liye selfie + GPS dono server par bhi zaroori (client bypass na ho)
    if (!sess.admin) {
      if (!data.photo) throw new Error('Selfie zaroori hai - photo ke bina attendance save nahi hoti.');
      if (lat === '' || lng === '') throw new Error('GPS location zaroori hai - "Meri location lo" dabao.');
    }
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
        case 'EntryMode': return sess.admin ? (data.entryMode || 'Admin Manual') : 'App Entry';
        case 'MarkedByEmail': return sess.email || userEmail_();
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
    if (sess.admin) touchAdmin_(sess.email);
    return { ok: true, total: total, photo: photoUrl, today: today, address: address };
  } finally {
    lock.releaseLock();
  }
}

function saveBikeMorning(token, data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!data || !data.employeeId) throw new Error('Rider select karein.');
    var sess = sessionGet_(token);
    if (!sess) throw new Error('Login expire ho gaya - page refresh karke dobara login karo.');
    if (!sess.admin && sess.emp && String(sess.emp) !== String(data.employeeId)) {
      throw new Error('Aap sirf apna hi bike log bhar sakte hain.');
    }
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
        case 'MarkedByEmail': return sess.email || userEmail_();
        case 'EntryTimestamp': return now_();
        case 'ApprovalStatus': return 'Pending';
        case 'Notes': return data.notes || '';
        default: return '';
      }
    });
    sheet.appendRow(row);
    if (sess.admin) touchAdmin_(sess.email);
    return { ok: true, photo: photoUrl, today: today };
  } finally {
    lock.releaseLock();
  }
}

/** night closing: update today's row for this rider */
function saveBikeEvening(token, data) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!data || !data.employeeId) throw new Error('Rider select karein.');
    var sess = sessionGet_(token);
    if (!sess) throw new Error('Login expire ho gaya - page refresh karke dobara login karo.');
    if (!sess.admin && sess.emp && String(sess.emp) !== String(data.employeeId)) {
      throw new Error('Aap sirf apna hi bike log close kar sakte hain.');
    }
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
    if (data.fuel !== undefined && data.fuel !== '') {
      sh.getRange(rec._row, col_(SHEET_BIKE, 'FuelAmount')).setValue(Number(data.fuel));
    }

    return { ok: true, total: total, photo: photoUrl, morning: morning, today: today };
  } finally {
    lock.releaseLock();
  }
}


/* ================================================== ADMIN: dashboard */
/** Mahine ka summary + district chart data (sirf admin) */
function getDashboard(token, month) {
  mustAdmin_(token);

  var t = new Date();
  var ym = month || Utilities.formatDate(t, Session.getScriptTimeZone(), 'yyyy-MM');
  var att = rows_(SHEET_ATTENDANCE).filter(function (r) {
    return String(normDate_(r.AttendanceDate)).indexOf(ym) === 0;
  });
  var bikes = rows_(SHEET_BIKE).filter(function (r) {
    return String(normDate_(r.ReadingDate)).indexOf(ym) === 0;
  });

  // employee -> district
  var empMap = {};
  var distName = {};
  rows_(SHEET_EMPLOYEES).forEach(function (e) { empMap[String(e.EmployeeID)] = String(e.District || ''); });
  rows_('Districts').forEach(function (d) { distName[String(d.DistrictID)] = String(d.DistrictName || d.DistrictID); });

  // status counts
  var statusCount = {};
  att.forEach(function (r) {
    var s = String(r.AttendanceStatus || '');
    statusCount[s] = (statusCount[s] || 0) + 1;
  });

  // district x status  (chart ke liye)
  var district = {};
  att.forEach(function (r) {
    var dId = empMap[String(r.EmployeeID)] || '(none)';
    var dName = distName[dId] || dId;
    if (!district[dName]) district[dName] = {};
    var st = String(r.AttendanceStatus || '');
    district[dName][st] = (district[dName][st] || 0) + 1;
  });

  // bike total km
  var totalKm = 0, pendingClose = 0, pendingVerify = 0;
  bikes.forEach(function (r) {
    totalKm += Number(r.TotalDistance || 0);
    var closed = r.EveningMeterReading !== '' && r.EveningMeterReading !== null && r.EveningMeterReading !== undefined;
    if (!closed) pendingClose++;
    if (String(r.ApprovalStatus || 'Pending') === 'Pending') pendingVerify++;
  });

  var today = todayStr_();
  var todayRows = att.filter(function (r) { return normDate_(r.AttendanceDate) === today; });

  return {
    month: ym,
    totals: {
      entries: att.length,
      today: todayRows.length,
      present: statusCount['Present'] || 0,
      absent: statusCount['Absent'] || 0,
      leave: statusCount['Approved Leave'] || 0,
      halfday: statusCount['Half Day'] || 0,
      bikeRows: bikes.length,
      totalKm: Math.round(totalKm * 100) / 100,
      pendingClose: pendingClose,
      pendingVerify: pendingVerify
    },
    statusCount: statusCount,
    district: district,
    staff: rows_(SHEET_EMPLOYEES).filter(function (e) {
      return String(e.EmploymentStatus || 'Active').toLowerCase() !== 'inactive';
    }).length
  };
}

/* ================================================== A3: bike approval */
function getPendingBikes(token) {
  mustAdmin_(token);
  var empName = {};
  rows_(SHEET_EMPLOYEES).forEach(function (e) { empName[String(e.EmployeeID)] = String(e.EmployeeName || e.EmployeeID); });
  return rows_(SHEET_BIKE)
    .filter(function (r) { return String(r.ApprovalStatus || 'Pending') === 'Pending'; })
    .map(function (r) {
      return {
        row: r._row,
        emp: String(r.EmployeeID),
        name: empName[String(r.EmployeeID)] || String(r.EmployeeID),
        date: normDate_(r.ReadingDate),
        bikeNo: String(r.BikeNumber || ''),
        morning: r.MorningMeterReading,
        evening: r.EveningMeterReading,
        total: r.TotalDistance,
        route: String(r.PurposeOrRoute || ''),
        photo: String(r.MorningMeterPhoto || '').split('\n').pop(),
        closed: r.EveningMeterReading !== '' && r.EveningMeterReading !== null && r.EveningMeterReading !== undefined
      };
    })
    .reverse()
    .slice(0, 100);
}

function setBikeApproval(token, row, status, note) {
  mustAdmin_(token);
  if (['Verified', 'Rejected', 'Pending'].indexOf(status) < 0) throw new Error('Status galat hai.');
  var sh = sheet_(SHEET_BIKE);
  var r = Number(row);
  if (!r || r < 2) throw new Error('Row galat hai.');
  sh.getRange(r, col_(SHEET_BIKE, 'ApprovalStatus')).setValue(status);
  if (note) {
    var cur = sh.getRange(r, col_(SHEET_BIKE, 'Notes')).getValue();
    sh.getRange(r, col_(SHEET_BIKE, 'Notes')).setValue((cur ? cur + ' | ' : '') + status + ': ' + note);
  }
  return { ok: true, status: status };
}

/* ================================================== B: leave requests */
function submitLeave(token, data) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire - dobara login karo.');
  if (!data || !data.leaveType || !data.startDate || !data.endDate) throw new Error('Leave type, start aur end date daalein.');
  if (String(data.endDate) < String(data.startDate)) throw new Error('End date start date se pehle nahi ho sakti.');
  var emp = sess.admin ? String(data.employeeId || '') : String(sess.emp || '');
  if (!emp) throw new Error('Employee chuno.');

  var sheet = sheet_(SHEET_LEAVE);
  var head = headers_(SHEET_LEAVE);
  var row = head.map(function (h) {
    switch (h) {
      case 'LeaveRequestID': return 'LV_' + Utilities.getUuid().replace(/-/g, '').substring(0, 10).toUpperCase();
      case 'EmployeeID': return emp;
      case 'LeaveType': return data.leaveType;
      case 'StartDate': return data.startDate;
      case 'EndDate': return data.endDate;
      case 'Reason': return data.reason || '';
      case 'RequestStatus': return 'Pending';
      case 'ApproverEmail': return '';
      case 'DecisionDate': return '';
      case 'AdminNote': return '';
      default: return '';
    }
  });
  sheet.appendRow(row);
  return { ok: true };
}

function getLeaves(token) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire - dobara login karo.');
  var empName = {};
  rows_(SHEET_EMPLOYEES).forEach(function (e) { empName[String(e.EmployeeID)] = String(e.EmployeeName || e.EmployeeID); });

  var list = rows_(SHEET_LEAVE).map(function (r) {
    return {
      row: r._row,
      id: String(r.LeaveRequestID || ''),
      emp: String(r.EmployeeID),
      name: empName[String(r.EmployeeID)] || String(r.EmployeeID),
      type: String(r.LeaveType || ''),
      start: normDate_(r.StartDate),
      end: normDate_(r.EndDate),
      reason: String(r.Reason || ''),
      status: String(r.RequestStatus || 'Pending'),
      note: String(r.AdminNote || '')
    };
  });

  if (!sess.admin) list = list.filter(function (x) { return x.emp === sess.emp; });
  return { admin: !!sess.admin, leaves: list.reverse().slice(0, 200) };
}

function decideLeave(token, row, status, note) {
  var sess = mustAdmin_(token);
  if (['Approved', 'Rejected', 'Pending'].indexOf(status) < 0) throw new Error('Status galat hai.');
  var sh = sheet_(SHEET_LEAVE);
  var r = Number(row);
  if (!r || r < 2) throw new Error('Row galat hai.');
  sh.getRange(r, col_(SHEET_LEAVE, 'RequestStatus')).setValue(status);
  sh.getRange(r, col_(SHEET_LEAVE, 'ApproverEmail')).setValue(sess.email || '');
  sh.getRange(r, col_(SHEET_LEAVE, 'DecisionDate')).setValue(todayStr_());
  if (note) sh.getRange(r, col_(SHEET_LEAVE, 'AdminNote')).setValue(note);

  // Approved leave -> agar us date me attendance absent hai to approve leave kar do
  if (status === 'Approved') {
    try {
      var lv = rows_(SHEET_LEAVE).filter(function (x) { return x._row === r; })[0];
      if (lv) {
        var emp = String(lv.EmployeeID);
        var s0 = normDate_(lv.StartDate), e0 = normDate_(lv.EndDate);
        var att = sheet_(SHEET_ATTENDANCE);
        var arows = rows_(SHEET_ATTENDANCE);
        arows.forEach(function (a) {
          var d = normDate_(a.AttendanceDate);
          if (String(a.EmployeeID) === emp && d >= s0 && d <= e0 &&
              ['Absent', 'Present', 'Half Day'].indexOf(String(a.AttendanceStatus)) >= 0) {
            att.getRange(a._row, col_(SHEET_ATTENDANCE, 'AttendanceStatus')).setValue('Approved Leave');
            att.getRange(a._row, col_(SHEET_ATTENDANCE, 'EntryMode')).setValue('Correction');
            att.getRange(a._row, col_(SHEET_ATTENDANCE, 'ReasonOrNote'))
               .setValue('Leave approved (' + String(lv.LeaveType || '') + ')');
          }
        });
      }
    } catch (e) { /* leave apply ho gayi, attendance sync fail hua - report me dikhega */ }
  }
  return { ok: true, status: status };
}

/* ================================================== B: holidays */
function getHolidays() {
  var tz = Session.getScriptTimeZone();
  return rows_('Holidays')
    .filter(function (h) { return h.HolidayDate; })
    .map(function (h) {
      return {
        date: normDate_(h.HolidayDate),
        name: String(h.HolidayName || ''),
        type: String(h.HolidayType || ''),
        working: isYes_(h.IsWorkingDay),
        notes: String(h.Notes || '')
      };
    })
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
    .slice(0, 60);
}

/* ================================================== B: admin corrections */
/** admin ke liye mahine ki attendance list (edit karne ke liye) */
function getMonthAttendance(token, month, employeeId) {
  mustAdmin_(token);
  var t = new Date();
  var ym = month || Utilities.formatDate(t, Session.getScriptTimeZone(), 'yyyy-MM');
  var empName = {};
  rows_(SHEET_EMPLOYEES).forEach(function (e) { empName[String(e.EmployeeID)] = String(e.EmployeeName || e.EmployeeID); });

  return rows_(SHEET_ATTENDANCE)
    .filter(function (r) {
      var d = normDate_(r.AttendanceDate);
      return d.indexOf(ym) === 0 && (!employeeId || String(r.EmployeeID) === String(employeeId));
    })
    .map(function (r) {
      return {
        row: r._row,
        date: normDate_(r.AttendanceDate),
        emp: String(r.EmployeeID),
        name: empName[String(r.EmployeeID)] || String(r.EmployeeID),
        status: String(r.AttendanceStatus || ''),
        mode: String(r.EntryMode || ''),
        total: r.TotalDistance,
        note: String(r.ReasonOrNote || '')
      };
    })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; })
    .slice(0, 300);
}

/** admin ek row ki attendance theek kare */
function correctAttendance(token, row, status, note) {
  mustAdmin_(token);
  var sh = sheet_(SHEET_ATTENDANCE);
  var r = Number(row);
  if (!r || r < 2) throw new Error('Row galat hai.');
  if (status) sh.getRange(r, col_(SHEET_ATTENDANCE, 'AttendanceStatus')).setValue(status);
  sh.getRange(r, col_(SHEET_ATTENDANCE, 'EntryMode')).setValue('Correction');
  if (note !== undefined && note !== null) {
    sh.getRange(r, col_(SHEET_ATTENDANCE, 'ReasonOrNote')).setValue(note);
  }
  return { ok: true };
}

/* ================================================== self-service (employee) */
/**
 * Mahine ke special days: Holidays (HolidayDate) + Sunday.
 * { '2026-12-06': 'Sunday', '2026-01-26': 'Republic Day' }
 */
function specialDays_(ym) {
  var out = {};
  try {
    rows_(SHEET_HOLIDAYS).forEach(function (h) {
      var d = normDate_(h.HolidayDate);
      if (!d || String(d).indexOf(ym) !== 0) return;
      if (String(h.IsWorkingDay || 'No').toLowerCase() === 'yes') return; // working day = normal din
      out[d] = String(h.HolidayName || h.HolidayType || 'Holiday');
    });
  } catch (e) { /* Holidays tab na ho to chalta hai */ }

  var parts = String(ym).split('-');
  var y = Number(parts[0]), m = Number(parts[1]);
  if (y && m) {
    var days = new Date(y, m, 0).getDate();
    for (var d = 1; d <= days; d++) {
      if (new Date(y, m - 1, d).getDay() === 0) {   // 0 = Sunday
        var key = ym + '-' + ('0' + d).slice(-2);
        if (!out[key]) out[key] = 'Sunday';
      }
    }
  }
  return out;
}

/** Mera mahina: apni attendance + bike + leaves + summary (employee bhi dekh sakta hai) */
function getMyMonth(token, month, employeeId) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire ho gaya - page refresh karke dobara login karo.');
  var empId = sess.admin ? String(employeeId || '') : String(sess.emp || '');
  if (!empId) throw new Error('Employee select karein.');

  var t = new Date();
  var ym = month || Utilities.formatDate(t, Session.getScriptTimeZone(), 'yyyy-MM');

  var special = specialDays_(ym);
  var att = rows_(SHEET_ATTENDANCE)
    .filter(function (r) {
      return tzDate_(r.AttendanceDate).indexOf(ym) === 0 && String(r.EmployeeID) === empId;
    })
    .map(function (r) {
      return {
        date: tzDate_(r.AttendanceDate),
        status: String(r.AttendanceStatus || ''),
        mode: String(r.EntryMode || ''),
        total: r.TotalDistance,
        note: String(r.ReasonOrNote || '')
      };
    });
  var marked = {};
  att.forEach(function (a) { marked[a.date] = a; });

  // kitne din (aaj tak) nikal gaye
  var parts = String(ym).split('-');
  var y = Number(parts[0]), m = Number(parts[1]);
  var todayKey = todayStr_();
  var isThisMonth = todayKey.indexOf(ym) === 0;
  var lastDay = isThisMonth ? Number(todayKey.substring(8, 10)) : new Date(y, m, 0).getDate();

  var summary = { present: 0, absent: 0, leave: 0, halfday: 0, other: 0, km: 0, workdays: 0 };
  var days = [];
  for (var d = 1; d <= lastDay; d++) {
    var key = ym + '-' + ('0' + d).slice(-2);
    var rec = marked[key];
    var sp = special[key];
    var row = { date: key, day: d, status: '', special: sp || '', marked: !!rec, total: rec ? rec.total : '' };

    if (rec) {
      row.status = rec.status;
      if (/^present$/i.test(rec.status) || /sunday duty|holiday duty/i.test(rec.status)) summary.present++;
      else if (/absent/i.test(rec.status)) summary.absent++;
      else if (/leave/i.test(rec.status)) summary.leave++;
      else if (/half/i.test(rec.status)) summary.halfday++;
      else summary.other++;
      if (rec.total !== '' && rec.total !== null && rec.total !== undefined) summary.km += Number(rec.total || 0);
    } else if (sp && sp !== 'Sunday') {
      row.status = 'Holiday';
    } else if (sp === 'Sunday') {
      row.status = 'Sunday';
    } else {
      row.status = 'Not marked';
      summary.workdays++;
    }
    days.push(row);
  }

  var bikes = rows_(SHEET_BIKE)
    .filter(function (r) {
      return tzDate_(r.ReadingDate).indexOf(ym) === 0 && String(r.EmployeeID) === empId;
    })
    .map(function (r) {
      return {
        date: tzDate_(r.ReadingDate),
        morning: r.MorningMeterReading,
        evening: r.EveningMeterReading,
        total: r.TotalDistance,
        fuel: r.FuelAmount,
        approval: String(r.ApprovalStatus || 'Pending')
      };
    })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; });

  var bikeKm = 0;
  bikes.forEach(function (b) { bikeKm += Number(b.total || 0); });

  var leaves = rows_(SHEET_LEAVE)
    .filter(function (r) { return String(r.EmployeeID) === empId; })
    .map(function (r) {
      return {
        row: r._row,
        type: String(r.LeaveType || ''),
        start: normDate_(r.StartDate),
        end: normDate_(r.EndDate),
        status: String(r.RequestStatus || 'Pending'),
        reason: String(r.Reason || ''),
        note: String(r.AdminNote || '')
      };
    })
    .reverse();

  var emp = rows_(SHEET_EMPLOYEES).filter(function (e) { return String(e.EmployeeID) === empId; })[0] || {};

  return {
    month: ym,
    employeeId: empId,
    name: String(emp.EmployeeName || empId),
    district: String(emp.District || ''),
    bike: isYes_(emp.HasCompanyBike),
    bikeNo: String(emp.AssignedBikeNo || ''),
    days: days,
    summary: summary,
    bikeKm: Math.round(bikeKm * 100) / 100,
    bikes: bikes,
    leaves: leaves
  };
}

/** Saal bhar ka Total KM (mahina-wise) */
function getMyYear(token, employeeId) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire ho gaya.');
  var empId = sess.admin ? String(employeeId || '') : String(sess.emp || '');
  if (!empId) throw new Error('Employee select karein.');
  var year = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy');
  var out = [];
  for (var m = 1; m <= 12; m++) {
    out.push({ month: year + '-' + ('0' + m).slice(-2), km: 0 });
  }
  var idx = {};
  out.forEach(function (o, i) { idx[o.month] = i; });

  rows_(SHEET_BIKE).forEach(function (r) {
    if (String(r.EmployeeID) !== empId) return;
    var d = tzDate_(r.ReadingDate);
    if (String(d).indexOf(year) !== 0) return;
    var i = idx[String(d).substring(0, 7)];
    if (i === undefined) return;
    out[i].km += Number(r.TotalDistance || 0);
  });
  out.forEach(function (o) { o.km = Math.round(o.km * 100) / 100; });

  var total = 0;
  out.forEach(function (o) { total += o.km; });
  return { year: year, months: out, total: Math.round(total * 100) / 100 };
}

/** employee khud apna PIN badal sakta hai (admin apna admin PIN nahi) */
function changeMyPin(token, oldPin, newPin) {
  var sess = sessionGet_(token);
  if (!sess) throw new Error('Login expire ho gaya - dobara login karo.');
  newPin = String(newPin || '').trim();
  if (!/^\d{4,6}$/.test(newPin)) throw new Error('Naya PIN 4 se 6 ank ka number hona chahiye.');

  var sheetName, pinCol, idCol, idVal;
  if (sess.admin) {
    // admin PIN sheet me manually badalta hai (safety)
    throw new Error('Admin PIN sheet se badalta hai: Admins tab > AppPIN column.');
  }
  sheetName = SHEET_EMPLOYEES;
  idVal = String(sess.emp);
  var sh = sheet_(sheetName);
  var idColNum = col_(sheetName, 'EmployeeID');
  var pinColNum = col_(sheetName, 'AppPIN');
  var values = sh.getDataRange().getValues();
  var found = -1;
  for (var r = 1; r < values.length; r++) {
    if (String(values[r][idColNum - 1]) === idVal) { found = r + 1; break; }
  }
  if (found < 0) throw new Error('Employee row nahi mili.');
  var current = String(values[found - 1][pinColNum - 1] || '').trim();
  if (current && String(oldPin || '').trim() !== current) throw new Error('Purana PIN galat hai.');
  sh.getRange(found, pinColNum).setValue(newPin);
  return { ok: true };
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
  "le{width:100%;border-collapse:collapse;font-size:13px}\n  td,th{padding:9px 6px;border-bottom:1px solid #edf0f5;text-align:left}\n  th{color:var(--grey);font-size:11px;text-transform:uppercase;letter-spacing:.04em}\n  .pill{padding:3px 9px;border-radius:20px;font-size:11px;font-weight:700}\n  .p-present{background:#e6f6ec;color:#12683d}\n  .p-absent{background:#fdeaea;color:#a51d1d}\n  .p-leave{background:#fff4e0;color:#8a5400}\n  .p-pending{background:#f0edfa;color:#4a3080}\n  .p-closed{background:#e6f6ec;color:#12683d}\n  .hide{display:none}\n  .gps{border:1.5px solid #c8d6ea;background:#f3f8ff;border-radius:10px;padding:12px}\n  .gps.ok{border-color:#8fd0ab;background:#eefaf2}\n  .gps.err{border-color:#f0b4b4;background:#fdecec}\n  .gps-row{font-size:13px;color:var(--ink);line-height:1.5}\n  .gps-actions{margin-top:9px}\n  .sm{padding:9px 12px;font-size:13px;width:auto}\n  /* login */\n  #login{max-width:420px;margin:0 auto}\n  .pin{letter-spacing:.4em;font-size:22px;text-align:center;font-weight:700" +
  "}\n  .keypad{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}\n  .keypad button{padding:15px;font-size:19px;font-weight:700;background:#eef1f7;color:var(--ink);border-radius:11px}\n  .keypad button.kp-ghost{background:#e3e8f1;color:var(--grey)}\n  .tabs{overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;padding-bottom:2px}\n  .tabs::-webkit-scrollbar{display:none}\n  .tabs .tab{flex:0 0 auto;padding:10px 13px;font-size:12.5px;white-space:nowrap}\n  .day{display:flex;align-items:center;gap:9px;padding:8px 0;border-bottom:1px solid #edf0f5;font-size:13px}\n  .day:last-child{border-bottom:0}\n  .day .d{width:44px;flex:none;color:var(--grey);font-size:12px;font-weight:700}\n  .day .grow{flex:1;min-width:0}\n  .who-bar{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--line);border-radius:11px;\n           padding:10px 12px;margin-bottom:12px;font-size:13px}\n  .who-bar b{flex:1}\n  .who-bar button{width:auto;padding:7px 11px;font-size:12px;b" +
  "ackground:#eef1f7;color:var(--ink)}\n  /* dashboard */\n  .kpis{display:grid;grid-template-columns:1fr 1fr;gap:9px}\n  .kpi{background:#fff;border:1px solid var(--line);border-radius:11px;padding:11px 12px}\n  .kpi span{font-size:11px;color:var(--grey);display:block;text-transform:uppercase;letter-spacing:.03em}\n  .kpi b{font-size:22px;display:block;margin-top:3px}\n  .bars{margin-top:12px}\n  .bar-row{display:flex;align-items:center;gap:8px;margin-bottom:7px;font-size:12px}\n  .bar-row .lbl{width:88px;color:var(--grey);flex:none;text-align:right;font-size:11px}\n  .bar-row .track{flex:1;background:#eef1f7;border-radius:5px;height:20px;overflow:hidden}\n  .bar-row .fill{height:100%;border-radius:5px;display:flex;align-items:center;justify-content:flex-end;\n                 padding-right:6px;color:#fff;font-size:11px;font-weight:700;min-width:22px}\n  .legend{display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;font-size:11px;color:var(--grey)}\n  .legend i{width:10px;height:10px;border-radius:3px" +
  ";display:inline-block;margin-right:4px}\n  .list-row{display:flex;gap:8px;align-items:center;padding:10px 0;border-bottom:1px solid #edf0f5;font-size:13px}\n  .list-row:last-child{border-bottom:0}\n  .list-row .grow{flex:1;min-width:0}\n  .list-row small{color:var(--grey);display:block;font-size:11px;margin-top:2px}\n  .btn-mini{padding:7px 10px;font-size:12px;width:auto;border-radius:8px}\n  .b-ok{background:#e6f6ec;color:#12683d}\n  .b-no{background:#fdeaea;color:#a51d1d}\n  .tabs2{display:flex;gap:6px;margin-bottom:10px;overflow-x:auto}\n  .tab2{white-space:nowrap;padding:8px 12px;border-radius:9px;font-size:12px;font-weight:700;\n        background:#eef1f7;color:var(--grey);cursor:pointer}\n  .tab2.on{background:var(--ink);color:#fff}\n  .who{font-size:11px;color:#8b93a6;text-align:center;margin-top:-4px;margin-bottom:12px}\n</style>\n</head>\n<body>\n<header>\n  <h1>AVS Employee Attendance</h1>\n  <p id=\"sub\">loading...</p>\n</header>\n\n<div class=\"wrap\">\n\n  <!-- ============ LOGIN ============ -->\n " +
  " <section id=\"login\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--blue)\"></span> Login</h2>\n      <div class=\"hint\">Apna PIN daalo aur LOGIN dabao. Admin bhi isi tarah PIN se.</div>\n\n      <label>PIN</label>\n      <input id=\"lg-pin\" class=\"pin\" type=\"password\" inputmode=\"numeric\" maxlength=\"6\" placeholder=\"\u2022\u2022\u2022\u2022\" autocomplete=\"off\">\n\n      <div class=\"keypad\" id=\"lg-keypad\">\n        <button type=\"button\" data-k=\"1\">1</button><button type=\"button\" data-k=\"2\">2</button><button type=\"button\" data-k=\"3\">3</button>\n        <button type=\"button\" data-k=\"4\">4</button><button type=\"button\" data-k=\"5\">5</button><button type=\"button\" data-k=\"6\">6</button>\n        <button type=\"button\" data-k=\"7\">7</button><button type=\"button\" data-k=\"8\">8</button><button type=\"button\" data-k=\"9\">9</button>\n        <button type=\"button\" data-k=\"clear\" class=\"kp-ghost\">C</button>\n        <button type=\"button\" data-k=\"0\">0</button>\n        <button type=\"button\" data-k=\"de" +
  "l\" class=\"kp-ghost\">\u232b</button>\n      </div>\n\n      <div style=\"margin-top:16px\"><button class=\"b-blue\" id=\"lg-btn\">LOGIN</button></div>\n      <div class=\"msg\" id=\"lg-msg\"></div>\n\n      <div class=\"hint\" style=\"margin-top:14px\">\n        Do logon ka PIN same hai?\n        <b id=\"lg-toggle\" style=\"color:var(--blue);cursor:pointer\">Naam se login karo</b>\n        <select id=\"lg-emp\" class=\"hide\" style=\"margin-top:8px\"><option value=\"\">\u2014 sirf PIN se login \u2014</option></select>\n      </div>\n      <div class=\"hint\" style=\"margin-top:10px\">PIN bhool gaye? Admin sheet ke <b>Employees</b> tab column <b>M</b> (AppPIN) me sahi kar sakta hai.</div>\n    </div>\n  </section>\n\n  <div id=\"app\" class=\"hide\">\n  <div class=\"who-bar\">\n    <span id=\"who-ico\">\ud83d\udc64</span>\n    <b id=\"who-name\">\u2014</b>\n    <button id=\"logout-btn\">Logout</button>\n  </div>\n\n  <div class=\"tabs\">\n    <div class=\"tab on\" data-tab=\"attendance\">\ud83d\udcf8 Attendance</div>\n    <div class=\"tab\" data-tab=\"bike\">\ud83c\udfcd\ufe0f Bike Log</div>\n    <div class=\"tab\" data-t" +
  "ab=\"report\">\ud83d\udccb Aaj</div>\n    <div class=\"tab\" data-tab=\"my\">\ud83d\udcc5 Mera</div>\n    <div class=\"tab emp-only\" data-tab=\"myleave\">\ud83c\udfd6\ufe0f Leave</div>\n    <div class=\"tab admin-only\" data-tab=\"dash\">\ud83d\udcca Dashboard</div>\n    <div class=\"tab admin-only\" data-tab=\"approve\">\u2705 Approve</div>\n    <div class=\"tab admin-only\" data-tab=\"leaveadmin\">\ud83c\udfd6\ufe0f Leaves</div>\n  </div>\n\n  <!-- ============ ATTENDANCE ============ -->\n  <section id=\"tab-attendance\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--blue)\"></span> Aaj ki Attendance</h2>\n      <label>Employee <span class=\"req\">*</span></label>\n      <select id=\"a-emp\"></select>\n      <div class=\"hint\" id=\"a-emp-info\">\u2014</div>\n\n      <label>Status <span class=\"req\">*</span></label>\n      <select id=\"a-status\">\n        <option>Present</option>\n        <option>Absent</option>\n        <option>Half Day</option>\n        <option>Approved Leave</option>\n        <option>Sunday Duty</option>\n        <option>Holiday Duty</option>\n      </select>\n\n  " +
  "    <div class=\"row\">\n        <div>\n          <label>Morning Meter (KM)</label>\n          <input id=\"a-morning\" type=\"number\" step=\"0.01\" inputmode=\"decimal\" placeholder=\"4520.50\">\n        </div>\n        <div>\n          <label>Evening Meter (KM)</label>\n          <input id=\"a-evening\" type=\"number\" step=\"0.01\" inputmode=\"decimal\" placeholder=\"4538.20\">\n        </div>\n      </div>\n      <div class=\"total\" id=\"a-total\" style=\"display:none\">Total Distance<b id=\"a-total-val\">0.00 KM</b></div>\n\n      <label>Selfie <span class=\"req\">*</span></label>\n      <input id=\"a-photo\" type=\"file\" accept=\"image/*\" capture=\"user\" style=\"display:none\">\n      <div class=\"thumb\" id=\"a-photo-box\" onclick=\"document.getElementById('a-photo').click()\">\n        \ud83d\udcf7 Tap karke selfie lo\n      </div>\n      <div class=\"hint\">Front camera khulega. Photo ke saath neeche wali <b>location</b> bhi save hogi.</div>\n\n      <label>\ud83d\udccd Location</label>\n      <div class=\"gps\" id=\"a-gps\">\n        <div class=\"gps-row\"><span id=\"a-" +
  "gps-text\">Location check nahi hui</span></div>\n        <div class=\"gps-actions\">\n          <button class=\"b-ghost sm\" id=\"a-gps-btn\" type=\"button\">\ud83d\udccd MERI LOCATION LO</button>\n        </div>\n        <div class=\"hint\" id=\"a-gps-addr\"></div>\n      </div>\n\n      <div id=\"a-date-wrap\" class=\"hide\">\n        <label>Date <span class=\"hint\" style=\"font-weight:400\">(admin: purani date ki entry)</span></label>\n        <input id=\"a-date\" type=\"date\">\n      </div>\n\n      <div id=\"a-mode-wrap\" class=\"hide\">\n      <label>Entry Mode</label>\n      <select id=\"a-mode\">\n        <option>Admin Manual</option>\n        <option>App Entry</option>\n        <option>Correction</option>\n      </select>\n      </div>\n\n      <label>Note</label>\n      <textarea id=\"a-note\" placeholder=\"jaise: Bike se field visit\"></textarea>\n\n      <div style=\"margin-top:16px\"><button class=\"b-blue\" id=\"a-save\">SAVE ATTENDANCE</button></div>\n      <div class=\"msg\" id=\"a-msg\"></div>\n    </div>\n  </section>\n\n  <!-- ============ BIKE ===" +
  "========= -->\n  <section id=\"tab-bike\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--green)\"></span> Subah - Bike Meter</h2>\n      <label>Rider <span class=\"req\">*</span></label>\n      <select id=\"b-emp\"></select>\n\n      <label>Bike Number</label>\n      <input id=\"b-bikeno\" placeholder=\"JH01AB1234\">\n\n      <label>Morning Meter Reading <span class=\"req\">*</span></label>\n      <input id=\"b-morning\" type=\"number\" step=\"0.01\" inputmode=\"decimal\" placeholder=\"4520.50\">\n\n      <label>Morning Meter Photo <span class=\"req\">*</span></label>\n      <input id=\"b-photo\" type=\"file\" accept=\"image/*\" capture=\"environment\" style=\"display:none\">\n      <div class=\"thumb\" id=\"b-photo-box\" onclick=\"document.getElementById('b-photo').click()\">Tap karke meter photo lo / chuno</div>\n\n      <label>\ud83d\udccd Morning Location</label>\n      <div class=\"gps\" id=\"b-gps\">\n        <div class=\"gps-row\"><span id=\"b-gps-text\">Location check nahi hui</span></div>\n        <div class=\"gp" +
  "s-actions\"><button class=\"b-ghost sm\" id=\"b-gps-btn\" type=\"button\">\ud83d\udccd MERI LOCATION LO</button></div>\n        <div class=\"hint\" id=\"b-gps-addr\"></div>\n      </div>\n\n      <label>Purpose / Route</label>\n      <input id=\"b-route\" placeholder=\"Ranchi - Patratu - Ranchi\">\n\n      <label>Fuel Amount (\u20b9)</label>\n      <input id=\"b-fuel\" type=\"number\" step=\"0.01\" inputmode=\"decimal\" placeholder=\"200\">\n\n      <label>Notes</label>\n      <input id=\"b-notes\" placeholder=\"jaise: petrol dalwaya\">\n\n      <div style=\"margin-top:16px\"><button class=\"b-green\" id=\"b-save\">SAVE MORNING</button></div>\n      <div class=\"msg\" id=\"b-msg\"></div>\n    </div>\n\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--purple)\"></span> Shaam - Night Closing</h2>\n      <label>Rider <span class=\"req\">*</span></label>\n      <select id=\"c-emp\"></select>\n      <div class=\"hint\" id=\"c-info\">Aaj ka morning meter: \u2014</div>\n\n      <label>Evening Meter Reading <span class=\"req\">*</span></label>\n      <input id" +
  "=\"c-evening\" type=\"number\" step=\"0.01\" inputmode=\"decimal\" placeholder=\"4538.20\">\n\n      <label>Evening Meter Photo <span class=\"req\">*</span></label>\n      <input id=\"c-photo\" type=\"file\" accept=\"image/*\" capture=\"environment\" style=\"display:none\">\n      <div class=\"thumb\" id=\"c-photo-box\" onclick=\"document.getElementById('c-photo').click()\">Tap karke meter photo lo / chuno</div>\n\n      <label>\ud83d\udccd Evening Location</label>\n      <div class=\"gps\" id=\"c-gps\">\n        <div class=\"gps-row\"><span id=\"c-gps-text\">Location check nahi hui</span></div>\n        <div class=\"gps-actions\"><button class=\"b-ghost sm\" id=\"c-gps-btn\" type=\"button\">\ud83d\udccd MERI LOCATION LO</button></div>\n        <div class=\"hint\" id=\"c-gps-addr\"></div>\n      </div>\n\n      <div class=\"total\" id=\"c-total\" style=\"display:none\">Total Distance<b id=\"c-total-val\">0.00 KM</b></div>\n\n      <label>Fuel Amount (\u20b9) <span class=\"hint\" style=\"font-weight:400\">agar aaj fuel liya</span></label>\n      <input id=\"c-fuel\" type=\"number\" step=\"0.0" +
  "1\" inputmode=\"decimal\" placeholder=\"200\">\n\n      <label>Notes</label>\n      <input id=\"c-notes\" placeholder=\"jaise: site par 4 ghante\">\n\n      <div style=\"margin-top:16px\"><button class=\"b-purple\" id=\"c-save\">SAVE NIGHT CLOSING</button></div>\n      <div class=\"msg\" id=\"c-msg\"></div>\n    </div>\n  </section>\n\n  <!-- ============ MY LEAVE (employee) ============ -->\n  <section id=\"tab-myleave\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--amber)\"></span> Leave Apply</h2>\n      <label>Leave Type <span class=\"req\">*</span></label>\n      <select id=\"lv-type\">\n        <option>Casual Leave</option>\n        <option>Sick Leave</option>\n        <option>Earned Leave</option>\n        <option>Comp Off</option>\n        <option>Unpaid Leave</option>\n      </select>\n      <div class=\"row\">\n        <div><label>Start Date <span class=\"req\">*</span></label><input id=\"lv-start\" type=\"date\"></div>\n        <div><label>End Date <span class=\"req\">*</span></label><inpu" +
  "t id=\"lv-end\" type=\"date\"></div>\n      </div>\n      <label>Reason</label>\n      <textarea id=\"lv-reason\" placeholder=\"jaise: gaon me shaadi\"></textarea>\n      <div style=\"margin-top:14px\"><button class=\"b-blue\" id=\"lv-send\">LEAVE REQUEST BHEJO</button></div>\n      <div class=\"msg\" id=\"lv-msg\"></div>\n    </div>\n    <div class=\"card\">\n      <h2>Meri Leaves</h2>\n      <div id=\"lv-list\"></div>\n    </div>\n  </section>\n\n  <!-- ============ MERA MAHINA ============ -->\n  <section id=\"tab-my\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--purple)\"></span> <span id=\"my-title\">Mera Mahina</span></h2>\n      <div id=\"my-emp-wrap\" class=\"hide\" style=\"margin-bottom:12px\">\n        <label>Employee</label>\n        <select id=\"my-emp\"></select>\n      </div>\n      <label>Month</label>\n      <input id=\"my-month\" type=\"month\">\n      <div class=\"kpis\" style=\"margin-top:12px\">\n        <div class=\"kpi\"><span>Present</span><b style=\"color:var(--green)\" id=\"my-present\">" +
  "0</b></div>\n        <div class=\"kpi\"><span>Leave</span><b style=\"color:var(--amber)\" id=\"my-leave\">0</b></div>\n        <div class=\"kpi\"><span>Absent</span><b style=\"color:var(--red)\" id=\"my-absent\">0</b></div>\n        <div class=\"kpi\"><span>Baaki din</span><b id=\"my-workdays\">0</b></div>\n        <div class=\"kpi\" style=\"grid-column:1/3\"><span>Total KM (bike)</span><b style=\"color:var(--purple)\" id=\"my-km\">0</b></div>\n      </div>\n      <div class=\"hint\" id=\"my-sub\">\u2014</div>\n    </div>\n\n    <div class=\"card\">\n      <h2>Din-wise</h2>\n      <div id=\"my-days\"></div>\n    </div>\n\n    <div class=\"card\" id=\"my-bike-card\">\n      <h2>Bike Meter</h2>\n      <div id=\"my-bike\"></div>\n    </div>\n\n    <div class=\"card\">\n      <h2>\ud83d\udd11 Mera PIN</h2>\n      <div class=\"hint\" id=\"my-pin-hint\">Admin apna PIN sheet se badal sakta hai.</div>\n      <div class=\"row\">\n        <div><label>Purana PIN</label><input id=\"pin-old\" type=\"password\" inputmode=\"numeric\" maxlength=\"6\" placeholder=\"1111\"></div>\n        <div><la" +
  "bel>Naya PIN</label><input id=\"pin-new\" type=\"password\" inputmode=\"numeric\" maxlength=\"6\" placeholder=\"4321\"></div>\n      </div>\n      <div style=\"margin-top:12px\"><button class=\"b-ghost\" id=\"pin-save\">PIN BADLO</button></div>\n      <div class=\"msg\" id=\"pin-msg\"></div>\n    </div>\n  </section>\n\n  <!-- ============ REPORT ============ -->\n  <section id=\"tab-report\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--amber)\"></span> Aaj ki Attendance</h2>\n      <table id=\"r-att\"><thead><tr><th>Employee</th><th>Status</th><th>Location</th></tr></thead><tbody></tbody></table>\n      <div class=\"hint\" id=\"r-att-empty\">Aaj koi entry nahi.</div>\n    </div>\n\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--green)\"></span> Aaj ke Bike Log</h2>\n      <table id=\"r-bike\"><thead><tr><th>Rider</th><th>Morning</th><th>Evening</th><th>Total</th></tr></thead><tbody></tbody></table>\n      <div class=\"hint\" id=\"r-bike-empty\">Aaj koi bike entry " +
  "nahi.</div>\n    </div>\n\n    <div class=\"card\">\n      <h2>WhatsApp par bhejo</h2>\n      <div class=\"hint\">Poora aaj ka report ek message me. Group choose karne ka option khulega.</div>\n      <div style=\"margin-top:12px\"><button class=\"b-wa\" id=\"r-wa\">SHARE ON WHATSAPP</button></div>\n      <div style=\"margin-top:8px\"><button class=\"b-ghost\" id=\"r-refresh\">REFRESH</button></div>\n    </div>\n  </section>\n\n  <!-- ============ DASHBOARD (admin) ============ -->\n  <section id=\"tab-dash\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--blue)\"></span> <span id=\"dash-month\">\u2014</span></h2>\n      <div class=\"kpis\">\n        <div class=\"kpi\"><span>Present</span><b style=\"color:var(--green)\" id=\"k-present\">0</b></div>\n        <div class=\"kpi\"><span>Absent</span><b style=\"color:var(--red)\" id=\"k-absent\">0</b></div>\n        <div class=\"kpi\"><span>Leave</span><b style=\"color:var(--amber)\" id=\"k-leave\">0</b></div>\n        <div class=\"kpi\"><span>Half Day</span><b id=\"" +
  "k-half\">0</b></div>\n        <div class=\"kpi\"><span>Total KM</span><b style=\"color:var(--purple)\" id=\"k-km\">0</b></div>\n        <div class=\"kpi\"><span>Pending verify</span><b style=\"color:var(--amber)\" id=\"k-pend\">0</b></div>\n      </div>\n      <div class=\"hint\" id=\"dash-sub\">\u2014</div>\n    </div>\n\n    <div class=\"card\">\n      <h2>District-wise Attendance</h2>\n      <div class=\"bars\" id=\"dash-bars\"></div>\n      <div class=\"legend\">\n        <span><i style=\"background:#16804c\"></i>Present</span>\n        <span><i style=\"background:#d62828\"></i>Absent</span>\n        <span><i style=\"background:#c67a00\"></i>Approved Leave</span>\n        <span><i style=\"background:#1767d2\"></i>Half Day</span>\n      </div>\n    </div>\n\n    <div class=\"card\">\n      <h2>Holidays</h2>\n      <div id=\"dash-holidays\"></div>\n    </div>\n  </section>\n\n  <!-- ============ APPROVE (admin) ============ -->\n  <section id=\"tab-approve\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--green" +
  ")\"></span> Bike Log Verify</h2>\n      <div class=\"hint\">Rider ka log check karke Verified / Rejected karo.</div>\n      <div id=\"ap-bikes\" style=\"margin-top:12px\"></div>\n    </div>\n    <div class=\"card\">\n      <h2>Attendance Correction</h2>\n      <div class=\"hint\">Galti ho gayi? Yahan se status badlo (EntryMode = Correction ho jayega).</div>\n      <div id=\"ap-att\" style=\"margin-top:12px\"></div>\n    </div>\n  </section>\n\n  <!-- ============ LEAVES (admin) ============ -->\n  <section id=\"tab-leaveadmin\" class=\"hide\">\n    <div class=\"card\">\n      <h2><span class=\"dot\" style=\"background:var(--amber)\"></span> Leave Requests</h2>\n      <div class=\"tabs2\">\n        <div class=\"tab2 on\" data-lfilter=\"Pending\">Pending</div>\n        <div class=\"tab2\" data-lfilter=\"all\">Sab</div>\n        <div class=\"tab2\" data-lfilter=\"Approved\">Approved</div>\n        <div class=\"tab2\" data-lfilter=\"Rejected\">Rejected</div>\n      </div>\n      <div id=\"lv-admin-list\"></div>\n    </div>\n  </section>\n\n  <div class=\"who\"" +
  " id=\"who\"></div>\n  </div><!-- /#app -->\n</div>\n\n<script>\nvar STATE = {\n  boot:null, today:null,\n  bikePhoto:null, bikeEveningPhoto:null, attPhoto:null,\n  gps: { att:null, bikeM:null, bikeE:null },\n  token:null, session:null,\n  dash:null, pending:null, leaves:null, leaveFilter:'Pending',\n  empList:[]\n};\n\n/* ---------------- session ---------------- */\nfunction saveSession(token, sess){\n  STATE.token = token; STATE.session = sess;\n  try {\n    localStorage.setItem('avs_token', token);\n    localStorage.setItem('avs_sess', JSON.stringify(sess));\n  } catch(e){}\n}\n\nfunction clearSession(){\n  STATE.token = null; STATE.session = null;\n  try { localStorage.removeItem('avs_token'); localStorage.removeItem('avs_sess'); } catch(e){}\n}\n\nfunction restoreSession(){\n  try {\n    var t = localStorage.getItem('avs_token');\n    var s0 = localStorage.getItem('avs_sess');\n    if (t && s0){ STATE.token = t; STATE.session = JSON.parse(s0); return true; }\n  } catch(e){}\n  return false;\n}\n\nfunction isAdmin(){ re" +
  "turn !!(STATE.session && STATE.session.admin); }\n\n/* ------------------------------------------------------------------ GPS */\n/**\n * Phone se current location leta hai (accuracy ke saath) aur state me rakhta hai.\n * key: 'att' | 'bikeM' | 'bikeE'\n */\nfunction grabLocation(key, textId, boxId, addrId, btnId){\n  var btn = el(btnId), box = el(boxId), text = el(textId), addr = el(addrId);\n  if (!navigator.geolocation){\n    box.className = 'gps err';\n    text.textContent = 'Is browser me location support nahi hai.';\n    return;\n  }\n  btn.disabled = true; btn.textContent = 'LOCATION AA RAHI HAI...';\n  box.className = 'gps';\n  text.textContent = 'GPS se location le rahe hain - 5-10 second lag sakte hain...';\n  navigator.geolocation.getCurrentPosition(function(pos){\n    var c = pos.coords;\n    STATE.gps[key] = { lat: c.latitude, lng: c.longitude, acc: Math.round(c.accuracy) };\n    box.className = 'gps ok';\n    text.innerHTML = '\u2705 <b>' + c.latitude.toFixed(5) + ', ' + c.longitude.toFixed(5) + '" +
  "</b>' +\n                     '  (\u00b1' + Math.round(c.accuracy) + ' m)';\n    addr.textContent = 'Address app me dikhega aur sheet me save hoga.';\n    btn.disabled = false; btn.textContent = '\ud83d\udd04 LOCATION DOBARA LO';\n  }, function(err){\n    box.className = 'gps err';\n    var m = 'Location nahi mili.';\n    if (err.code === 1) m = 'Location ki permission band hai. Browser me Allow karo (lock icon > Location > Allow).';\n    if (err.code === 2) m = 'GPS signal nahi mila. Khule aasman ke neeche try karo.';\n    if (err.code === 3) m = 'Location lene me time lag gaya. Dobara try karo.';\n    text.textContent = m;\n    btn.disabled = false; btn.textContent = '\ud83d\udccd MERI LOCATION LO';\n  }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });\n}\n\nfunction el(id){ return document.getElementById(id); }\nfunction esc(s){ return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];}); }\nfunction showMsg(id, text, ok){\n  var m = el(id); m.className " +
  "= 'msg ' + (ok?'ok':'err'); m.textContent = text;\n}\n\n/* ---------------- tabs ---------------- */\n/* tab wiring - wireTab() neeche define hai */\n\n/* ---------------- photo pickers ---------------- */\nfunction wirePhoto(inputId, boxId, key, onChange){\n  el(inputId).addEventListener('change', function(e){\n    var f = e.target.files[0]; if(!f) return;\n    var r = new FileReader();\n    r.onload = function(){\n      // shrink big photos before upload\n      var img = new Image();\n      img.onload = function(){\n        var max = 1000, w = img.width, h = img.height;\n        if (w > max || h > max){ var s = Math.min(max/w, max/h); w = Math.round(w*s); h = Math.round(h*s); }\n        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;\n        cv.getContext('2d').drawImage(img, 0, 0, w, h);\n        var data = cv.toDataURL('image/jpeg', 0.72);\n        STATE[key] = data;\n        el(boxId).innerHTML = '<img src=\"' + data + '\">';\n        if (onChange) onChange();\n      };\n      img." +
  "src = r.result;\n    };\n    r.readAsDataURL(f);\n  });\n}\n\n/* ---------------- calc ---------------- */\nfunction calcTotal(morningId, eveningId, boxId, valId){\n  var m = parseFloat(el(morningId).value), e = parseFloat(el(eveningId).value);\n  if (!isNaN(m) && !isNaN(e) && e >= m){\n    var t = Math.round((e - m) * 100) / 100;\n    el(valId).textContent = t.toFixed(2) + ' KM';\n    el(boxId).style.display = 'block';\n    return t;\n  }\n  el(boxId).style.display = 'none';\n  return null;\n}\n\n/* ---------------- login ---------------- */\n/* keypad - phone se 4 ank daalna aasan */\ndocument.querySelectorAll('#lg-keypad button').forEach(function(b){\n  b.addEventListener('click', function(){\n    var inp = el('lg-pin');\n    var k = b.dataset.k;\n    if (k === 'clear') inp.value = '';\n    else if (k === 'del') inp.value = inp.value.slice(0, -1);\n    else if (inp.value.length < 6) inp.value += k;\n    inp.focus();\n    el('lg-msg').className = 'msg';\n  });\n});\n\n/* \"naam se login\" toggle - do logon ka PIN same" +
  " ho to */\nel('lg-toggle').addEventListener('click', function(){\n  var sel = el('lg-emp');\n  var open = sel.classList.contains('hide');\n  sel.classList.toggle('hide', !open);\n  el('lg-toggle').textContent = open ? 'sirf PIN se login' : 'Naam se login karo';\n});\n\nfunction doLogin(){\n  var btn = el('lg-btn'), pin = el('lg-pin').value;\n  if (!pin){ showMsg('lg-msg', 'PIN daalo.', false); return; }\n  btn.disabled = true; btn.textContent = 'CHECK...';\n  var empId = el('lg-emp').value || '';\n  var req = empId\n    ? google.script.run.withSuccessHandler(loginOk).withFailureHandler(loginFail).login({ employeeId: empId, pin: pin })\n    : google.script.run.withSuccessHandler(loginOk).withFailureHandler(loginFail).loginByPin(pin);\n}\n\nfunction loginOk(res){\n  el('lg-btn').disabled = false; el('lg-btn').textContent = 'LOGIN';\n  el('lg-pin').value = '';\n  if (res && res.ok){\n    saveSession(res.token, res.session);\n    if (STATE.boot) startApp();\n    else loadBoot(function(){ startApp(); });\n  } else " +
  "showMsg('lg-msg', (res && res.error) || 'PIN galat hai.', false);\n}\n\nfunction loginFail(err){\n  el('lg-btn').disabled = false; el('lg-btn').textContent = 'LOGIN';\n  showMsg('lg-msg', String(err.message || err).replace('Exception: ',''), false);\n}\n\nel('lg-btn').addEventListener('click', doLogin);\nel('lg-pin').addEventListener('keydown', function(e){ if (e.key === 'Enter') doLogin(); });\n\nel('logout-btn').addEventListener('click', function(){\n  google.script.run.withSuccessHandler(function(){\n    clearSession();\n    el('app').classList.add('hide');\n    el('login').classList.remove('hide');\n    el('lg-pin').value = '';\n  }).logout(STATE.token);\n});\n\nfunction showApp(sess){\n  el('login').classList.add('hide');\n  el('app').classList.remove('hide');\n  el('who-name').textContent = sess.name + (sess.admin ? '  (Admin)' : '');\n  el('who-ico').textContent = sess.admin ? '\ud83d\udee1\ufe0f' : '\ud83d\udc64';\n\n  document.querySelectorAll('.admin-only').forEach(function(t){\n    t.classList.toggle('hide', !sess.admin);\n  });" +
  "\n  document.querySelectorAll('.emp-only').forEach(function(t){\n    t.classList.toggle('hide', !!sess.admin);\n  });\n\n  // employee: sirf apna naam, badal nahi sakta\n  if (!sess.admin && sess.emp){\n    [['a-emp'],['b-emp'],['c-emp']].forEach(function(x){\n      var sel = el(x[0]);\n      if (sel){ sel.value = sess.emp; sel.disabled = true; }\n    });\n  } else {\n    ['a-emp','b-emp','c-emp'].forEach(function(id){ var sel = el(id); if (sel) sel.disabled = false; });\n  }\n  if (el('my-emp')){\n    if (sess.admin){ el('my-emp-wrap').classList.remove('hide'); }\n    else { el('my-emp').value = sess.emp; el('my-emp-wrap').classList.add('hide'); el('my-title').textContent = 'Mera Mahina'; }\n  }\n  if (sess.admin) loadDashboard();\n  applyRoleUi();\n}\n\nfunction wireTab(t){\n  t.addEventListener('click', function(){\n    document.querySelectorAll('.tab').forEach(function(x){ x.classList.remove('on'); });\n    t.classList.add('on');\n    ['attendance','bike','report','my','dash','approve','leaveadmin','myleave" +
  "'].forEach(function(n){\n      var sec = el('tab-'+n); if (sec) sec.classList.toggle('hide', n !== t.dataset.tab);\n    });\n    var name = t.dataset.tab;\n    if (name === 'report') loadReport();\n    if (name === 'dash') loadDashboard();\n    if (name === 'approve') loadPending();\n    if (name === 'leaveadmin') loadLeaves();\n    if (name === 'myleave') loadMyLeaves();\n    if (name === 'my') loadMyMonth();\n  });\n}\n\n\n/* ================================================================ DASHBOARD */\nfunction moneyOrNum(v){ return (v===null||v===undefined||v==='') ? 0 : Number(v); }\n\nfunction loadDashboard(){\n  if (!isAdmin()) return;\n  google.script.run.withSuccessHandler(function(d){\n    STATE.dash = d;\n    el('dash-month').textContent = 'Month: ' + d.month + '  \u00b7  Staff: ' + d.staff;\n    el('k-present').textContent = d.totals.present;\n    el('k-absent').textContent = d.totals.absent;\n    el('k-leave').textContent = d.totals.leave;\n    el('k-half').textContent = d.totals.halfday;\n    el('k-km'" +
  ").textContent = d.totals.totalKm.toFixed(0) + ' KM';\n    el('k-pend').textContent = d.totals.pendingVerify;\n    el('dash-sub').textContent = d.totals.entries + ' attendance entries \u00b7 ' + d.totals.bikeRows +\n      ' bike logs \u00b7 ' + d.totals.pendingClose + ' ride closing pending';\n\n    // district bars (stacked by status)\n    var names = Object.keys(d.district).sort();\n    var maxTotal = 1;\n    names.forEach(function(n){\n      var t = 0; Object.keys(d.district[n]).forEach(function(k){ t += d.district[n][k]; });\n      if (t > maxTotal) maxTotal = t;\n    });\n    var colors = { 'Present':'#16804c', 'Absent':'#d62828', 'Approved Leave':'#c67a00', 'Half Day':'#1767d2',\n                   'Sunday Duty':'#0f766e', 'Holiday Duty':'#5a3c96' };\n    var html = '';\n    if (!names.length) html = '<div class=\"hint\">Is mahine koi entry nahi.</div>';\n    names.forEach(function(n){\n      var row = d.district[n], total = 0;\n      Object.keys(row).forEach(function(k){ total += row[k]; });\n      var segs = " +
  "Object.keys(row).map(function(k){\n        var w = (row[k] / maxTotal) * 100;\n        var c = colors[k] || '#8b93a6';\n        return '<div style=\"width:'+w+'%;background:'+c+'\" title=\"'+esc(k)+': '+row[k]+'\">'+\n               (w > 9 ? row[k] : '') + '</div>';\n      }).join('');\n      html += '<div class=\"bar-row\"><div class=\"lbl\">'+esc(n)+'</div>' +\n              '<div class=\"track\" style=\"display:flex\">'+segs+'</div>' +\n              '<div style=\"width:26px;text-align:right;font-weight:700\">'+total+'</div></div>';\n    });\n    el('dash-bars').innerHTML = html;\n\n    // holidays\n    google.script.run.withSuccessHandler(function(hs){\n      var today = new Date().toISOString().substring(0,10);\n      var next = hs.filter(function(h){ return h.date >= today; }).slice(0,6);\n      if (!next.length) next = hs.slice(0,6);\n      el('dash-holidays').innerHTML = next.map(function(h){\n        return '<div class=\"list-row\"><div class=\"grow\"><b>' + esc(h.name) + '</b>' +\n               '<small>' + esc(" +
  "h.date) + ' \u00b7 ' + esc(h.type) + '</small></div>' +\n               (h.working ? '<span class=\"pill p-closed\">Working</span>' : '<span class=\"pill p-pending\">Holiday</span>') +\n               '</div>';\n      }).join('') || '<div class=\"hint\">Holidays tab khaali hai.</div>';\n    }).getHolidays();\n  }).withFailureHandler(function(err){\n    el('dash-bars').innerHTML = '<div class=\"msg err\" style=\"display:block\">' + esc(err.message.replace('Exception: ','')) + '</div>';\n  }).getDashboard(STATE.token);\n}\n\n/* ================================================================ APPROVE */\nfunction loadPending(){\n  if (!isAdmin()) return;\n\n  google.script.run.withSuccessHandler(function(list){\n    STATE.pending = list;\n    if (!list.length){\n      el('ap-bikes').innerHTML = '<div class=\"hint\">Sab verify ho gaya \u2705</div>';\n      return;\n    }\n    el('ap-bikes').innerHTML = list.map(function(b){\n      return '<div class=\"list-row\">' +\n        '<div class=\"grow\"><b>' + esc(b.name) + '</b> <small>' + esc" +
  "(b.date) + ' \u00b7 ' + esc(b.bikeNo) + '</small>' +\n        '<small>' + (b.morning||'\u2014') + ' \u2192 ' + (b.closed ? (b.evening + ' = ' + Number(b.total).toFixed(2) + ' KM') : 'closing pending') +\n        (b.route ? ' \u00b7 ' + esc(b.route) : '') + '</small></div>' +\n        '<button class=\"btn-mini b-ok\" data-ver=\"'+b.row+'\">\u2713</button>' +\n        '<button class=\"btn-mini b-no\" data-rej=\"'+b.row+'\">\u2717</button>' +\n        '</div>';\n    }).join('');\n    el('ap-bikes').querySelectorAll('[data-ver]').forEach(function(btn){\n      btn.addEventListener('click', function(){ setApproval(btn.dataset.ver, 'Verified'); });\n    });\n    el('ap-bikes').querySelectorAll('[data-rej]').forEach(function(btn){\n      btn.addEventListener('click', function(){ setApproval(btn.dataset.rej, 'Rejected'); });\n    });\n  }).withFailureHandler(function(err){\n    el('ap-bikes').innerHTML = '<div class=\"msg err\" style=\"display:block\">' + esc(err.message.replace('Exception: ','')) + '</div>';\n  }).getPendingBikes(STATE.token);\n\n  go" +
  "ogle.script.run.withSuccessHandler(function(list){\n    if (!list.length){ el('ap-att').innerHTML = '<div class=\"hint\">Is mahine koi entry nahi.</div>'; return; }\n    el('ap-att').innerHTML = list.slice(0,40).map(function(a){\n      var opts = ['Present','Absent','Half Day','Approved Leave','Sunday Duty','Holiday Duty'].map(function(x){\n        return '<option'+(x===a.status?' selected':'')+'>'+x+'</option>';\n      }).join('');\n      return '<div class=\"list-row\"><div class=\"grow\"><b>' + esc(a.name) + '</b>' +\n             '<small>' + esc(a.date) + ' \u00b7 ' + esc(a.mode) + (a.total ? ' \u00b7 ' + a.total + ' KM' : '') + '</small></div>' +\n             '<select class=\"btn-mini\" data-arc=\"'+a.row+'\" style=\"width:auto;padding:7px;font-size:12px\">'+opts+'</select></div>';\n    }).join('');\n    el('ap-att').querySelectorAll('[data-arc]').forEach(function(sel){\n      sel.addEventListener('change', function(){\n        var row = sel.dataset.arc;\n        google.script.run.withSuccessHandler(function(){\n  " +
  "        sel.style.borderColor = '#16804c';\n          setTimeout(function(){ sel.style.borderColor = '#c8cfdb'; }, 1200);\n          loadDashboard();\n        }).withFailureHandler(function(e){ alert(e.message.replace('Exception: ','')); })\n          .correctAttendance(STATE.token, row, sel.value, 'Admin correction');\n      });\n    });\n  }).withFailureHandler(function(){ el('ap-att').innerHTML = '<div class=\"hint\">load nahi hua</div>'; })\n    .getMonthAttendance(STATE.token, null, null);\n}\n\nfunction setApproval(row, status){\n  google.script.run.withSuccessHandler(function(){\n    loadPending(); loadDashboard();\n  }).withFailureHandler(function(e){ alert(e.message.replace('Exception: ','')); })\n    .setBikeApproval(STATE.token, row, status, '');\n}\n\n/* ================================================================ LEAVES (admin) */\nfunction loadLeaves(){\n  if (!isAdmin()) return;\n  google.script.run.withSuccessHandler(function(res){\n    STATE.leaves = res.leaves;\n    renderLeaves();\n  }).w" +
  "ithFailureHandler(function(err){\n    el('lv-admin-list').innerHTML = '<div class=\"msg err\" style=\"display:block\">' + esc(err.message.replace('Exception: ','')) + '</div>';\n  }).getLeaves(STATE.token);\n}\n\nfunction renderLeaves(){\n  var f = STATE.leaveFilter || 'Pending';\n  var list = (STATE.leaves || []).filter(function(l){ return f === 'all' || l.status === f; });\n  if (!list.length){ el('lv-admin-list').innerHTML = '<div class=\"hint\">Koi request nahi.</div>'; return; }\n  el('lv-admin-list').innerHTML = list.map(function(l){\n    var pill = l.status === 'Approved' ? 'p-present' : (l.status === 'Rejected' ? 'p-absent' : 'p-pending');\n    return '<div class=\"list-row\"><div class=\"grow\"><b>' + esc(l.name) + '</b> ' +\n      '<span class=\"pill '+pill+'\">'+esc(l.status)+'</span>' +\n      '<small>' + esc(l.type) + ' \u00b7 ' + esc(l.start) + ' \u2192 ' + esc(l.end) + '</small>' +\n      (l.reason ? '<small>\u201c' + esc(l.reason) + '\u201d</small>' : '') + '</div>' +\n      (l.status === 'Pending'\n        ? '<butto" +
  "n class=\"btn-mini b-ok\" data-lok=\"'+l.row+'\">\u2713</button><button class=\"btn-mini b-no\" data-lno=\"'+l.row+'\">\u2717</button>'\n        : '') +\n      '</div>';\n  }).join('');\n  el('lv-admin-list').querySelectorAll('[data-lok]').forEach(function(b){\n    b.addEventListener('click', function(){ decideLeave(b.dataset.lok, 'Approved'); });\n  });\n  el('lv-admin-list').querySelectorAll('[data-lno]').forEach(function(b){\n    b.addEventListener('click', function(){ decideLeave(b.dataset.lno, 'Rejected'); });\n  });\n}\n\nfunction decideLeave(row, status){\n  google.script.run.withSuccessHandler(function(){\n    loadLeaves(); loadDashboard();\n  }).withFailureHandler(function(e){ alert(e.message.replace('Exception: ','')); })\n    .decideLeave(STATE.token, row, status, '');\n}\n\ndocument.querySelectorAll('[data-lfilter]').forEach(function(t){\n  t.addEventListener('click', function(){\n    document.querySelectorAll('[data-lfilter]').forEach(function(x){ x.classList.remove('on'); });\n    t.classList.add('on');\n    STA" +
  "TE.leaveFilter = t.dataset.lfilter;\n    renderLeaves();\n  });\n});\n\n/* ================================================================ MY LEAVE (employee) */\nfunction loadMyLeaves(){\n  google.script.run.withSuccessHandler(function(res){\n    var list = res.leaves || [];\n    if (!list.length){ el('lv-list').innerHTML = '<div class=\"hint\">Abhi koi leave request nahi.</div>'; return; }\n    el('lv-list').innerHTML = list.map(function(l){\n      var pill = l.status === 'Approved' ? 'p-present' : (l.status === 'Rejected' ? 'p-absent' : 'p-pending');\n      return '<div class=\"list-row\"><div class=\"grow\"><b>' + esc(l.type) + '</b> <span class=\"pill '+pill+'\">'+esc(l.status)+'</span>' +\n        '<small>' + esc(l.start) + ' \u2192 ' + esc(l.end) + '</small>' +\n        (l.note ? '<small>Admin: ' + esc(l.note) + '</small>' : '') + '</div></div>';\n    }).join('');\n  }).getLeaves(STATE.token);\n}\n\nel('lv-send').addEventListener('click', function(){\n  var btn = el('lv-send'); btn.disabled = true; btn.textCon" +
  "tent = 'BHEJ RAHE HAIN...';\n  google.script.run.withSuccessHandler(function(res){\n    btn.disabled = false; btn.textContent = 'LEAVE REQUEST BHEJO';\n    if (res && res.ok){\n      showMsg('lv-msg', 'Request bhej di. Admin approve karega to attendance me \"Approved Leave\" aa jayega.', true);\n      el('lv-reason').value = '';\n      loadMyLeaves();\n    } else showMsg('lv-msg', (res && res.error) || 'Nahi gaya.', false);\n  }).withFailureHandler(function(err){\n    btn.disabled = false; btn.textContent = 'LEAVE REQUEST BHEJO';\n    showMsg('lv-msg', err.message.replace('Exception: ',''), false);\n  }).submitLeave(STATE.token, {\n    leaveType: el('lv-type').value,\n    startDate: el('lv-start').value,\n    endDate: el('lv-end').value,\n    reason: el('lv-reason').value\n  });\n});\n\n/* init ke andar admin-only fields chhupao */\nfunction applyRoleUi(){\n  var admin = isAdmin();\n  ['a-mode-wrap','a-date-wrap'].forEach(function(id){\n    var w = el(id); if (w) w.classList.toggle('hide', !admin);\n  });\n  if " +
  "(admin && el('a-date') && !el('a-date').value) el('a-date').value = '';\n}\n\n/* ---------------- init ---------------- */\n/**\n * Login hote hi ek hi baar chalta hai: employee list, bike riders, districts.\n * Isliye page pehle turant khulta hai (pehle bootstrap pehle aata tha).\n */\nfunction loadBoot(onDone){\n  if (STATE.boot){ if (onDone) onDone(); return; }\n  el('sub').textContent = 'loading...';\n  google.script.run.withSuccessHandler(function(boot){\n    STATE.boot = boot;\n    STATE.empList = boot.employees;\n    var active = boot.employees.filter(function(e){ return e.active; });\n    var opts = active.map(function(e){\n      return '<option value=\"'+e.id+'\">'+esc(e.id)+' - '+esc(e.name)+'</option>';\n    }).join('');\n    el('a-emp').innerHTML = opts;\n    el('c-emp').innerHTML = opts;\n    el('my-emp').innerHTML = opts;\n    el('b-emp').innerHTML = boot.bikes.map(function(e){\n      return '<option value=\"'+e.id+'\" data-bike=\"'+esc(e.bikeNo)+'\">'+esc(e.id)+' - '+esc(e.name)+'</option>';\n    })" +
  ".join('') || '<option value=\"\">koi bike rider nahi</option>';\n\n    el('sub').textContent = 'v' + (boot.version || '') + '  \u00b7  Aaj: ' + boot.today;\n    el('who').textContent = '';\n\n    // login screen ka \"naam se login\" dropdown\n    el('lg-emp').innerHTML = '<option value=\"\">\u2014 sirf PIN se login \u2014</option>' +\n      active.map(function(e){\n        return '<option value=\"'+e.id+'\">'+esc(e.id)+' - '+esc(e.name)+'</option>';\n      }).join('');\n\n    document.querySelectorAll('.tab').forEach(function(t){\n      if (!t.dataset.wired){ wireTab(t); t.dataset.wired = '1'; }\n    });\n\n    wirePhoto('a-photo','a-photo-box','attPhoto');\n    wirePhoto('b-photo','b-photo-box','bikePhoto');\n    wirePhoto('c-photo','c-photo-box','bikeEveningPhoto');\n\n    el('a-emp').addEventListener('change', showEmpInfo);\n    el('a-emp').addEventListener('change', applyRoleUi);\n    showEmpInfo();\n\n    if (el('my-month') && !el('my-month').value){\n      el('my-month').value = boot.today.substring(0, 7);\n    }\n    if (onDon" +
  "e) onDone();\n  }).withFailureHandler(function(err){\n    el('sub').textContent = 'Error: ' + String(err.message || err).replace('Exception: ','');\n  }).getBootstrap();\n}\n\nfunction startApp(){\n  loadBoot(function(){\n    showApp(STATE.session);\n    // employee hai to seedha apna mahina + aaj ka report taiyar rakho\n    if (!isAdmin()) loadMyMonth();\n    loadReport();\n  });\n}\n\nfunction init(){\n  // 1) handlers jo bina data ke lag sakte hain\n  el('a-gps-btn').addEventListener('click', function(){\n    grabLocation('att', 'a-gps-text', 'a-gps', 'a-gps-addr', 'a-gps-btn');\n  });\n  el('b-gps-btn').addEventListener('click', function(){\n    grabLocation('bikeM', 'b-gps-text', 'b-gps', 'b-gps-addr', 'b-gps-btn');\n  });\n  el('c-gps-btn').addEventListener('click', function(){\n    grabLocation('bikeE', 'c-gps-text', 'c-gps', 'c-gps-addr', 'c-gps-btn');\n  });\n\n  // 2) pehle se login hai? token server par zinda hai?\n  if (restoreSession() && STATE.token){\n    el('sub').textContent = 'session check...';\n" +
  "    google.script.run.withSuccessHandler(function(res){\n      if (res && res.ok){\n        STATE.session = res.session;\n        startApp();\n      } else {\n        clearSession();\n        el('login').classList.remove('hide');\n        el('sub').textContent = 'Login karo';\n        loadBoot();\n      }\n    }).withFailureHandler(function(){\n      el('login').classList.remove('hide');\n      loadBoot();\n    }).resumeSession(STATE.token);\n    return;\n  }\n\n  el('login').classList.remove('hide');\n  el('sub').textContent = 'Login karo';\n  loadBoot();\n}\n\n/* ================================================================ MERA MAHINA */\nfunction loadMyMonth(){\n  if (!STATE.boot) return;\n  var emp = isAdmin() ? (el('my-emp').value || '') : (STATE.session && STATE.session.emp);\n  if (!emp){ el('my-days').innerHTML = '<div class=\"hint\">Employee chuno.</div>'; return; }\n  var month = el('my-month').value || (STATE.boot.today || '').substring(0, 7);\n  el('my-days').innerHTML = '<div class=\"hint\">load ho r" +
  "aha hai...</div>';\n\n  google.script.run.withSuccessHandler(function(d){\n    STATE.my = d;\n    el('my-title').textContent = 'Mera Mahina - ' + d.name;\n    el('my-present').textContent = d.summary.present;\n    el('my-leave').textContent = d.summary.leave;\n    el('my-absent').textContent = d.summary.absent;\n    el('my-workdays').textContent = d.summary.workdays;\n    el('my-km').textContent = (d.bikeKm || 0).toFixed(1) + ' KM';\n    el('my-sub').textContent = d.month + '  \u00b7  ' + d.employeeId +\n      (d.district ? '  \u00b7  ' + d.district : '') +\n      (d.bike ? '  \u00b7  \ud83c\udfcd\ufe0f ' + (d.bikeNo || 'bike') : '  \u00b7  bike nahi');\n\n    // din-wise list (ulta - latest pehle)\n    el('my-days').innerHTML = d.days.slice().reverse().map(function(x){\n      var st = x.status || '';\n      var cls = /present|duty/i.test(st) ? 'p-present'\n              : /absent/i.test(st) ? 'p-absent'\n              : /leave|holiday|sunday/i.test(st) ? 'p-leave'\n              : /half/i.test(st) ? 'p-pending'\n              : 'p-pending';" +
  "\n      var right = x.total !== '' && x.total !== null && x.total !== undefined && Number(x.total) > 0\n                  ? '<span class=\"pill p-closed\">' + Number(x.total).toFixed(1) + ' KM</span>' : '';\n      var label = /not marked/i.test(st) ? '<span class=\"pill\" style=\"background:#eef1f7;color:#6e7687\">not marked</span>'\n                                         : '<span class=\"pill '+cls+'\">'+esc(st)+'</span>';\n      return '<div class=\"day\"><div class=\"d\">' + esc(x.date.substring(8,10)) + ' ' + esc(monthName(x.date)) + '</div>' +\n             '<div class=\"grow\">' + label +\n             (x.special ? ' <span class=\"hint\">' + esc(x.special) + '</span>' : '') + '</div>' + right + '</div>';\n    }).join('');\n\n    // bike meter rows\n    if (!d.bikes.length){\n      el('my-bike').innerHTML = '<div class=\"hint\">Is mahine koi bike log nahi.</div>';\n    } else {\n      el('my-bike').innerHTML = d.bikes.slice(0, 40).map(function(b){\n        var ap = b.approval === 'Verified' ? 'p-closed' : (b.ap" +
  "proval === 'Rejected' ? 'p-absent' : 'p-pending');\n        var done = b.evening !== '' && b.evening !== null;\n        return '<div class=\"list-row\"><div class=\"grow\"><b>' + esc(b.date) + '</b>' +\n          '<small>' + (b.morning || '\u2014') + ' \u2192 ' + (done ? b.evening : 'pending') +\n          (done ? ' = ' + Number(b.total).toFixed(2) + ' KM' : '') +\n          (b.fuel !== '' && b.fuel !== null && b.fuel !== undefined ? ' \u00b7 \u20b9' + b.fuel : '') + '</small></div>' +\n          '<span class=\"pill ' + ap + '\">' + esc(b.approval) + '</span></div>';\n      }).join('');\n    }\n\n    // PIN card: admin ke liye sheet ka raasta\n    if (d.name && isAdmin()){\n      el('my-pin-hint').textContent = 'Admin PIN sheet se badalta hai: Admins tab > AppPIN column.';\n      el('pin-save').disabled = true;\n    }\n  }).withFailureHandler(function(err){\n    el('my-days').innerHTML = '<div class=\"msg err\" style=\"display:block\">' +\n      esc(String(err.message || err).replace('Exception: ','')) + '</div>';\n  }).getMyMonth(S" +
  "TATE.token, month, emp);\n}\n\nfunction monthName(dateStr){\n  var m = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];\n  var n = parseInt(String(dateStr).substring(5, 7), 10);\n  return m[n - 1] || '';\n}\n\nel('my-month').addEventListener('change', loadMyMonth);\nel('my-emp').addEventListener('change', loadMyMonth);\n\nel('pin-save').addEventListener('click', function(){\n  var btn = el('pin-save');\n  btn.disabled = true; btn.textContent = 'BADAL RAHE HAIN...';\n  google.script.run.withSuccessHandler(function(r){\n    btn.disabled = false; btn.textContent = 'PIN BADLO';\n    if (r && r.ok){\n      showMsg('pin-msg', 'PIN badal gaya. Agli baar isi naye PIN se login karna.', true);\n      el('pin-old').value = ''; el('pin-new').value = '';\n    } else showMsg('pin-msg', 'PIN nahi badla.', false);\n  }).withFailureHandler(function(e){\n    btn.disabled = false; btn.textContent = 'PIN BADLO';\n    showMsg('pin-msg', String(e.message || e).replace('Exception: ',''), false);\n  }).chan" +
  "geMyPin(STATE.token, el('pin-old').value, el('pin-new').value);\n});\n\nfunction showEmpInfo(){\n  var id = el('a-emp').value;\n  var e = (STATE.boot ? STATE.boot.employees : []).filter(function(x){ return x.id === id; })[0];\n  el('a-emp-info').textContent = e\n    ? (e.bike ? '\ud83c\udfcd\ufe0f Company bike: ' + (e.bikeNo || 'number nahi bhara') : '\ud83d\udeab Company bike nahi') +\n      (e.place ? '  |  ' + e.place : '')\n    : '\u2014';\n}\n\n/* ---------------- attendance save ---------------- */\nel('a-morning').addEventListener('input', function(){ calcTotal('a-morning','a-evening','a-total','a-total-val'); });\nel('a-evening').addEventListener('input', function(){ calcTotal('a-morning','a-evening','a-total','a-total-val'); });\n\nel('a-save').addEventListener('click', function(){\n  var btn = el('a-save');\n\n  if (!STATE.attPhoto){\n    showMsg('a-msg', 'Selfie zaroori hai - \"Tap karke selfie lo\" par tap karo.', false);\n    return;\n  }\n  if (!STATE.gps.att){\n    showMsg('a-msg', 'Location zaroori hai - \"MERI LOCATION LO\" dab" +
  "ao.', false);\n    return;\n  }\n\n  btn.disabled = true; btn.textContent = 'SAVING...';\n  var data = {\n    employeeId: el('a-emp').value,\n    status: el('a-status').value,\n    morningMeter: el('a-morning').value,\n    eveningMeter: el('a-evening').value,\n    note: el('a-note').value,\n    date: el('a-date') && isAdmin() ? el('a-date').value : '',\n    entryMode: el('a-mode') ? el('a-mode').value : 'Admin Manual',\n    photo: STATE.attPhoto,\n    gps: STATE.gps.att\n  };\n  google.script.run.withSuccessHandler(function(res){\n    btn.disabled = false; btn.textContent = 'SAVE ATTENDANCE';\n    if (res && res.ok){\n      var extra = res.total ? ' Total distance: ' + res.total.toFixed(2) + ' KM.' : '';\n      showMsg('a-msg','Save ho gaya. Selfie + location dono sheet me aa gaye.' + extra +\n        (res.address ? '  \ud83d\udccd ' + res.address : ''), true);\n      el('a-note').value = ''; el('a-photo').value = '';\n      el('a-photo-box').innerHTML = '\ud83d\udcf7 Tap karke selfie lo'; STATE.attPhoto = null;\n      loadReport(" +
  ");\n    } else {\n      showMsg('a-msg', (res && res.error) || 'Save nahi hua.', false);\n    }\n  }).withFailureHandler(function(err){\n    btn.disabled = false; btn.textContent = 'SAVE ATTENDANCE';\n    showMsg('a-msg', String(err.message || err).replace('Exception: ',''), false);\n  }).saveAttendance(STATE.token, data);\n});\n\n/* ---------------- bike morning ---------------- */\nel('b-emp').addEventListener('change', function(){\n  var o = el('b-emp').selectedOptions[0];\n  el('b-bikeno').value = o ? (o.dataset.bike || '') : '';\n});\n\nel('b-save').addEventListener('click', function(){\n  var btn = el('b-save'); btn.disabled = true; btn.textContent = 'SAVING...';\n  if (!el('b-morning').value){ btn.disabled=false; btn.textContent='SAVE MORNING'; return showMsg('b-msg','Morning meter reading daalein.', false); }\n  if (!STATE.bikePhoto){ btn.disabled=false; btn.textContent='SAVE MORNING'; return showMsg('b-msg','Morning photo zaroori hai.', false); }\n\n  var data = {\n    employeeId: el('b-emp').value" +
  ",\n    bikeNo: el('b-bikeno').value,\n    morningMeter: el('b-morning').value,\n    route: el('b-route').value,\n    fuel: el('b-fuel').value,\n    notes: el('b-notes').value,\n    photo: STATE.bikePhoto,\n    gps: STATE.gps.bikeM\n  };\n  google.script.run.withSuccessHandler(function(res){\n    btn.disabled = false; btn.textContent = 'SAVE MORNING';\n    if (res && res.ok){\n      showMsg('b-msg','Morning save ho gaya. Shaam ko \"Night Closing\" me evening reading daalein.', true);\n      el('b-morning').value=''; el('b-route').value=''; el('b-photo').value=''; el('b-fuel').value=''; el('b-notes').value='';\n      el('b-photo-box').innerHTML='Tap karke photo lo / chuno'; STATE.bikePhoto=null;\n      loadReport();\n    } else showMsg('b-msg', (res && res.error) || 'Save nahi hua.', false);\n  }).withFailureHandler(function(err){\n    btn.disabled = false; btn.textContent = 'SAVE MORNING'; showMsg('b-msg', err.message, false);\n  }).saveBikeMorning(STATE.token, data);\n});\n\n/* ---------------- bike evening -" +
  "--------------- */\nfunction refreshClosingPreview(){\n  var mon = parseFloat(STATE.bikeMorning);\n  var eve = parseFloat(el('c-evening').value);\n  if (!isNaN(mon) && !isNaN(eve) && eve >= mon){\n    el('c-total-val').textContent = (Math.round((eve - mon) * 100) / 100).toFixed(2) + ' KM';\n    el('c-total').style.display = 'block';\n  } else {\n    el('c-total').style.display = 'none';\n  }\n}\n\nel('c-evening').addEventListener('input', refreshClosingPreview);\nel('c-emp').addEventListener('change', function(){\n  var row = (STATE.bikes || []).filter(function(b){ return b.emp === el('c-emp').value; })[0];\n  STATE.bikeMorning = row ? row.morning : null;\n  el('c-info').textContent = row\n    ? 'Aaj ka morning meter: ' + row.morning + (row.closed ? '  |  shaam already close ho chuka hai' : '')\n    : 'Aaj ka morning log nahi mila - pehle morning entry karein.';\n  refreshClosingPreview();\n});\n\nel('c-save').addEventListener('click', function(){\n  var btn = el('c-save'); btn.disabled = true; btn.textConte" +
  "nt = 'SAVING...';\n  if (!el('c-evening').value){ btn.disabled=false; btn.textContent='SAVE NIGHT CLOSING'; return showMsg('c-msg','Evening reading daalein.', false); }\n  var data = {\n    employeeId: el('c-emp').value,\n    eveningMeter: el('c-evening').value,\n    fuel: el('c-fuel').value,\n    notes: el('c-notes').value,\n    photo: STATE.bikeEveningPhoto,\n    gps: STATE.gps.bikeE\n  };\n  google.script.run.withSuccessHandler(function(res){\n    btn.disabled = false; btn.textContent = 'SAVE NIGHT CLOSING';\n    if (res && res.ok){\n      showMsg('c-msg','Close ho gaya. Total distance: ' + Number(res.total).toFixed(2) + ' KM', true);\n      el('c-evening').value=''; el('c-photo').value=''; el('c-fuel').value=''; el('c-notes').value='';\n      el('c-photo-box').innerHTML='Tap karke photo lo / chuno'; STATE.bikeEveningPhoto=null;\n      el('c-total').style.display='none';\n      loadReport();\n    } else showMsg('c-msg', (res && res.error) || 'Save nahi hua.', false);\n  }).withFailureHandler(function(" +
  "err){\n    btn.disabled = false; btn.textContent = 'SAVE NIGHT CLOSING'; showMsg('c-msg', err.message, false);\n  }).saveBikeEvening(STATE.token, data);\n});\n\n/* ---------------- report ---------------- */\nfunction nameOf(id){\n  if (!STATE.boot) return id;\n  for (var i=0;i<STATE.boot.employees.length;i++){\n    if (STATE.boot.employees[i].id === String(id)) return STATE.boot.employees[i].name;\n  }\n  return id;\n}\nfunction pill(status){\n  var cls = 'p-present';\n  if (/Absent/i.test(status)) cls='p-absent';\n  else if (/Leave|Half/i.test(status)) cls='p-leave';\n  return '<span class=\"pill '+cls+'\">'+esc(status)+'</span>';\n}\n\nfunction loadReport(){\n  google.script.run.withSuccessHandler(function(r){\n    STATE.today = r;\n    var body = el('r-att').querySelector('tbody');\n    body.innerHTML = r.attendance.map(function(a){\n      var loc = '';\n      if (a.lat !== '' && a.lng !== ''){\n        var map = 'https://www.google.com/maps?q=' + a.lat + ',' + a.lng;\n        loc = '<a href=\"'+map+'\" target=\"_" +
  "blank\" style=\"color:var(--blue);font-weight:700\">\ud83d\udccd ' +\n              Number(a.lat).toFixed(4) + ', ' + Number(a.lng).toFixed(4) + '</a>';\n        if (a.accuracy) loc += '<div class=\"hint\" style=\"margin:2px 0 0\">\u00b1' + a.accuracy + ' m</div>';\n      } else loc = '<span class=\"hint\">\u2014</span>';\n      return '<tr><td>'+esc(nameOf(a.emp))+'</td><td>'+pill(a.status)+'</td><td>'+loc+'</td></tr>';\n    }).join('');\n    el('r-att-empty').style.display = r.attendance.length ? 'none' : 'block';\n\n    var bb = el('r-bike').querySelector('tbody');\n    bb.innerHTML = r.bikes.map(function(b){\n      var m = b.morning===''?'\u2014':Number(b.morning).toFixed(2);\n      var e = b.closed?Number(b.evening).toFixed(2):'\u2014';\n      var t = b.closed?'<span class=\"pill p-closed\">'+Number(b.total).toFixed(2)+' KM</span>':'<span class=\"pill p-pending\">pending</span>';\n      return '<tr><td>'+esc(nameOf(b.emp))+'</td><td>'+m+'</td><td>'+e+'</td><td>'+t+'</td></tr>';\n    }).join('');\n    el('r-bike-empty').style.display = r.b" +
  "ikes.length ? 'none' : 'block';\n\n    // prefill night-closing with the selected rider's morning reading\n    STATE.bikes = r.bikes;\n    var sel = (STATE.bikes || []).filter(function(b){ return b.emp === el('c-emp').value; })[0] || STATE.bikes[0];\n    STATE.bikeMorning = sel ? sel.morning : null;\n    el('c-info').textContent = sel\n      ? 'Aaj ka morning meter: ' + sel.morning + (sel.closed ? '  |  shaam already close ho chuka hai' : '')\n      : 'Aaj ka morning log nahi mila - pehle morning entry karein.';\n    refreshClosingPreview();\n  }).withFailureHandler(function(err){\n    console.log(err);\n  }).getToday();\n}\n\nel('r-refresh').addEventListener('click', loadReport);\n\nel('r-wa').addEventListener('click', function(){\n  if (!STATE.today){ return; }\n  var lines = ['*AVS Attendance Report*', 'Date: ' + STATE.today.today, ''];\n  STATE.today.attendance.forEach(function(a){\n    var loc = (a.lat !== '' && a.lng !== '') ? ('  \ud83d\udccd https://www.google.com/maps?q=' + a.lat + ',' + a.lng) : '';\n    lin" +
  "es.push('- ' + nameOf(a.emp) + ': ' + a.status + loc);\n  });\n  if (STATE.today.bikes.length){\n    lines.push('', '*Bike Meter*');\n    STATE.today.bikes.forEach(function(b){\n      lines.push('- ' + nameOf(b.emp) + ': ' + (b.closed ? (Number(b.total).toFixed(2) + ' KM') : ('morning ' + b.morning + ', closing pending')));\n    });\n  }\n  var text = lines.join('\\n');\n  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');\n});\n\ninit();\n</script>\n</body>\n</html>\n";

/* ============================================================================
 *  END OF FILE - agar aapko ye line dikh rahi hai to poora code paste hua hai.
 *  Agar nahi dikh rahi -> Ctrl+A karke Delete, phir poora code dobara paste karo.
 * ==========================================================================*/
