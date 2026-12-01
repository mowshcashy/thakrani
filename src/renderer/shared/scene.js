'use strict';
/*
 * scene.js — مشهد السماء الحي خلف المواقيت (مشترك بين نافذة التطبيق وودجت سطح المكتب).
 * يُرسم كله بـ SVG من وقت اليوم الفعلي: لون السماء (ليل/فجر/نهار/غروب)، موضع الشمس
 * على مسارها بين الشروق والغروب، القمر بطوره ليلًا، النجوم، وجبال في الأفق.
 * لا صور خارجية — فيبقى خفيفًا ويتبع ألوان الهوية.
 *
 *   Scene.svg(payload, now?)  → نص SVG يملأ حاويته
 *   Scene.icon(key)           → أيقونة الصلاة (fajr, sunrise, dhuhr, asr, maghrib, isha)
 */
(function () {
  const mins = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
  const SYN = 29.530588853;

  function moon(d) {
    const jd = d.getTime() / 86400000 + 2440587.5;
    const age = (((jd - 2451550.1) % SYN) + SYN) % SYN;
    return { illum: (1 - Math.cos((2 * Math.PI * age) / SYN)) / 2, waxing: age < SYN / 2 };
  }
  function moonLit(cx, cy, r, m) {
    const rx = Math.abs(1 - 2 * m.illum) * r;
    const o = m.waxing ? 1 : 0;
    const i = m.illum > 0.5 ? o : 1 - o;
    return `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${o} ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${i} ${cx} ${cy - r} Z`;
  }

  const SKY = {
    night: ['#01050a', '#041019', '#0a2a2b'],
    dawn: ['#0a1426', '#2b3560', '#c9785a', '#f6c98f'],
    day: ['#0a3350', '#1c6e8c', '#86d3c2'],
    dusk: ['#0e1230', '#5a2f5a', '#e2703a', '#ffc67a'],
  };
  const BACK = { night: '#06201f', dawn: '#26304f', day: '#0f4b4c', dusk: '#3a2440' };
  const GLOW = { night: '#c9ffe6', dawn: '#ffd9a0', day: '#fff2c4', dusk: '#ffb060' };

  function state(p, now) {
    const get = (k) => (p.prayers.find((x) => x.key === k) || {}).time;
    const r = mins(p.sunrise && p.sunrise.time), s = mins(get('maghrib')), fj = mins(get('fajr'));
    const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    let phase = 'night';
    if (t >= fj - 10 && t < r + 35) phase = 'dawn';
    else if (t >= r + 35 && t < s - 45) phase = 'day';
    else if (t >= s - 45 && t < s + 35) phase = 'dusk';
    const sunF = (t - r) / (s - r); // <0 قبل الشروق، >1 بعد الغروب
    const night = 1440 - s + r;
    const since = t >= s ? t - s : t + 1440 - s;
    return { phase, sunF, moonF: since / night, sunUp: sunF >= 0 && sunF <= 1 };
  }

  /* ── واقعية المشهد: سلاسل جبال بضباب المسافات، غيوم، هالة ووهج للشمس ── */
  // سماء أقرب للطبيعة (من الأعلى للأفق)
  const SKY2 = {
    night: ['#02040c', '#060d1f', '#0d1b33', '#16304a'],
    dawn: ['#131c3a', '#3a3f6e', '#a8667a', '#f0a070', '#ffd9a3'],
    day: ['#1d4f86', '#3f7fb4', '#86b6d6', '#cfe3ea'],
    dusk: ['#141833', '#4a2f5e', '#b5524a', '#f08a3c', '#ffcf85'],
  };
  const HAZE = { night: '#1b3550', dawn: '#f2b48a', day: '#c4dbe4', dusk: '#f3a058' }; // لون الأفق (الضباب)
  const NEAR = { night: '#02060a', dawn: '#0d0f1c', day: '#10262a', dusk: '#0e0a14' }; // أقرب جبل

  function mix(a, b, t) {
    const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
    const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  // ضجيج ثابت بالبذرة → خط قمم طبيعي (مجموع أوكتافات)
  function ridge(seed, base, amp) {
    const rnd = (n) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
    const noise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return rnd(i) * (1 - u) + rnd(i + 1) * u; };
    let d = `M0 400 L0 ${base}`;
    for (let x = 0; x <= 800; x += 8) {
      const t = x / 800;
      const h = noise(t * 3 + seed) * 0.55 + noise(t * 7 + seed * 2) * 0.27 + noise(t * 17 + seed * 3) * 0.12 + noise(t * 41 + seed * 5) * 0.06;
      d += ` L${x} ${(base - h * amp).toFixed(1)}`;
    }
    return d + ' L800 400Z';
  }
  const RIDGES = [[3, 268, 70], [11, 292, 86], [23, 318, 96], [37, 350, 92], [51, 392, 70]].map(([s, b, a]) => ridge(s, b, a));

  let uid = 0;
  function svg(p, at) {
    const now = at || new Date();
    if (!p || !p.prayers || !p.prayers.length || !p.sunrise) return '';
    const st = state(p, now);
    const ph = st.phase;
    const id = 'sc' + (++uid);
    const cols = SKY2[ph];
    const stops = cols.map((c, i) => `<stop offset="${(i / (cols.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('');
    const f = Math.max(-0.06, Math.min(1.06, st.sunF));
    const sx = (680 - 560 * f).toFixed(1);
    const sy = (270 - 215 * Math.sin(Math.PI * Math.max(0, Math.min(1, f))) + (f < 0 || f > 1 ? 30 : 0)).toFixed(1);
    const showSun = ph !== 'night';
    const low = ph === 'dawn' || ph === 'dusk';
    const sunCol = low ? '#ffe9c2' : '#fffdf2';
    const glow = GLOW[ph];
    const m = moon(now);
    const mf = Math.max(0, Math.min(1, st.moonF));
    const mx = +(660 - 520 * mf).toFixed(1);
    const my = +(215 - 160 * Math.sin(Math.PI * mf)).toFixed(1);
    const showMoon = !st.sunUp;
    const starOp = ph === 'night' ? 1 : ph === 'day' ? 0 : 0.3;
    let stars = '';
    if (starOp) {
      for (let i = 0; i < 70; i++) {
        const a = Math.sin(i * 91.7) * 43758.5; const b = Math.sin(i * 37.3) * 12543.1; const c = Math.sin(i * 13.9) * 9973.3;
        const x = (a - Math.floor(a)) * 800, y = (b - Math.floor(b)) * 250, k = c - Math.floor(c);
        stars += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(0.4 + k * 0.9).toFixed(2)}" fill="#fff" opacity="${((0.25 + k * 0.7) * starOp * (1 - y / 330)).toFixed(2)}"/>`;
      }
    }
    // الجبال: الأبعد بلون الضباب، والأقرب داكن (منظور جوي)
    const mountains = RIDGES.map((d, i) => {
      const t = i / (RIDGES.length - 1);
      return `<path d="${d}" fill="${mix(HAZE[ph], NEAR[ph], 0.38 + t * 0.62)}"/>` +
        (i < RIDGES.length - 1 ? `<path d="${d}" fill="url(#${id}h)" opacity="${(0.5 - t * 0.4).toFixed(2)}"/>` : '');
    }).join('');
    const cloudOp = { night: 0.10, dawn: 0.5, day: 0.42, dusk: 0.55 }[ph];
    const cloudCol = { night: '#8fa9c9', dawn: '#ffc9a8', day: '#ffffff', dusk: '#ffb27a' }[ph];

    return `<svg class="scene-svg" viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>
        <radialGradient id="${id}g"><stop offset="0" stop-color="${glow}" stop-opacity=".95"/><stop offset=".12" stop-color="${glow}" stop-opacity=".55"/><stop offset=".4" stop-color="${glow}" stop-opacity=".16"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
        <radialGradient id="${id}m"><stop offset="0" stop-color="#dfeaff" stop-opacity=".5"/><stop offset=".3" stop-color="#b9cdf5" stop-opacity=".14"/><stop offset="1" stop-color="#b9cdf5" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${HAZE[ph]}" stop-opacity="0"/><stop offset="1" stop-color="${HAZE[ph]}" stop-opacity=".9"/></linearGradient>
        <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020705" stop-opacity="0"/><stop offset=".6" stop-color="#020705" stop-opacity=".42"/><stop offset="1" stop-color="#020705" stop-opacity=".9"/></linearGradient>
        <linearGradient id="${id}cm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <mask id="${id}k"><rect width="800" height="300" fill="url(#${id}cm)"/></mask>
        <filter id="${id}c" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".006 .022" numOctaves="5" seed="8"/>
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 2.6 -1.25"/>
          <feGaussianBlur stdDeviation="2.5"/>
          <feFlood flood-color="${cloudCol}"/><feComposite operator="in" in2="SourceGraphic"/>
        </filter>
        <filter id="${id}b"><feGaussianBlur stdDeviation="${low ? 5 : 3}"/></filter>
        <filter id="${id}n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .09 0"/></filter>
      </defs>
      <rect width="800" height="400" fill="url(#${id}s)"/>
      ${stars}
      ${showSun ? `<circle cx="${sx}" cy="${sy}" r="${low ? 330 : 250}" fill="url(#${id}g)"/>` : ''}
      ${showMoon ? `<circle cx="${mx}" cy="${my}" r="95" fill="url(#${id}m)"/><circle cx="${mx}" cy="${my}" r="15" fill="#18243a"/><path d="${moonLit(mx, my, 15, m)}" fill="#f1f4fb"/>` : ''}
      <g mask="url(#${id}k)" opacity="${cloudOp}"><rect width="800" height="300" filter="url(#${id}c)"/></g>
      ${showSun ? `<circle cx="${sx}" cy="${sy}" r="${low ? 20 : 15}" fill="${sunCol}" filter="url(#${id}b)"/><circle cx="${sx}" cy="${sy}" r="${low ? 15 : 11}" fill="#fff"/>` : ''}
      ${mountains}
      ${showSun && low ? `<ellipse cx="${sx}" cy="290" rx="420" ry="60" fill="url(#${id}g)" opacity=".5"/>` : ''}
      <rect width="800" height="400" filter="url(#${id}n)"/>
      <rect y="150" width="800" height="250" fill="url(#${id}f)"/>
    </svg>`;
  }

  const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    fajr: I('<path d="M17.5 13.5A6.5 6.5 0 0 1 9 5a6.5 6.5 0 1 0 8.5 8.500z"/><path d="M3 20h18"/>'),
    sunrise: I('<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 4v5M9.5 6.500 12 4l2.500 2.500M4.500 12.500l1.400 1.400M19.500 12.500l-1.400 1.400"/>'),
    dhuhr: I('<circle cx="12" cy="12" r="4.200"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>'),
    asr: I('<circle cx="9" cy="9" r="3.400"/><path d="M9 2.800v1.700M2.800 9h1.700M4.600 4.600l1.200 1.200M13.400 4.600l-1.200 1.200"/><path d="M9 19h8.500a3.500 3.500 0 0 0 .4-6.980A5 5 0 0 0 8.300 13.400 2.900 2.900 0 0 0 9 19z"/>'),
    maghrib: I('<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 4v5M9.500 6.500 12 9l2.500-2.500M4.500 12.500l1.400 1.400M19.500 12.500l-1.400 1.400"/>'),
    isha: I('<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/><path d="M16.500 4.500v3M15 6h3"/>'),
  };

  window.Scene = { svg, icon: (k) => ICONS[k] || ICONS.dhuhr, state };
})();
