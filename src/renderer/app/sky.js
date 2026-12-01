'use strict';
/*
 * sky.js — بطاقة «السماء الآن» في صفحة المواقيت.
 * نهارًا: قوس مسار الشمس من الشروق إلى الغروب، وقرص الشمس عند موضعه الآن،
 * والصلوات معلّمة على المسار في أوقاتها (الظهر قرب القمة، العصر في النزول).
 * ليلًا: القوس نفسه مسار الليل من الغروب إلى الشروق، وعليه القمر بطوره الحقيقي.
 *
 * طور القمر محسوب فلكيًا من عمر القمر (الشهر الاقتراني 29.53 يومًا من اقتران معلوم)،
 * وهو تقريب للعرض — رؤية الهلال الشرعية شأن آخر.
 */
(function () {
  const ar = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
  const mins = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };

  const SYNODIC = 29.530588853;
  function moon(date = new Date()) {
    const jd = date.getTime() / 86400000 + 2440587.5;
    const age = (((jd - 2451550.1) % SYNODIC) + SYNODIC) % SYNODIC;
    const illum = (1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2;
    const name = age < 1 || age > 28.53 ? 'محاق'
      : age < 6.38 ? 'هلال متزايد' : age < 8.38 ? 'تربيع أول' : age < 13.77 ? 'أحدب متزايد'
        : age < 15.77 ? 'بدر' : age < 21.15 ? 'أحدب متناقص' : age < 23.15 ? 'تربيع أخير' : 'هلال متناقص';
    return { age, illum, name, waxing: age < SYNODIC / 2 };
  }

  /** مسار الجزء المضيء من قرص القمر (نصف الكرة الشمالي: المتزايد مضيء من اليمين). */
  function moonLit(cx, cy, r, m) {
    const k = m.illum;
    const rx = Math.abs(1 - 2 * k) * r; // نصف قطر حدّ الإضاءة الإهليلجي
    const outerSweep = m.waxing ? 1 : 0;
    const innerSweep = k > 0.5 ? outerSweep : 1 - outerSweep;
    return `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;
  }

  // هندسة القوس (RTL: الزمن يمشي من اليمين لليسار مثل خط سير الصلوات)
  const W = 800, H = 250, X0 = 730, X1 = 70, BASE = 196, PEAK = 150;
  const pt = (f) => ({ x: X0 + (X1 - X0) * f, y: BASE - PEAK * Math.sin(Math.PI * Math.max(0, Math.min(1, f))) });

  function html(p, clock, at) {
    const get = (k) => (p.prayers.find((x) => x.key === k) || {}).time;
    const rise = p.sunrise && p.sunrise.time;
    const set = get('maghrib');
    if (!rise || !set) return '';
    const now = at || new Date();
    const nowM = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    const r = mins(rise), s = mins(set);
    const day = nowM >= r && nowM < s;
    const m = moon(now);

    let f, marks, title, sub;
    if (day) {
      f = (nowM - r) / (s - r);
      marks = [['الشروق', rise, 0], ['الظهر', get('dhuhr')], ['العصر', get('asr')], ['المغرب', set, 1]];
      marks = marks.map(([n, t, fx]) => [n, t, fx != null ? fx : (mins(t) - r) / (s - r)]);
      const left = s - nowM;
      title = 'الشمس الآن';
      sub = `باقي على الغروب ${dur(left)}`;
    } else {
      const night = 1440 - s + r; // من الغروب إلى شروق الغد
      const since = nowM >= s ? nowM - s : nowM + 1440 - s;
      f = since / night;
      const at = (t) => { const x = mins(t); return (x >= s ? x - s : x + 1440 - s) / night; };
      marks = [['المغرب', set, 0], ['العشاء', get('isha'), at(get('isha'))], ['الفجر', get('fajr'), at(get('fajr'))], ['الشروق', rise, 1]];
      title = 'القمر الليلة';
      sub = `${m.name}، مضيء ${ar(Math.round(m.illum * 100))}٪`;
    }
    const c = pt(f);
    // القوس كمسار: نقاط كثيرة تكفي لنعومة المنحنى
    let d = '';
    for (let i = 0; i <= 60; i++) { const q = pt(i / 60); d += (i ? ' L ' : 'M ') + q.x.toFixed(1) + ' ' + q.y.toFixed(1); }
    let done = '';
    const steps = Math.max(1, Math.round(60 * f));
    for (let i = 0; i <= steps; i++) { const q = pt((i / steps) * f); done += (i ? ' L ' : 'M ') + q.x.toFixed(1) + ' ' + q.y.toFixed(1); }

    const body = day
      ? `<circle cx="${c.x}" cy="${c.y}" r="34" fill="url(#skyGlow)"/><circle cx="${c.x}" cy="${c.y}" r="13" fill="#ffd98a"/><circle cx="${c.x}" cy="${c.y}" r="13" fill="none" stroke="#fff3d1" stroke-width="1.5"/>`
      : `<circle cx="${c.x}" cy="${c.y}" r="34" fill="url(#moonGlow)"/><circle cx="${c.x}" cy="${c.y}" r="14" fill="#1b2a25" stroke="rgba(255,255,255,.28)" stroke-width="1"/><path d="${moonLit(c.x, c.y, 14, m)}" fill="#eef7f1"/>`;

    const stars = day ? '' : [[120, 40], [210, 86], [330, 30], [470, 62], [585, 34], [690, 78], [400, 110], [260, 140], [560, 128]]
      .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1 : 1.6}" fill="#fff" opacity="${0.25 + (i % 4) * 0.12}"/>`).join('');

    const dayLen = s - r;
    return `
      <div class="sky-head">
        <div><div class="home-h" style="margin:0">${title}</div><div class="sky-sub">${sub}</div></div>
        <div class="sky-facts">
          <span><i>الشروق</i><b>${clock(rise)}</b></span>
          <span><i>الغروب</i><b>${clock(set)}</b></span>
          <span><i>طول النهار</i><b>${dur(dayLen)}</b></span>
          <span><i>القمر</i><b>${m.name}</b></span>
        </div>
      </div>
      <svg class="sky-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}">
        <defs>
          <radialGradient id="skyGlow"><stop offset="0" stop-color="#ffd98a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
          <radialGradient id="moonGlow"><stop offset="0" stop-color="#c9ffe6" stop-opacity=".35"/><stop offset="1" stop-color="#c9ffe6" stop-opacity="0"/></radialGradient>
          <linearGradient id="skyDone" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="${day ? '#d8bb7e' : '#54e0a8'}" stop-opacity=".25"/><stop offset="1" stop-color="${day ? '#ffd98a' : '#c9ffe6'}"/></linearGradient>
        </defs>
        ${stars}
        <line x1="30" y1="${BASE}" x2="${W - 30}" y2="${BASE}" class="sky-horizon"/>
        <path d="${d}" class="sky-arc"/>
        <path d="${done}" class="sky-done" stroke="url(#skyDone)"/>
        ${marks.map(([n, t, fx]) => { const q = pt(fx); const past = fx <= f; return `
          <circle cx="${q.x}" cy="${q.y}" r="4.5" class="sky-mark ${past ? 'past' : ''}"/>
          <text x="${q.x}" y="${BASE + 22}" class="sky-n">${n}</text>
          <text x="${q.x}" y="${BASE + 41}" class="sky-t">${clock(t)}</text>
          <line x1="${q.x}" y1="${q.y + 7}" x2="${q.x}" y2="${BASE}" class="sky-drop"/>`; }).join('')}
        ${body}
      </svg>`;
  }

  function dur(m) {
    m = Math.max(0, Math.round(m));
    const h = Math.floor(m / 60), mm = m % 60;
    const hw = h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : h <= 10 ? `${ar(h)} ساعات` : `${ar(h)} ساعة`;
    const mw = mm === 1 ? 'دقيقة' : mm === 2 ? 'دقيقتان' : mm <= 10 ? `${ar(mm)} دقائق` : `${ar(mm)} دقيقة`;
    if (!h) return mw;
    return mm ? `${hw} و${mw}` : hw;
  }

  window.Sky = { html, moon };
})();
