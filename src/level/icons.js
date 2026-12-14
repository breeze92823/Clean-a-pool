// Level HUD icons (inline SVG, no image files).
const svg = (body) => `<svg class="lv-ic" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
const O = 'stroke="#0d1b3d" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"'

export const LICON = {
  net: svg(`<path d="M30 70 L86 14" stroke="#0d1b3d" stroke-width="14" stroke-linecap="round"/><path d="M30 70 L86 14" stroke="#c8d6e6" stroke-width="7" stroke-linecap="round"/>
    <path d="M8 58 L44 50 L52 76 L20 90 Z" fill="#2fd35a" ${O}/>
    <path d="M16 62 L46 56 M14 72 L48 64 M18 82 L50 72 M22 58 L30 88 M33 55 L40 84" stroke="#0f7a2a" stroke-width="3" fill="none"/>`),
  sponge: svg(`<g transform="rotate(-18 50 50)"><rect x="14" y="30" width="72" height="30" rx="10" fill="#ffd23f" ${O}/><rect x="14" y="54" width="72" height="16" rx="6" fill="#1f9f7a" ${O}/>
    <circle cx="32" cy="42" r="3.5" fill="#d9a420"/><circle cx="50" cy="38" r="3" fill="#d9a420"/><circle cx="66" cy="45" r="4" fill="#d9a420"/><circle cx="42" cy="50" r="2.5" fill="#d9a420"/></g>`),
  bag: svg(`<path d="M30 30 Q50 20 70 30 L82 78 Q50 96 18 78 Z" fill="#20242c" ${O}/><path d="M38 28 L32 12 M50 26 L50 10 M62 28 L68 12" stroke="#0d1b3d" stroke-width="6" stroke-linecap="round"/><path d="M30 46 Q50 40 70 46" stroke="#4a5262" stroke-width="4" fill="none"/>`),
  drop: svg(`<path d="M50 8 C50 8 18 46 18 64 A32 32 0 0 0 82 64 C82 46 50 8 50 8 Z" fill="#2fc6ff" ${O}/><path d="M34 62 Q34 76 46 80" stroke="#bff0ff" stroke-width="6" fill="none" stroke-linecap="round"/>`),
  bucket: svg(`<path d="M18 34 L28 88 H72 L82 34 Z" fill="#7d8896" ${O}/><ellipse cx="50" cy="34" rx="32" ry="10" fill="#6fd6ff" ${O}/><path d="M18 34 Q50 -6 82 34" stroke="#0d1b3d" stroke-width="5" fill="none"/>`),
  bin: svg(`<rect x="22" y="30" width="56" height="58" rx="5" fill="#1d2b45" ${O}/><rect x="16" y="20" width="68" height="14" rx="4" fill="#e9c03a" ${O}/><circle cx="30" cy="88" r="7" fill="#14181f" ${O}/><path d="M38 44 V76 M50 44 V76 M62 44 V76" stroke="#3a4a6a" stroke-width="5"/>`),
  valve: svg(`<circle cx="50" cy="44" r="28" fill="none" stroke="#0d1b3d" stroke-width="14"/><circle cx="50" cy="44" r="28" fill="none" stroke="#e23b3b" stroke-width="8"/><path d="M22 44 H78 M50 16 V72" stroke="#e23b3b" stroke-width="7"/><rect x="40" y="70" width="20" height="24" fill="#7f8c9c" ${O}/>`),
  rinse: svg(`<path d="M50 10 C50 10 22 44 22 62 A28 28 0 0 0 78 62 C78 44 50 10 50 10 Z" fill="#2fc6ff" ${O}/>`),
  gun: svg(`<rect x="14" y="36" width="56" height="22" rx="6" fill="#2b6fd6" ${O}/><rect x="70" y="42" width="22" height="9" rx="3" fill="#c8d0da" ${O}/><rect x="26" y="56" width="14" height="28" rx="4" fill="#1f2a38" ${O}/><circle cx="40" cy="30" r="12" fill="#7dd8ff" ${O}/>`),
  magnet: svg(`<path d="M24 20 V56 A26 26 0 0 0 76 56 V20 H58 V56 A8 8 0 0 1 42 56 V20 Z" fill="#e23b3b" ${O}/><rect x="24" y="14" width="18" height="14" fill="#d9dde3" ${O}/><rect x="58" y="14" width="18" height="14" fill="#d9dde3" ${O}/>`),
  scan: svg(`<circle cx="44" cy="44" r="26" fill="#bff0ff" ${O}/><path d="M64 64 L86 86" stroke="#0d1b3d" stroke-width="12" stroke-linecap="round"/>`),
  pick: svg(`<path d="M18 34 L28 88 H72 L82 34 Z" fill="#7d8896" ${O}/><ellipse cx="50" cy="34" rx="32" ry="10" fill="#6fd6ff" ${O}/><path d="M50 20 V2 M40 12 L50 2 L60 12" stroke="#2fbf5a" stroke-width="8" fill="none" stroke-linecap="round"/>`),
  check: svg(`<path d="M18 52 L40 74 L84 26" stroke="#ffffff" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`),
  book: svg(`<path d="M14 22 Q32 14 50 24 Q68 14 86 22 V84 Q68 76 50 86 Q32 76 14 84 Z" fill="#ff8a3d" ${O}/><path d="M50 24 V86" stroke="#0d1b3d" stroke-width="5"/><path d="M22 34 Q32 30 42 35 M22 46 Q32 42 42 47 M58 35 Q68 30 78 34" stroke="#ffe2c4" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="68" cy="56" r="9" fill="#ffd23f" ${O}/>`),
  tap: svg(`<rect x="40" y="40" width="20" height="54" fill="#8a5a32" ${O}/><path d="M50 40 V26 H80 V40" fill="none" stroke="#0d1b3d" stroke-width="14" stroke-linejoin="round"/><path d="M50 40 V26 H80 V40" fill="none" stroke="#c9a13a" stroke-width="7" stroke-linejoin="round"/><circle cx="50" cy="20" r="10" fill="#d8333a" ${O}/><path d="M80 50 Q76 60 80 66 Q84 60 80 50" fill="#2fc6ff" stroke="#0d1b3d" stroke-width="3"/>`),
  rent: svg(`<circle cx="50" cy="50" r="38" fill="#ffd23f" ${O}/><text x="50" y="66" font-size="44" text-anchor="middle" font-family="Fredoka, Arial" font-weight="700" fill="#b36b00">$</text>`),
  poleBrush: svg(`<path d="M86 8 L44 58" stroke="#0d1b3d" stroke-width="13" stroke-linecap="round"/><path d="M86 8 L44 58" stroke="#c8d6e6" stroke-width="6" stroke-linecap="round"/>
    <g transform="rotate(-20 40 66)"><rect x="10" y="56" width="62" height="16" rx="5" fill="#2a86d8" ${O}/><path d="M16 74 V88 M24 74 V88 M32 74 V88 M40 74 V88 M48 74 V88 M56 74 V88 M64 74 V88" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/><path d="M16 74 V88 M32 74 V88 M48 74 V88 M64 74 V88" stroke="#0d1b3d" stroke-width="1.5"/></g>`),
  scraper: svg(`<path d="M76 14 L50 46" stroke="#0d1b3d" stroke-width="20" stroke-linecap="round"/><path d="M76 14 L50 46" stroke="#ff8a2b" stroke-width="12" stroke-linecap="round"/>
    <path d="M38 40 L62 60 L36 90 L10 70 Z" fill="#dfe6ee" ${O}/><path d="M14 72 L38 88" stroke="#ffffff" stroke-width="4"/>`),
  powerScrubber: svg(`<rect x="44" y="8" width="40" height="10" rx="4" fill="#1d2230" ${O}/><path d="M60 18 L52 38" stroke="#0d1b3d" stroke-width="7"/><path d="M26 40 H74 L78 62 H22 Z" fill="#e0384f" ${O}/>
    <ellipse cx="50" cy="72" rx="40" ry="12" fill="#3fd0a0" ${O}/><path d="M18 82 Q10 90 6 84 M82 82 Q92 88 94 80" stroke="#ffffff" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="12" cy="66" r="5" fill="#fff" ${O}/><circle cx="90" cy="64" r="4" fill="#fff" ${O}/>`),
  foamCannon: svg(`<rect x="10" y="46" width="50" height="18" rx="5" fill="#8f5fe0" ${O}/><rect x="20" y="18" width="26" height="30" rx="8" fill="#f2f5fa" ${O}/><path d="M60 52 H72" stroke="#0d1b3d" stroke-width="10"/><path d="M70 44 L84 38 V72 L70 66 Z" fill="#ffd23f" ${O}/><rect x="22" y="62" width="12" height="24" rx="4" fill="#2a2f3a" ${O}/>
    <circle cx="90" cy="30" r="7" fill="#fff" ${O}/><circle cx="94" cy="54" r="5" fill="#fff" ${O}/><circle cx="88" cy="80" r="6" fill="#fff" ${O}/>`),
  roboCleaner: svg(`<rect x="12" y="38" width="76" height="34" rx="10" fill="#2fc4a0" ${O}/><rect x="8" y="66" width="84" height="16" rx="7" fill="#1d2230" ${O}/><rect x="56" y="46" width="22" height="12" rx="3" fill="#0f1420"/><circle cx="62" cy="52" r="2.5" fill="#7dff9e"/><circle cx="72" cy="52" r="2.5" fill="#7dff9e"/>
    <path d="M28 38 V20" stroke="#0d1b3d" stroke-width="4"/><circle cx="28" cy="18" r="6" fill="#ff5a4e" ${O}/>`),
}
