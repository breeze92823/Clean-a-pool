// Hand-drawn SVG icons for the HUD (no image files). Each returns markup.
const svg = (body, vb = '0 0 100 100', cls = 'ic') => `<svg class="${cls}" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
const O = 'stroke="#0d1b3d" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"'

export const ICON = {
  upgrades: svg(`
    <g transform="rotate(-40 50 50)">
      <circle cx="62" cy="58" r="22" fill="#2f8fe0" ${O}/>
      <g fill="#2f8fe0" ${O}>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="57" y="30" width="10" height="12" rx="2" transform="rotate(${a} 62 58)"/>`).join('')}</g>
      <circle cx="62" cy="58" r="9" fill="#bfe6ff" ${O}/>
    </g>
    <path d="M18 82 L52 48" stroke="#0d1b3d" stroke-width="20" stroke-linecap="round"/>
    <path d="M18 82 L52 48" stroke="#ffa62b" stroke-width="11" stroke-linecap="round"/>
    <path d="M50 22a18 18 0 1 0 26 26l-10-2-6-6-2-10z" fill="#ffd24a" ${O}/>`),
  daily: svg(`
    <rect x="12" y="78" width="78" height="10" rx="4" fill="#2f6fd0" ${O}/>
    <rect x="18" y="52" width="18" height="28" rx="3" fill="#2fb4ff" ${O}/>
    <rect x="41" y="38" width="18" height="42" rx="3" fill="#ffc22e" ${O}/>
    <rect x="64" y="16" width="18" height="64" rx="3" fill="#ff4a4a" ${O}/>`),
  inventory: svg(`
    <path d="M38 62 L14 86" stroke="#0d1b3d" stroke-width="18" stroke-linecap="round"/>
    <path d="M38 62 L14 86" stroke="#ffb02e" stroke-width="10" stroke-linecap="round"/>
    <circle cx="58" cy="40" r="28" fill="#2f8fe0" ${O}/>
    <circle cx="58" cy="40" r="19" fill="#8fd6ff" stroke="#0d1b3d" stroke-width="4"/>
    <path d="M46 34q8-10 18-6" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`),
  shop: svg(`
    <rect x="16" y="42" width="68" height="44" rx="6" fill="#ffffff" ${O}/>
    <rect x="40" y="58" width="20" height="28" rx="3" fill="#2f8fe0" ${O}/>
    <path d="M12 42 L20 16 H80 L88 42 Z" fill="#ffffff" ${O}/>
    ${[0, 1, 2, 3].map((i) => `<path d="M${20 + i * 15} 16 L${12 + i * 19} 42 H${21.5 + i * 19} L${27.5 + i * 15} 16 Z" fill="#38c7ff"/>`).join('')}
    <path d="M12 42 L20 16 H80 L88 42 Z" fill="none" ${O}/>
    <path d="M12 42 q9.5 10 19 0 q9.5 10 19 0 q9.5 10 19 0 q9.5 10 19 0" fill="#38c7ff" ${O}/>`),
  achievements: svg(`
    <rect x="18" y="16" width="64" height="76" rx="8" fill="#2f8fe0" ${O}/>
    <rect x="26" y="24" width="48" height="60" rx="4" fill="#ffffff" ${O}/>
    <rect x="36" y="9" width="28" height="14" rx="5" fill="#ffc22e" ${O}/>
    ${[38, 54, 70].map((y) => `<path d="M32 ${y} l5 5 l9-10" stroke="#2fbf5a" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="52" y="${y - 3}" width="16" height="6" rx="3" fill="#9fb9e0"/>`).join('')}`),
  pass: svg(`
    <g transform="rotate(-14 50 50)">
      <path d="M10 30 H90 V44 a8 8 0 0 0 0 16 V74 H10 V60 a8 8 0 0 0 0 -16 Z" fill="#2fd3c4" ${O}/>
      <path d="M20 38 H80 V66 H20 Z" fill="#1aa8a0" opacity="0.5"/>
      <path d="M50 34 l6 12 l13 2 l-9 9 l2 13 l-12-6 l-12 6 l2-13 l-9-9 l13-2z" fill="#ffd84a" ${O}/>
    </g>`),
  coin: svg(`
    <path d="M50 6 L88 28 V72 L50 94 L12 72 V28 Z" fill="#e89a10" stroke="#7a4a00" stroke-width="5" stroke-linejoin="round"/>
    <path d="M50 16 L79 33 V67 L50 84 L21 67 V33 Z" fill="#ffd23f"/>
    <path d="M50 30 L66 39.5 V60.5 L50 70 L34 60.5 V39.5 Z" fill="#f2ab1d" stroke="#c97c00" stroke-width="4"/>
    <path d="M30 30 L50 18" stroke="#fff6c4" stroke-width="6" stroke-linecap="round"/>`, '0 0 100 100', 'coin-ic'),
  trophy: svg(`
    <path d="M30 14 H70 V38 a20 20 0 0 1 -40 0 Z" fill="#ffd23f" ${O}/>
    <path d="M30 22 H16 a14 14 0 0 0 16 22 M70 22 H84 a14 14 0 0 1 -16 22" fill="none" ${O}/>
    <rect x="44" y="56" width="12" height="16" fill="#f2ab1d" ${O}/>
    <rect x="30" y="72" width="40" height="14" rx="4" fill="#2f6fd0" ${O}/>`, '0 0 100 100', 'coin-ic'),
  plus: svg(`<path d="M50 20 V80 M20 50 H80" stroke="#fff" stroke-width="16" stroke-linecap="round"/>`, '0 0 100 100', ''),
  close: svg(`<path d="M22 22 L78 78 M78 22 L22 78" stroke="#fff" stroke-width="16" stroke-linecap="round"/>`, '0 0 100 100', ''),
  music: svg(`<path d="M38 70 V22 L80 14 V62" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round"/><circle cx="30" cy="72" r="11" fill="#fff"/><circle cx="72" cy="64" r="11" fill="#fff"/>`, '0 0 100 100', ''),
  sound: svg(`<path d="M16 38 H34 L56 20 V80 L34 62 H16 Z" fill="#fff"/><path d="M68 34 q12 16 0 32 M78 24 q20 26 0 52" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`, '0 0 100 100', ''),
  smile: svg(`
    <circle cx="40" cy="38" r="24" fill="#ff9a2b" ${O}/>
    <circle cx="56" cy="58" r="30" fill="#ffd23f" ${O}/>
    <circle cx="47" cy="52" r="4" fill="#0d1b3d"/><circle cx="65" cy="52" r="4" fill="#0d1b3d"/>
    <path d="M44 66 q12 12 24 0" fill="none" stroke="#0d1b3d" stroke-width="5" stroke-linecap="round"/>`, '0 0 100 100', ''),
  plusBadge: svg(`
    <path d="M50 6 L88 28 V72 L50 94 L12 72 V28 Z" fill="#2f6fd0" ${O}/>
    <path d="M50 18 L78 34 V66 L50 82 L22 66 V34 Z" fill="#8fd6ff"/>
    <text x="50" y="64" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="40" fill="#0d1b3d">P</text>`, '0 0 100 100', ''),
  star: svg(`<path d="M50 8 l12 26 l28 3 l-21 19 l6 28 l-25-14 l-25 14 l6-28 l-21-19 l28-3z" fill="#ffd84a" ${O}/>`, '0 0 100 100', ''),
  power: svg(`<path d="M56 8 L22 56 H48 L40 92 L78 40 H52 Z" fill="#ffd23f" ${O}/>`, '0 0 100 100', 'r-ic'),
  tank: svg(`<rect x="26" y="18" width="48" height="70" rx="14" fill="#4fb6ff" ${O}/><rect x="40" y="8" width="20" height="12" rx="3" fill="#2f6fd0" ${O}/><path d="M32 54 q9-8 18 0 t18 0 V76 a8 8 0 0 1-8 8 H40 a8 8 0 0 1-8-8Z" fill="#1d7fd8"/>`, '0 0 100 100', 'r-ic'),
  speed: svg(`<path d="M30 80 L50 20 L70 80" fill="none" stroke="#0d1b3d" stroke-width="5"/><path d="M14 40 H44 M8 56 H38 M18 72 H48" stroke="#2fd3c4" stroke-width="9" stroke-linecap="round"/><path d="M52 24 q30 6 34 30 q-14 22 -38 20 z" fill="#ff7a39" ${O}/>`, '0 0 100 100', 'r-ic'),
  luck: svg(`${[0, 90, 180, 270].map((a) => `<circle cx="50" cy="30" r="17" fill="#3fae5a" stroke="#0d1b3d" stroke-width="5" transform="rotate(${a} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="8" fill="#2a8a49"/><path d="M50 58 q4 22 16 32" stroke="#0d1b3d" stroke-width="6" fill="none"/>`, '0 0 100 100', 'r-ic'),
  gift: svg(`<rect x="14" y="40" width="72" height="48" rx="6" fill="#e8362e" ${O}/><rect x="10" y="28" width="80" height="16" rx="5" fill="#ff5a4e" ${O}/><rect x="44" y="28" width="12" height="60" fill="#ffd23f"/><path d="M50 28 q-22-24 -26 -4 q6 6 26 4 q22-24 26-4 q-6 6 -26 4" fill="#ffd23f" ${O}/>`, '0 0 100 100', ''),
  xp: svg(`<path d="M50 8 L86 30 V70 L50 92 L14 70 V30 Z" fill="#8f6bff" ${O}/><text x="50" y="62" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="32" fill="#fff">XP</text>`, '0 0 100 100', ''),
  lock: svg(`<rect x="22" y="44" width="56" height="44" rx="8" fill="#7f8ba0" ${O}/><path d="M34 44 V32 a16 16 0 0 1 32 0 V44" fill="none" ${O}/>`, '0 0 100 100', ''),
}

// --- More icons for the lobby screens (sized by CSS) ---------------------------------------------
const S2 = (body) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
const OL = 'stroke="#0d1b3d" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"'
// A spin ticket in `color`, `n` stacked.
export function ticket(color = '#3fc4e8', n = 1) {
  let body = ''
  for (let i = n - 1; i >= 0; i--) {
    const dx = i * 6
    const dy = -i * 6
    body += `<g transform="translate(${dx} ${dy}) rotate(-14 50 50)"><path d="M12 32 H88 V44 a7 7 0 0 0 0 14 V70 H12 V58 a7 7 0 0 0 0 -14 Z" fill="${color}" ${OL}/><circle cx="50" cy="51" r="11" fill="#fff" stroke="#0d1b3d" stroke-width="4"/><path d="M44 51 l4 4 l8-8" stroke="#2f6fd0" stroke-width="4" fill="none" stroke-linecap="round"/></g>`
  }
  return S2(body)
}
export const XICON = {
  scan: S2(`<circle cx="50" cy="50" r="38" fill="#2fb4e8" ${OL}/><circle cx="50" cy="50" r="27" fill="#0d3a5c"/><path d="M50 50 L50 25 A25 25 0 0 1 72 40 Z" fill="#5fffd0" opacity="0.8"/><circle cx="50" cy="50" r="5" fill="#5fffd0"/><circle cx="62" cy="58" r="3" fill="#ffd23f"/><circle cx="38" cy="40" r="2.5" fill="#ffd23f"/>`),
  speed: S2(`<circle cx="46" cy="56" r="32" fill="#ffd23f" ${OL}/><circle cx="46" cy="56" r="22" fill="#fff"/><path d="M46 56 V40 M46 56 L58 62" stroke="#0d1b3d" stroke-width="6" stroke-linecap="round"/><rect x="38" y="12" width="16" height="12" rx="3" fill="#ffd23f" ${OL}/><path d="M74 30 L90 22 M78 44 L94 40 M80 58 L94 60" stroke="#2fb4e8" stroke-width="7" stroke-linecap="round"/>`),
  cleanTools: S2(`<path d="M18 74 L46 46" stroke="#0d1b3d" stroke-width="14" stroke-linecap="round"/><path d="M18 74 L46 46" stroke="#ffb02e" stroke-width="7" stroke-linecap="round"/><rect x="42" y="18" width="46" height="34" rx="8" fill="#ffd23f" ${OL} transform="rotate(25 65 35)"/><circle cx="76" cy="72" r="6" fill="#bff3ff"/><circle cx="66" cy="84" r="4" fill="#bff3ff"/><circle cx="84" cy="86" r="3" fill="#bff3ff"/>`),
  cart: S2(`<path d="M14 34 H86 L78 64 H22 Z" fill="#2fb4e8" ${OL}/><path d="M22 40 H78" stroke="#bfefff" stroke-width="5"/><circle cx="30" cy="76" r="9" fill="#ffd23f" ${OL}/><circle cx="70" cy="76" r="9" fill="#ffd23f" ${OL}/>`),
  water: S2(`<path d="M36 14 C24 34 14 46 14 60 a22 22 0 0 0 44 0 C58 46 48 34 36 14Z" fill="#2fb4e8" ${OL}/><path d="M70 34 C62 48 56 56 56 66 a15 15 0 0 0 30 0 C86 56 78 48 70 34Z" fill="#5fd3ff" ${OL}/><path d="M26 58 q2 10 10 12" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`),
  bag: S2(`<path d="M30 30 Q50 16 70 30 L64 36 H36 Z" fill="#5b2a9c" ${OL}/><path d="M36 36 C14 50 14 90 50 90 C86 90 86 50 64 36 Z" fill="#7a3fd0" ${OL}/><path d="M34 64 c8 -12 14 -12 16 0 c2 12 8 12 16 0 c-8 -12 -14 -12 -16 0 c-2 12 -8 12 -16 0Z" fill="none" stroke="#e8c8ff" stroke-width="6"/>`),
  gift: S2(`<rect x="14" y="40" width="72" height="48" rx="6" fill="#e8362e" ${OL}/><rect x="10" y="28" width="80" height="16" rx="5" fill="#ff5a4e" ${OL}/><rect x="44" y="28" width="12" height="60" fill="#ffd23f"/><path d="M50 28 q-22-24 -26 -4 q6 6 26 4 q22-24 26-4 q-6 6 -26 4" fill="#ffd23f" ${OL}/>`),
  fan: S2(`<circle cx="50" cy="50" r="46" fill="#f6e7c6" stroke="#0d4a5c" stroke-width="5"/>${[0, 120, 240].map((a) => `<path d="M50 50 C40 30 46 14 60 14 C72 16 70 34 50 50Z" fill="#2fb8c8" stroke="#0d4a5c" stroke-width="3" transform="rotate(${a} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="7" fill="#f6e7c6" stroke="#0d4a5c" stroke-width="3"/>`),
  wrench: S2(`<path d="M22 82 L56 48" stroke="#0d1b3d" stroke-width="20" stroke-linecap="round"/><path d="M22 82 L56 48" stroke="#ffa62b" stroke-width="11" stroke-linecap="round"/><path d="M52 24a18 18 0 1 0 26 26l-10-2-6-6-2-10z" fill="#2f8fe0" ${OL}/>`),
  stopwatch: S2(`<circle cx="50" cy="56" r="32" fill="#ffd23f" ${OL}/><circle cx="50" cy="56" r="22" fill="#fff"/><path d="M38 56 l8 8 l16-16" stroke="#2f6fd0" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="42" y="12" width="16" height="12" rx="3" fill="#ffd23f" ${OL}/><path d="M70 70 l14 -6 l-6 14 l10 -2" stroke="#2fb4e8" stroke-width="6" fill="none" stroke-linecap="round"/>`),
}
