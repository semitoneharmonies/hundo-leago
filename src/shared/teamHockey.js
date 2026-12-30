// Each tile returns the background, vector artwork and repeat width at 180 units high.
function wordmark(ink, x, y, scale) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="${ink}" fill-rule="evenodd">` +
    `<path d="M0 0h7v7h8V0h7v20h-7v-7H7v7H0ZM26 0h7v14h8V0h7v15q0 5-5 5H31q-5 0-5-5ZM52 0h7l9 10V0h7v20h-7l-9-10v10h-7Z` +
    `M79 0H95Q102 0 102 7V13Q102 20 95 20H79ZM86 6v8h9V6ZM111 0H124Q129 0 129 5V15Q129 20 124 20H111Q106 20 106 15V5Q106 0 111 0ZM113 6V14H122V6Z"/></g>`;
}

function hockeySticks({ one, two, three }) {
  const stick = (shaft, letters, flipped = false) =>
    `<path fill="${shaft}" stroke="#000" stroke-width="3" d="M14 151H487Q517 151 536 128L577 76Q586 65 599 75Q612 86 601 100L557 150Q537 172 488 172H14Z"/>` +
    `<g fill="${three}" stroke="#111" stroke-width="2.5">` +
      `<path d="M14 149Q6 161 14 174L31 172H106V151H31ZM527 137Q547 145 553 154L601 100Q612 86 599 75Q586 65 577 76Z"/>` +
      `<path fill="none" d="M26 151 20 172M43 151 34 172M59 151 50 172M75 151 66 172M91 151 82 172M106 152 98 172M538 126Q555 132 564 141M549 112Q567 117 576 128M561 97Q580 102 588 115M573 82Q592 87 600 101M586 73 607 88"/>` +
    `</g>${flipped ? `<g transform="translate(565 324) rotate(180)">${wordmark(letters, 234, 154, .75)}</g>` : wordmark(letters, 234, 154, .75)}`;
  return [two,
    `<rect width="620" height="180" fill="#030715" opacity=".88"/>` +
    `<g id="top" transform="translate(310 180) rotate(180)">${stick(one, two, true)}</g>` +
    `<use href="#top" x="620"/>` + stick(two, one), 620];
}

function rinkside({ one, two, three }) {
  const seats = [0, 22, 44].map((y, i) =>
    `<rect x="0" y="${y}" width="480" height="22" fill="url(#seats)" opacity="${.66 + i * .17}"/>`
  ).join("");
  return [one, `<defs>` +
    `<pattern id="seats" width="32" height="22" patternUnits="userSpaceOnUse">` +
      `<rect x="2" y="1" width="28" height="22" rx="6" fill="${two}"/>` +
      `<path fill="#fff" opacity=".24" d="M5 6Q7 0 27 4L26 6Z"/>` +
      `<path fill="#000" opacity=".38" d="M2 12H5V16Q16 11 27 16V12H30V22H2Z"/>` +
      `<path stroke="${two}" stroke-width="3" d="M6 19H26"/>` +
    `</pattern>` +
    `<linearGradient id="glass" x2="0" y2="1"><stop stop-color="${three}" stop-opacity=".12"/><stop offset="1" stop-color="${three}" stop-opacity=".52"/></linearGradient>` +
    `<pattern id="panels" width="80" height="52" patternUnits="userSpaceOnUse" y="28">` +
      `<path d="M0 0V52M80 0V52" stroke="${one}" stroke-width="6"/><path d="M2 0V52" stroke="${three}" stroke-width="2"/>` +
      `<path fill="#fff" opacity=".23" d="M48 0H63L32 52H17ZM68 0H73L42 52H37Z"/>` +
    `</pattern>` +
    `<linearGradient id="ice" x2="0" y2="1">` +
      `<stop stop-color="${one}"/><stop offset=".14" stop-color="${three}"/><stop offset=".48" stop-color="${two}" stop-opacity=".46"/><stop offset="1" stop-color="${one}"/>` +
    `</linearGradient>` +
    `<radialGradient id="glow"><stop stop-color="${three}"/><stop offset="1" stop-color="${three}" stop-opacity="0"/></radialGradient>` +
    `</defs>${seats}` +
    `<path d="M151 0H169L183 68H137Z" fill="${one}"/><path d="M149 13H171M145 30H175M142 49H178" stroke="${three}" opacity=".48" stroke-width="4"/>` +
    `<rect y="28" width="480" height="52" fill="url(#glass)"/><rect y="28" width="480" height="52" fill="url(#panels)"/>` +
    `<path stroke="${three}" stroke-width="2" d="M0 28H480"/>` +
    `<path fill="${two}" d="M0 77H480V123H0Z"/><path fill="${three}" d="M0 82H480V116H0Z"/>` +
    `<path stroke="${one}" opacity=".32" stroke-width="2" d="M0 82V116M80 82V116M160 82V116M320 82V116M400 82V116M480 82V116"/>` +
    wordmark(one, 182, 90, .9) +
    `<rect y="123" width="480" height="57" fill="url(#ice)"/><ellipse cx="240" cy="151" rx="237" ry="32" fill="url(#glow)" opacity=".86"/>` +
    // Each blue line straddles a tile boundary. The near edge widens in perspective.
    `<path fill="#1263c5" opacity=".86" d="M0 123H5L12 180H0ZM480 123H475L468 180H480Z"/>` +
    `<path fill="#d82640" opacity=".84" d="M235 123H245L252 180H228Z"/>` +
    `<path fill="${three}" opacity=".42" d="M74 123H86L49 180H17ZM396 123H406L462 180H435ZM155 123H165L141 180H125Z"/>` +
    `<path stroke="${three}" stroke-width="1.5" fill="none" opacity=".71" d="M0 149C120 152 360 146 480 149M76 180Q87 152 405 138M9 159Q244 135 449 178M281 180Q317 145 460 140M157 148 36 171M79 179Q144 159 222 158"/>`, 480];
}

function goalieMask({ one, two, three }) {
  const brows = [
    "M46 61Q71 47 96 70L87 87Q50 95 46 61Z",
    "M47 65Q65 52 96 68L92 83Q53 95 47 65Z",
    "M48 60Q64 60 95 73L84 89Q51 87 48 60Z",
  ];
  const vents = [
    "M58 100h0M74 103h0M68 117h0M86 120h0M80 134h0M96 139h0",
    "M59 102l8 6M66 117l10 7M78 132l10 6M92 147h3",
    "M57 98h0M70 108h0M83 117h0M80 131h0M94 141h0",
  ];
  const paint = [
    "M41 48 77 54 52 29ZM39 81 51 94 48 116ZM96 11H105V56Z",
    "M47 47 86 58 55 37ZM58 31 90 51 71 20ZM89 13H97L101 48Z",
    "M41 54 73 17 86 14 67 41ZM43 90 53 113 74 139 55 123Z",
    "M44 51 83 27 61 27ZM70 19 96 13 95 49ZM39 78 55 104 51 119Z",
  ];
  const masks = Array.from({ length: 8 }, (_, i) => {
    const half = `<path fill="${one}" d="${brows[i % 3]}"/>` +
      `<path fill="${three}" d="${paint[i % 4]}"/>` +
      `<path stroke="${one}" stroke-linecap="round" stroke-width="9" d="${vents[(i * 2) % 3]}"/>` +
      `<path stroke="${one}" stroke-linecap="round" stroke-width="6" d="${i % 2 ? "M76 42h0M87 50h0" : "M80 33h0M86 45h0M94 54h0"}"/>`;
    const cheek = [34, 30, 39, 33][i % 4];
    const jaw = [78, 80, 72, 76][i % 4];
    return `<g transform="translate(${i * 210} 0)">` +
      `<path fill="${two}" stroke="${one}" stroke-width="9" d="M105 6Q179 5 ${210 - cheek} 79Q173 122 ${210 - jaw} 158Q105 183 ${jaw} 158Q37 122 ${cheek} 79Q31 5 105 6Z"/>` +
      half + `<g transform="translate(210 0) scale(-1 1)">${half}</g>` +
      `<path fill="${three}" d="M105 78 114 107 105 113 96 107Z"/>` +
      `<path stroke="${one}" stroke-width="6" stroke-linecap="round" d="M101 126h8M101 154h8"/></g>`;
  }).join("");
  return [one, `<path fill="${three}" d="M0 62H1680V118H0Z"/><path stroke="${two}" stroke-width="5" d="M0 51H1680M0 129H1680"/>` + masks, 1680];
}

function skateLaces({ one, two, three }) {
  // A strand emerges from a hole and disappears underneath the opposite facing.
  // Each following X changes which strand passes on top.
  const facing = `<rect width="240" height="55" fill="${three}"/>` +
    `<path stroke="${one}" stroke-width="3" stroke-dasharray="9 6" d="M-12 9H252"/>` +
    `<path stroke="#000" stroke-width="4" opacity=".27" d="M0 53H240"/>` +
    [30, 150].map(x =>
      `<circle cx="${x}" cy="33" r="17" fill="${one}" stroke="${two}" stroke-width="3"/>` +
      `<circle cx="${x}" cy="33" r="13" fill="#000" opacity=".52"/>`
    ).join("");
  const lace = `<g id="lace" clip-path="url(#tuck)" fill="none" stroke-linecap="round">` +
    `<path d="M0 34Q0 42 12 51L112 140" stroke="${one}" stroke-width="22"/>` +
    `<path d="M0 34Q0 42 12 51L112 140" stroke="${two}" stroke-width="16"/>` +
    `<path d="M0 34Q0 42 12 51L112 140" stroke="${one}" stroke-width="2" stroke-dasharray="3 6" opacity=".25"/></g>`;
  const crosses = [-90, 30, 150].map(x => {
    const down = `<use href="#lace" x="${x}"/>`;
    const up = `<use href="#lace" transform="translate(${x} 180) scale(1 -1)"/>`;
    return x === 30 ? up + down : down + up;
  }).join("");
  return [one, `<defs><clipPath id="tuck"><rect x="-16" width="150" height="125"/></clipPath>${lace}</defs>` +
    facing + `<g transform="translate(0 180) scale(1 -1)">${facing}</g>` + crosses, 240];
}

function powerPlay({ one, two, three }) {
  const x = `<path id="player" d="M-12-12 12 12M12-12-12 12" stroke="${two}" stroke-linecap="round" stroke-width="8"/>`;
  return [one,
    `<g opacity=".22" stroke="${two}" fill="none" stroke-width="4"><circle cx="84" cy="44" r="38"/><circle cx="84" cy="136" r="38"/><path d="M18 0V180M345 0V180M18 73H29Q45 90 29 107H18"/></g>` +
    `<g stroke="${three}" stroke-width="5" fill="none" stroke-linecap="round"><path stroke-dasharray="12 10" d="M294 145Q250 34 137 34M148 128 316 39"/>` +
    `<path d="M153 20 131 34 151 50M291 36 318 38 306 60M115 50Q116 86 45 90L64 74M45 90 66 103"/></g>` +
    `<defs>${x}</defs>` + [[116,31],[73,137],[131,139],[304,158],[333,27]].map(([x,y]) =>
      `<use href="#player" x="${x}" y="${y}"/>`).join("") +
    `<g fill="none" stroke="${three}" stroke-width="6"><circle cx="167" cy="94" r="12"/><circle cx="254" cy="47" r="12"/></g>`, 375];
}

function iceResurfacer({ one, two, three }) {
  const wheel = x => `<g transform="translate(${x} 136)"><circle r="34" fill="${one}" stroke="${three}" stroke-width="4"/>` +
    `<circle r="18" fill="${three}"/><circle r="8" fill="${two}"/></g>`;
  return [one,
    `<path stroke="${three}" d="M0 166H386" stroke-width="5"/><path fill="${three}" opacity=".4" d="M0 153H80V164H0ZM332 164L386 153V164Z"/>` +
    `<path stroke="${three}" stroke-width="10" fill="none" d="M25 151 93 112H304M92 95V44H137V94"/>` +
    `<path fill="${two}" d="M8 142H69L78 160H8ZM69 85H170V128H69ZM103 25V58H133V73H90V25Z"/>` +
    `<path fill="${three}" d="M150 20H312L344 78V129H150Z"/>` +
    `<path fill="${two}" d="M150 20H312L320 35H150ZM150 84H344V113H150Z"/>` +
    wordmark(one, 171, 47, 1.08) +
    `<path stroke="${one}" stroke-width="4" d="M203 92H250M203 102H250"/>` +
    `<rect x="331" y="80" width="16" height="20" rx="4" fill="${three}"/>` +
    wheel(125) + wheel(292), 386];
}

function skateMarks({ one, two }) {
  return [one, `<g fill="none" stroke-linecap="round" stroke="${two}">` +
    `<path stroke-width="9" d="M0 114C134 40 200 228 280 110S442 1 480 24M0 24C38 47 191 116 191 185M294-5C348 113 413 151 480 114"/>` +
    `<path stroke-width="3" d="M0 127C128 53 211 239 291 118S442 15 480 38M0 38C38 61 178 120 178 185M278-5C330 127 416 164 480 127"/>` +
    `<path opacity=".53" stroke-width="4" d="M72-4Q380 1 393 183M31 185Q38 76 316-5M102 187Q124 77 473-6M14 72Q102 95 139 184"/>` +
    `<path stroke-width="2" stroke-dasharray="2 9" d="M21 145Q280 222 453 144M21 10Q102 11 222 180M382-6Q221 98 274 194"/></g>`, 480];
}

function pondHockey({ one, two, three }) {
  // Extend the shore on both sides of one clearing, moon and reflected light.
  const forest = Array.from({ length: 48 }, (_, i) => {
    const height = 36 + ((i * 37 + i * i * 13) % 58);
    const h = Math.min(height, 31 + Math.abs(i - 37) * 12);
    return `<path d="M${i * 20 - 15} 98l16 -${h} 16 ${h}Z"/>`;
  }).join("");
  const net = `<path d="M0 32V0H42L52 32H0M42 0V32" fill="none" stroke="${one}" stroke-linejoin="round" stroke-width="5"/>` +
    `<path d="M4 5 38 28M4 28 38 5" stroke="${one}" stroke-width="2"/>`;
  const shore = `<path fill="${one}" opacity=".5" d="M0 78 120 35 164 56 205 50 248 78 339 42 406 63 480 78V98H0Z"/>`;
  return [one,
    `<defs><linearGradient id="dusk" x2="0" y2="1"><stop stop-color="${one}"/><stop offset=".38" stop-color="${two}"/><stop offset=".56" stop-color="${three}"/><stop offset="1" stop-color="${two}"/></linearGradient>` +
    `<pattern id="pines" width="960" height="180" patternUnits="userSpaceOnUse">${shore}<g transform="translate(480 0)">${shore}</g>` +
      `<g fill="${one}">${forest}<path d="M945 98l16 -36 16 36Z"/></g></pattern>` +
    `<radialGradient id="moon"><stop stop-color="${three}"/><stop offset="1" stop-color="${three}" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="7200" height="180" fill="url(#dusk)"/>` +
    `<circle cx="3619" cy="36" r="73" fill="url(#moon)" opacity=".34"/><circle cx="3619" cy="36" r="26" fill="${three}"/>` +
    `<rect width="7200" height="180" fill="url(#pines)"/><path fill="${one}" d="M0 85H7200V99H0Z"/>` +
    `<g transform="translate(3360 0)">` +
      `<path fill="${three}" opacity=".56" d="M248 101H277L322 180H190Z"/>` +
      `<path d="M-240 129Q125 152 720 129M91 176Q119 151 391 138M43 114H207M202 159H386" fill="none" stroke="${three}" stroke-width="3"/>` +
      `<g transform="translate(64 111)">${net}</g><g transform="translate(416 111) scale(-1 1)">${net}</g>` +
      `<ellipse cx="240" cy="141" rx="11" ry="5" fill="${one}"/></g>`, 7200];
}

export const hockeyPatterns = {
  "hockey-sticks": hockeySticks,
  "rinkside": rinkside,
  "goalie-mask": goalieMask,
  "skate-laces": skateLaces,
  "power-play": powerPlay,
  "ice-resurfacer": iceResurfacer,
  "skate-marks": skateMarks,
  "pond-hockey": pondHockey,
};
