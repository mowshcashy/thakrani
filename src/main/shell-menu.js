'use strict';
/*
 * shell-menu.js — عنصر «ودجتات ذكِّرني» في قائمة الزر الأيمن لسطح المكتب.
 *
 * يُسجَّل في HKCU (بلا صلاحيات مدير) تحت DesktopBackground\Shell كقائمة فرعية:
 * كل ودجت (إظهار/إخفاء)، ترتيب تلقائي، إعدادات. كل عنصر يشغّل التطبيق بوسيط
 * --zn=… فتلتقطه النسخة العاملة عبر second-instance.
 *
 * ملاحظة: في ويندوز ١١ يظهر في القائمة الكلاسيكية («Show more options» أو Shift+يمين).
 * القائمة الحديثة تتطلب تطبيقًا مغلّفًا وموقّعًا (MSIX + IExplorerCommand).
 */

const { app } = require('electron');
const { execFile } = require('child_process');

const KEY = 'HKCU\\Software\\Classes\\DesktopBackground\\Shell\\Thakkerni';

const ITEMS = [
  ['10prayer', 'مواقيت اليوم', 'toggle-prayer'],
  ['11ring', 'حلقة الصلاة القادمة', 'toggle-ring'],
  ['12clock', 'الساعة والتاريخ', 'toggle-clock'],
  ['13adhkar', 'الأذكار', 'toggle-adhkar'],
  ['14ayah', 'آية', 'toggle-ayah'],
  ['15tasbeeh', 'المسبحة', 'toggle-tasbeeh'],
  ['20arrange', 'ترتيب تلقائي', 'arrange'],
  ['21settings', 'إعدادات الودجتات…', 'settings'],
];

function reg(args) {
  return new Promise((resolve) => {
    execFile('reg.exe', args, { windowsHide: true }, (err) => resolve(!err));
  });
}

async function register() {
  if (process.platform !== 'win32') return false;
  const exe = process.execPath;
  await reg(['add', KEY, '/v', 'MUIVerb', '/d', 'ودجتات ذكِّرني', '/f']);
  await reg(['add', KEY, '/v', 'Icon', '/d', `"${exe}"`, '/f']);
  await reg(['add', KEY, '/v', 'SubCommands', '/d', '', '/f']);
  await reg(['add', KEY, '/v', 'Position', '/d', 'Bottom', '/f']);
  for (const [id, label, cmd] of ITEMS) {
    const k = `${KEY}\\shell\\${id}`;
    await reg(['add', k, '/v', 'MUIVerb', '/d', label, '/f']);
    if (id === '20arrange') await reg(['add', k, '/v', 'CommandFlags', '/t', 'REG_DWORD', '/d', '32', '/f']); // فاصل قبله
    await reg(['add', `${k}\\command`, '/ve', '/d', `"${exe}" --zn=${cmd}`, '/f']);
  }
  return true;
}

function unregister() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  return reg(['delete', KEY, '/f']);
}

/** يطبّق الإعداد: يسجّل في النسخة المثبّتة فقط (لا نسجّل مسار نسخة التطوير). */
function apply(enabled) {
  if (!app.isPackaged && !process.env.ZN_TEST_SHELL) return Promise.resolve(false);
  return enabled ? register() : unregister();
}

/** يستخرج أمر --zn=… من وسائط التشغيل. */
function parse(argv) {
  const a = (argv || []).find((x) => typeof x === 'string' && x.startsWith('--zn='));
  return a ? a.slice(5) : null;
}

module.exports = { apply, parse, register, unregister };
