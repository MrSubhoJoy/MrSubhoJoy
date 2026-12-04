#!/usr/bin/env python3
"""Code.gs + Index.html  ->  AVS_App_OneFile.gs (single file to paste in Apps Script)"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
code = open(os.path.join(HERE, 'Code.gs')).read()
html = open(os.path.join(HERE, 'Index.html')).read()

header = '''/**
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

'''
out = header + code + '''

/* ============================================================================
 *  UI (HTML) - yahan se neeche kuch badalne ki zarurat nahi
 * ==========================================================================*/
var INDEX_HTML = ''' + json.dumps(html) + ';\n'

open(os.path.join(HERE, 'AVS_App_OneFile.gs'), 'w').write(out)
print('AVS_App_OneFile.gs written:', len(out), 'bytes')
