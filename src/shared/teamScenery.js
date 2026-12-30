// Keep the original 360 × 180 composition in the centre of a 40:1 canvas.
// The viewport crops both wings equally as a team bar gets narrower.
const wingWidth = 3420;

function panorama(background, art) {
  return [background, `<g transform="translate(${wingWidth})">${art}</g>`, 2 * wingWidth + 360];
}

function band(colour, top) {
  return shape(colour, `M-3420 ${top}H3780V180H-3420Z`);
}

// Each layer has its own span so that foreground and background drift past
// each other. A short horizontal overlap closes the joins at fractional sizes.
function wings(id, art, span = 1140) {
  let uses = "";
  for (let x = 0; x < wingWidth; x += span) {
    if (x === span) {
      uses += `<use href="#${id}" transform="translate(${360 + x + span}) scale(-1 1)"/>`;
    } else {
      uses += `<use href="#${id}" x="${360 + x}"/>`;
    }
    uses += x === span * 2
      ? `<use href="#${id}" transform="translate(${-x}) scale(-1 1)"/>`
      : `<use href="#${id}" x="${-x - span}"/>`;
  }
  return `<defs><g id="${id}">${art}</g></defs>${uses}`;
}

function ridge(id, fill, centre, edges, opacity = 1, span = 1140) {
  return `<g fill="${fill}" opacity="${opacity}"><path d="${centre}"/>${wings(id, `<path d="${edges}"/>`, span)}</g>`;
}

function shape(fill, d, opacity = 1) {
  return `<path fill="${fill}" opacity="${opacity}" d="${d}"/>`;
}

function line(stroke, width, d, opacity = 1) {
  return `<path fill="none" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}" d="${d}"/>`;
}

function disk(fill, x, y, r, opacity = 1) {
  return `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r}" opacity="${opacity}"/>`;
}

function fade(id, ...colours) {
  const stops = colours.map((colour, i) =>
    `<stop offset="${i / (colours.length - 1)}" stop-color="${colour}"/>`
  );
  return `<linearGradient id="${id}" x2="0" y2="1">${stops.join("")}</linearGradient>`;
}

function sky(...colours) {
  return fade("sky", ...colours) + band("url(#sky)", 0);
}

function glow(colour, x, y, r) {
  return `<radialGradient id="glow"><stop stop-color="${colour}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>` +
    disk("url(#glow)", x, y, r);
}

function repeat(id, motif, positions) {
  return `<defs><g id="${id}">${motif}</g></defs>` + scatter(id, positions);
}

function scatter(id, positions) {
  return positions.map(([x, y, scale = 1]) =>
    `<use href="#${id}" transform="translate(${x} ${y}) scale(${scale})"/>`
  ).join("");
}

function starField(colour) {
  return shape(colour, "M24 49h3v3h-3zM67 12h4v4h-4zM145 83h3v3h-3zM220 30h4v4h-4zM257 65h3v3h-3zM347 54h3v3h-3zM419 83h4v4h-4zM487 41h3v3h-3zM536 16h4v4h-4zM587 75h4v4h-4zM690 50h3v3h-3zM732 14h4v4h-4zM814 73h3v3h-3z") +
    shape(colour, "M103 35l2 8 7 2-7 2-2 8-2-8-7-2 7-2zM316 10l2 9 7 2-7 2-2 8-2-8-7-2 7-2zM613 20l3 12 9 2-9 2-3 10-3-10-9-2 9-2zM786 38l1 6 5 1-5 1-1 6-1-6-5-1 5-1z");
}

function stars(colour) {
  return wings("stars", starField(colour), 855) +
    shape(colour, "M35 24h3v3h-3zM95 49h2v2h-2zM247 22h3v3h-3zM319 68h2v2h-2zM126 15h2v2h-2zM343 13h2v2h-2zM14 83h3v3h-3zM275 57h2v2h-2z") +
    shape(colour, "M62 45l2 7 6 2-6 1-2 8-2-8-6-1 6-2zM296 20l2 9 8 2-8 2-2 9-2-9-8-2 8-2z");
}

function pacificSunset({ one, two, three }) {
  return panorama(one,
    sky(one, two, three) + glow(three, 180, 85, 111) +
    disk(three, 180, 84, 53) +
    shape(two, "M127 77h106v3H127zM127 88h106v5H127zM129 100h102v7H129z") +
    shape(three, "M14 68l79-5 35 5zM227 55l43-6 60 6zM247 64h68l-24-3z", .72) +
    fade("sea", two, one) +
    band("url(#sea)", 110) +
    wings("surf",
      shape(three, "M67 46l57-8 86 8zM322 65l99-10 72 10zM514 32l47-5 56 5zM670 63l61-8 91 8z", .55) +
      line(two, 3, "M62 123h62m66 7h90m43-9h143m46 11h70m68-8h126M89 150h94m72-6h64m93 8h140m113 6h70M171 170h85m172 1h57", .7) +
      line(one, 3, "M236 33q13-1 16 8 5-9 16-11M205 53q9-1 12 5 6-9 13-8M659 48q7-2 11 4 5-7 13-7"), 855) +
    shape(three, "M113 110h132l-55 5 37 3-76 4 55 3-42 3 48 2-75 3 38-6-41-2 30-5-36-3 43-3zM147 141l64-4-20 5zM161 147h32l-20 3zM147 158l33-4 24 2z") +
    line(two, 2, "M96 146h38m76 0h53M41 156h85m97 0h75M89 166h72m31 0h40") +
    ridge("coast", one, "M0 78H22L55 94 75 95 112 113H0ZM360 78H344L305 91 292 102 252 115H360ZM0 144H32L76 159 102 163 144 180H0ZM360 144H328L301 154 280 154 233 180H360Z",
      "M-4 78H26L93 106 154 115H-4ZM201 111L278 88 308 92 367 62 392 67 423 92 539 113ZM646 113L728 90 779 99 805 108 929 88 981 91 1076 64 1113 78H1144V113ZM-4 144H58L107 160 191 177 262 180H-4ZM374 180L426 165 457 167 534 141 583 147 647 172 729 180ZM960 180L1015 163 1060 156 1107 144H1144V180Z") +
    line(one, 3, "M60 44q12-2 18 6 4-10 14-12M99 28q7-2 11 4 3-7 10-8")
  );
}

function moonlitPines({ one, two, three }) {
  const pine = shape(one, "M0-112L-14-70-8-73-22-44-13-48-30-16-5-22-5 0H5V-22L30-16 13-48 22-44 8-73 14-70Z");
  return panorama(one,
    sky(one, two, three) + stars(three) + glow(three, 179, 68, 91) + disk(three, 179, 68, 43) +
    ridge("peaks", two, "M0 99H38L108 64 164 113 226 78 260 92 279 84 335 99H360V180H0Z",
      "M-4 99H26L87 65 145 30 213 69 283 106 339 65 386 85 481 48 523 85 574 58 619 25 689 66 748 101 779 84 812 92 891 62 933 62 980 39 1030 66 1111 99H1144V180H-4Z") +
    shape(three, "M80 78L108 64 143 95 110 76 114 88 97 75Z", .58) +
    ridge("spur", one, "M0 114H46L110 131 146 125 180 136 222 125 274 106 325 114H360V180H0Z",
      "M-4 114H43L88 99 187 125 247 110 310 122 403 87 481 127 522 118 577 125 653 96 738 129 801 114H859V180H-4Z", .52, 855) +
    wings("snow", shape(three, "M87 65l58-35 68 39-68-23 9 14-31-10zM574 58l45-33 70 41-65-23 6 14-20-13zM933 62l47-23 50 27-50-14-20 10 4-9z", .58)) +
    repeat("pine", pine, [[37, 160, 1.2], [74, 170, .73], [106, 173, .88], [133, 184, .61], [171, 193, .48], [210, 181, .72], [245, 172, .9], [281, 171, 1.31], [322, 167, .85]]) +
    wings("groves", scatter("pine", [[35, 153, .9], [67, 151, 1.25], [97, 152, .75], [168, 166, .63], [221, 169, .81], [250, 163, 1.16], [276, 169, .82], [314, 161, .69], [343, 146, .88], [387, 157, 1.14], [421, 173, .75], [479, 183, .45], [511, 176, .65], [540, 164, .71], [601, 162, 1.19], [637, 147, 1.26], [678, 149, .8], [727, 160, .76], [770, 146, 1.09], [803, 155, .72]]), 855) +
    ridge("valley", one, "M0 125C83 125 113 164 179 158S290 125 360 125V180H0Z",
      "M-4 125C106 125 133 163 220 151S322 116 387 127 462 163 525 153 608 114 651 128 774 125 859 125V180H-4Z", 1, 855)
  );
}

function canyonRiver({ one, two, three }) {
  return panorama(one,
    sky(two, three, two) + disk(three, 177, 52, 30) +
    band(two, 112) +
    wings("mesas",
      shape(one, "M12 132L76 85 142 84 160 38H192L216 86 285 98 371 63 394 42H443L466 99 548 104 622 80 650 30H690L711 83 772 66 820 92 871 65H952L991 113V150H12Z", .5) +
      shape(two, "M0 0H80L92 37 111 51 123 99 190 114H290L318 78H332L345 13H387L392 74 414 92 503 87 525 104 604 111H764L792 70H825L857 26H906L922 83 943 107 1013 97 1030 34 1056 22 1061 0H1140V155H0Z") +
      shape(one, "M-3 0H54L75 58 91 64 104 97 153 113 171 143H285L322 123 348 90 365 79 378 117 442 129 516 134 604 156 742 118 815 109 848 88 877 41 890 91 933 132 994 117 1044 91 1060 52 1081 0H1143V180H-3Z") +
      shape(two, "M-3 28H47L6 34H-3ZM-3 66H74L6 75H-3ZM-3 98H89L5 106H-3ZM1143 28H1091L1136 34H1143ZM1143 66H1075L1136 75H1143ZM1143 98H1060L1136 106H1143ZM154 144H395L302 164ZM479 140L605 152 757 127 651 170ZM817 128L890 110 920 132 857 128Z")) +
    shape(one, "M45 110L104 74 114 40H138L144 72 164 96H210L227 65H253L277 113Z", .48) +
    shape(two, "M0 0H79V22L89 55 94 59 99 86 142 104H219L249 83 258 44H277L288 6V0H360V180H0Z") +
    shape(one, "M-3 0H51L58 35 64 36 68 61 83 77 90 98 151 110 120 125 69 126 -3 151ZM363 0H316L298 57 290 60 285 75 271 87 264 104 214 111 254 121 318 130 363 151Z") +
    shape(two, "M-4 28H49L-4 34ZM-4 66H66L-4 75ZM-4 98H74L-4 106ZM364 28H314L364 34ZM364 66H295L364 75ZM364 98H285L364 106Z") +
    shape(three, "M179 101C123 116 271 106 253 124S109 126 154 151Q195 167 273 180H109C-10 124 211 138 227 123S125 116 179 101Z") +
    shape(one, "M0 136H33L79 153 101 180H0ZM360 136H343L247 151 299 180H360Z")
  );
}

function stormFront({ one, two, three }) {
  return panorama(one,
    sky(one, two, one) + glow(three, 181, 83, 106) +
    wings("rain", line(three, 2, "M44 89l-29 51M57 59l-29 53M102 92l-18 32M133 61l-33 59M164 93l-22 42M193 85l-27 55M247 60l-37 66M293 99l-13 28M335 65l-30 55M407 49l-42 80M433 79l-31 60M459 78l-18 35M498 73l-29 46M546 50l-45 84M578 62l-25 47M604 88l-26 55M649 106l-26 48M691 94l-25 48M744 73l-39 67M752 93l-25 45M806 47l-44 77M834 72l-30 57", .48), 855) +
    line(three, 2, "M36 79L5 140M59 93l-28 59M73 71l-35 71M101 107l-20 40M134 88l-14 26M145 104l-26 52M263 82l-33 65M286 100l-13 28M306 62l-38 72M327 90l-30 60M348 100l-18 35", .48) +
    ridge("clouds", two, "M0 90Q40 90 44 62Q91 83 113 48Q176 70 201 39Q224 80 269 60Q296 96 331 79Q338 90 360 90V0H0Z",
      "M-4 90Q41 90 64 61Q119 99 159 45Q238 103 292 62Q338 98 361 77Q398 84 429 44Q471 88 543 39Q573 92 623 80Q691 104 716 63Q778 93 848 44Q904 83 971 67Q989 90 1052 63Q1085 90 1144 90V0H-4Z") +
    ridge("thunder", one, "M0 75Q32 75 39 43Q85 65 105 28Q140 54 163 30Q207 71 243 32Q257 53 276 42Q295 81 329 60Q338 75 360 75V0H0Z",
      "M-4 75Q30 75 58 39Q120 79 147 23Q191 67 269 43Q305 81 368 39Q420 54 437 18Q479 72 526 36Q560 69 601 46Q687 97 731 39Q781 75 859 75V0H-4Z", 1, 855) +
    line(three, 3, "M189 60L235 95 232 110 259 134M170 81L122 98 107 116 72 121M149 91l-11-19-21-4") +
    shape(three, "M187 26H232L184 77H217L133 168 162 104H132Z") +
    ridge("horizon", one, "M0 146C44 146 68 172 131 175S280 146 360 146V180H0Z",
      "M-4 146C79 146 88 126 190 143S305 168 416 138 552 163 685 155 762 124 820 131 984 146 1144 146V180H-4Z")
  );
}

function desertNight({ one, two, three }) {
  const cactus = line(one, 11, "M0 0V-80M0-29Q-22-29-22-44V-55M0-44Q19-44 19-58V-67");
  return panorama(one,
    sky(one, two, three) + stars(three) +
    wings("buttes", shape(one, "M70 125L130 95 153 57H188L205 96 312 129ZM432 130L503 96 526 79H618L696 126ZM744 122L795 103 833 56H845L854 71H888L912 101 1018 130Z", .35)) +
    shape(three, "M193 14A37 37 0 1 0 218 69A32 32 0 0 1 193 14Z") +
    ridge("dunes", three, "M0 114C79 114 82 89 142 102S268 114 360 114V180H0Z",
      "M-4 114C145 114 168 78 229 84S312 130 470 103 669 87 714 94 842 119 912 102 1040 114 1144 114V180H-4Z") +
    shape(one, "M12 114C63 114 82 97 121 100Q85 103 92 119Q47 121 12 114Z", .34) +
    ridge("dunesMid", two, "M0 130C134 130 179 96 229 94S314 130 360 130V180H0Z",
      "M-4 130C109 130 114 109 247 118S363 80 469 99 508 130 647 110 750 130 859 130V180H-4Z", 1, 855) +
    shape(one, "M185 143Q197 102 229 94C275 91 299 120 339 128Q284 121 245 145L211 164Z", .39) +
    `<g stroke-linecap="round">${repeat("cactus", cactus, [[90, 157, 1.18], [280, 152, .83], [312, 147, .45]])}${wings("scrub", scatter("cactus", [[84, 153, .87], [119, 153, .47], [396, 146, 1.21], [523, 156, .65], [559, 155, .97], [760, 165, .57]]), 855)}</g>` +
    ridge("sand", one, "M0 136C95 136 146 174 213 153S326 136 360 136V180H0Z",
      "M-4 136C127 136 115 166 245 147S359 115 401 123 517 156 586 142 714 136 859 136V180H-4Z", 1, 855)
  );
}

function cityLights({ one, two, three }) {
  const tower = shape(one, "M0 0H36V120H0Z") + line(three, 4, "M6 9H30M6 20H20M6 41H30M6 52H16M6 63H25") +
    line(two, 4, "M6 30H30M24 52H30M6 74H30");
  return panorama(one,
    sky(one, two, three) + glow(three, 173, 94, 86) + disk(three, 173, 94, 48) +
    ridge("skyline", two, "M0 65H32V78H91V100H117V69H127V59H144V78H159V112H187V92H219V63H271V48H318V65H360V180H0Z",
      "M-4 65H63V38H98V79H134V47H151V31H177V62H219V46H272V77H322V53H390V68H446V34H485V48H511V22H549V42H606V74H634V59H705V37H744V62H783V86H830V45H908V56H964V93H1004V70H1036V32H1088V65H1144V180H-4Z") +
    wings("antennae", line(three, 2, "M112 40V10M284 56V26M455 49V14M740 54V27") +
      line(two, 3, "M94 22H130M268 39H302M436 29H472M722 35H758"), 855) +
    line(three, 2, "M61 82V7M226 64V26M308 83V13") +
    repeat("tower", tower, [[13, 76], [43, 28], [81, 86], [119, 94, .83], [152, 117], [189, 102, .55], [208, 49], [247, 82], [290, 33], [328, 91, .72]]) +
    wings("blocks",
      scatter("tower", [[18, 66], [55, 88, .83], [94, 28], [132, 58], [168, 95, .79], [199, 80], [244, 93, .7], [268, 45], [303, 81], [339, 103, .84], [373, 76], [412, 99, .7], [436, 36], [474, 74], [509, 54], [560, 89], [598, 71], [638, 83, .88], [669, 66], [702, 92, .62], [722, 41], [758, 76], [801, 91]]) +
      shape(one, "M-4 85H24V135H-4ZM858 85H836V135H858Z"), 855) +
    shape(one, "M0 85H21V139H0ZM360 85H349V139H360Z") +
    line(two, 3, "M11 85H32M43 22H79M208 44H244M290 26H326") +
    band(one, 133) +
    wings("windows",
      line(two, 4, "M22 139H152M178 139H275M295 139H447M507 139H655M700 139H828M90 156H123M190 159H234M310 154H424M435 168H498M565 150H642M676 158H759") +
      line(three, 3, "M26 149h27m49-4h38m-48 20h29m25-14h42m55-4h58m-33 16h30m126-17h58m-34 10h26m56-8h47m43 9h56m97-11h39m-44 19h28m66-19h33"), 855) +
    line(two, 4, "M28 139H86M101 139H212M222 139H335M43 151H66M124 151H198M217 151H273M291 151H318M134 161H189M151 172H172") +
    line(three, 3, "M44 144H73M50 157H65M53 166H61M133 144H193M156 155H178M212 144H243M221 159H231M293 144H320M299 161H311M295 169H316")
  );
}

function lighthouse({ one, two, three }) {
  return panorama(one,
    sky(one, two, two) + glow(three, 186, 52, 54) +
    shape("url(#glow)", "M184 49L0 1V98L184 55ZM192 49L360 1V98L192 55Z", .95) +
    wings("headlands",
      shape(one, "M19 135L101 107 181 111 223 88 292 111 382 135ZM545 135L619 99 695 90 750 67 798 84 889 102 927 122 1106 135Z", .55) +
      line(one, 3, "M92 53q14 0 21 9 7-12 22-13M127 31q9 0 14 7 7-8 12-6M423 86q13-3 18 6 6-8 14-8M721 40q13-1 17 7 8-9 18-9M969 71q17 1 19 7 8-9 18-8") +
      line(three, 3, "M68 148h90m47-5h85m99 11h107m65-12h90m136 7h90m85-6h113")) +
    ridge("swells", one, "M0 134Q46 134 105 126T218 128T316 135Q330 134 360 134V180H0Z",
      "M-4 134C59 134 97 123 178 133S396 125 487 136 603 127 685 135 767 134 859 134V180H-4Z", .65, 855) +
    shape(one, "M158 137L173 65H165V59H172V43H165L185 27 205 43H198V59H205V65H197L212 137Z") +
    shape(three, "M177 46H193V59H177ZM176 69H193L195 82 172 90ZM170 105L198 95 201 110 166 121Z") +
    line(one, 3, "M185 34V18M235 38q12-1 18 7 5-9 18-10M271 19q8 0 12 6 5-8 13-8M86 58q10-2 15 6 7-6 14-4") +
    ridge("rocks", one, "M0 160H26L57 166 111 148 124 131 140 134 163 120 180 129 218 116 248 125 268 148 303 164 343 160H360V180H0Z",
      "M-4 160H63L124 169 228 162 327 167 389 156 409 139 465 128 493 154 577 164 741 159 804 170 933 162 972 141 992 130 1020 150 1080 160H1144V180H-4Z") +
    line(three, 3, "M9 146H55M29 153H84M80 141H102M287 148H320M306 155H346M107 166H152M248 161H270")
  );
}

function volcanicIsland({ one, two, three }) {
  return panorama(one,
    sky(one, two, one) + glow(three, 182, 67, 96) +
    wings("islands",
      shape(one, "M-4 152L114 116 165 121 233 91 266 94 323 129 370 136 422 152ZM638 152L732 126 768 100 815 93 841 68 871 72 901 104 974 118 1056 152Z", .68) +
      shape(two, "M132 110l76-11 61 11zM532 65l63-8 71 8zM937 95l42-5 76 5z", .51)) +
    wings("ash",
      shape(one, "M52 0Q111 59 182 31 227 55 313 0ZM419 0Q480 26 545 20 630 75 733 0Z", .56), 855) +
    shape(one, "M177 65Q177 40 149 42Q119 46 108 24Q68 33 64 0H260Q260 18 222 20Q222 34 202 32Q180 37 188 65Z", .68) +
    line(three, 3, "M163 64Q122 14 76 65M190 64Q219 18 271 34M174 65Q167 20 126 15M187 59Q204 16 221 11") +
    shape(three, "M77 51l-7-5-2 8zM237 59l7-7 6 10zM146 29l-6-7-3 8zM217 43l7-5-1 7zM185 18l-6-6-3 10zM284 67l7-7-1 9zM98 85l4-9 7 8z") +
    ridge("lava", one, "M0 152H54L105 122 142 91 163 62H197L234 106 248 110 275 136 314 152H360V180H0Z",
      "M-4 152H67L108 141 168 151 259 138 336 152H512L547 146 596 152H832L906 140 952 152H1144V180H-4Z") +
    shape(two, "M154 74L163 62H197L234 106 208 95 243 127 192 89 187 107 201 115 187 137 209 151H160L174 135 181 116 168 110 177 84 121 128 148 89 135 96Z") +
    shape(three, "M146 87L163 61H198L222 93 190 72 179 103 191 115 178 136 193 150H174L181 146 169 137 184 117 171 105 176 73Z") +
    wings("ripples", line(two, 3, "M19 160h95m78 7h84m48-6h87m88 7h102m45-9h57m55 11h75", .52), 855) +
    line(two, 4, "M25 158H117M106 167H226M247 159H332M152 176H196") +
    line(three, 3, "M141 155H214M166 162H197M180 170H203")
  );
}

function deepSpace(three) {
  return stars(three) +
    wings("dust",
      shape(three, "M41 92h4v4h-4zM63 142h2v2h-2zM128 116h4v4h-4zM226 153h4v4h-4zM263 101h3v3h-3zM365 125h2v2h-2zM417 100h4v4h-4zM518 166h4v4h-4zM619 114h2v2h-2zM660 128h4v4h-4zM716 99h3v3h-3zM827 159h4v4h-4zM967 127h4v4h-4zM1045 149h3v3h-3zM1121 102h2v2h-2z") +
      shape(three, "M172 122l3 10 10 3-10 2-3 11-3-11-10-2 10-3zM746 138l2 7 7 2-7 2-2 9-2-9-7-2 7-2zM1030 67l3 10 9 3-9 2-3 11-3-11-9-2 9-3z"));
}

function solarEclipse({ one, two, three }) {
  const ray = shape(three, "M-2-54L0-87 2-54ZM10-54L13-69 14-54Z");
  const rays = Array.from({ length: 16 }, (_, i) =>
    `<use href="#ray" transform="rotate(${i * 22.5})"/>`
  ).join("");
  return panorama(one,
    deepSpace(three) +
    wings("meteors", shape(two, "M53 105l8 8 119-93ZM521 136l5 6 64-54ZM980 151l6 6 117-82ZM1434 106l6 5 74-63Z", .55) +
      line(three, 2, "M60 106l28-21M524 138l16-14M984 154l25-18M1439 108l10-9"), 1710) +
    glow(two, 180, 90, 164) +
    `<defs><g id="ray">${ray}</g></defs><g transform="translate(180 90)" opacity=".8">${rays}</g>` +
    disk(three, 180, 90, 69, .24) + disk(three, 180, 90, 62, .42) +
    disk(three, 180, 90, 55) + disk(one, 178, 88, 52) +
    shape(three, "M216 100Q215 128 179 133Q216 132 216 164Q216 132 254 133Q218 128 216 100Z") +
    shape(three, "M44 137l2 8 9 2-9 2-2 9-2-9-8-2 8-2zM291 120h3v3h-3zM95 115h2v2h-2zM327 163h4v4h-4z")
  );
}

function planetSystem(one, two, three) {
  // Centre-relative position, radius, axial tilt, atmosphere and surface.
  // Each world is drawn once, including on the widest team strips.
  const worlds = [
    [-3270, 80, 49, -15, 2, "rings"], [-2950, 109, 32, 39, 0, "spots"],
    [-2640, 76, 54, 18, 3, "bands"], [-2320, 104, 39, -42, 1, "rings"],
    [-2010, 60, 27, 60, 3, "spots"], [-1680, 106, 51, -15, 0, "bands"],
    [-1330, 80, 43, 26, 1, "bands"], [-980, 95, 37, 47, 3, "rings"],
    [-665, 112, 30, 10, 1, "spots"], [-334, 70, 56, -8, 2, "bands"],
    [302, 114, 43, 24, 2, "spots"], [620, 85, 52, 19, 0, "rings"],
    [963, 62, 35, -30, 2, "bands"], [1300, 109, 51, 15, 3, "spots"],
    [1670, 73, 39, -9, 3, "rings"], [1980, 98, 46, 39, 0, "bands"],
    [2300, 68, 31, -53, 1, "rings"], [2610, 104, 54, -40, 1, "spots"],
    [2940, 61, 32, -3, 3, "bands"], [3250, 96, 47, 38, 2, "rings"],
  ];
  const surface = [one, two, three, one].map((colour, index) =>
    `<circle id="world${index}" r="50" fill="url(#air${index})" stroke="${colour}"/>`
  ).join("");
  const backRings = line(three, 6, "M-88 0a88 17 0 0 1 176 0") + line(three, 2, "M-99 0a99 24 0 0 1 198 0");
  const rings = line(three, 6, "M-88 0a88 17 0 0 0 176 0") +
    line(three, 2, "M-99 0a99 24 0 0 0 198 0");
  const bands = shape(one, "M-46-19Q0-2 46-19L49-8Q0 11-49-8ZM-49 8Q0 31 49 8L46 17Q0 39-46 17Z", .44);
  const spots = disk(one, -20, -17, 17, .38) + disk(one, 16, 14, 12, .31) + disk(three, -14, 24, 7, .3);
  return fade("air0", two, three, one) + fade("air1", two, one) +
    fade("air2", three, two, two) + fade("air3", three, three, one) +
    `<defs>${surface}<g id="backRings">${backRings}</g><g id="rings">${rings}</g><g id="bands">${bands}</g><g id="spots">${spots}</g></defs>` +
    worlds.map(([x, y, radius, tilt, palette, texture]) => {
      const moon = texture === "rings" ? "" : disk(palette % 2 ? two : three, x + 267, 171 - y, 4 + radius % 9);
      return `<g transform="translate(${x + 180} ${y}) rotate(${tilt}) scale(${radius / 50})">` +
        (texture === "rings" ? '<use href="#backRings"/>' : "") +
        `<use href="#world${palette}"/><use href="#${texture}"/></g>${moon}`;
    }).join("");
}

function ringedPlanet({ one, two, three }) {
  return panorama(one,
    deepSpace(three) + planetSystem(one, two, three) + glow(two, 180, 90, 139) +
    disk(two, 36, 119, 16) + disk(three, 36, 119, 13, .37) + disk(three, 322, 100, 7) +
    fade("planet", three, two, one) +
    `<g transform="rotate(-20 180 90)"><ellipse cx="180" cy="90" rx="117" ry="24" fill="none" stroke="${three}" stroke-width="9"/>` +
    disk("url(#planet)", 180, 90, 65) +
    shape(one, "M118 71Q180 90 242 71L245 87Q180 106 115 87ZM127 53Q180 70 233 53L236 58Q180 75 124 58Z", .29) +
    shape(three, "M127 128Q180 146 233 128L227 135Q180 151 133 135Z", .57) +
    line(three, 9, "M63 90a117 24 0 0 0 234 0") +
    line(three, 2, "M47 90a133 33 0 0 0 266 0", .72) + "</g>" +
    shape(three, "M267 130l2 9 9 2-9 2-2 9-2-9-9-2 9-2zM112 161h3v3h-3zM23 103h3v3h-3z")
  );
}

function cherryBlossoms({ one, two, three }) {
  const blossom = shape(three, "M0-16C16-28 22-12 13-5C32-12 34 8 16 8C29 23 8 31 3 16C1 36-20 28-11 11C-31 20-35-5-15-3C-32-16-10-29 0-16Z") +
    disk(two, 0, 1, 8) + disk(one, 0, 1, 3);
  return panorama(one,
    sky(one, two, three) + glow(three, 211, 76, 88) +
    ridge("branches", one, "M0 21H33Q83 67 147 59L224 21 164 61Q195 70 246 55Q200 79 140 71Q107 76 81 67Q98 96 138 105L192 96 148 114 169 147Q130 107 106 114Q76 101 58 62L0 48ZM360 21H334Q308 51 261 63L299 58Q269 109 232 110Q302 111 328 51L360 48Z",
      "M-4 21H40Q75 73 134 72L252 6 242 39Q287 54 371 94L323 85 332 122 292 72 235 51 150 86 188 131 123 88 78 115 92 86 23 48H-4ZM384 113Q464 18 494 0H457L380 76 318 55 364 83ZM519 0Q555 40 514 97L475 58 521 129 569 83 554 83 600 58 643 0H604L566 61 538 0ZM658 0L695 68 733 94 755 143 806 130 778 116 850 38 911 36 958 91 992 112 980 92 1030 73 991 74 1104 48H1144V21H1086L973 68 930 0H895Q826 18 774 98L694 40 745 30 682 24 680 0Z") +
    repeat("bloom", blossom, [[30, 47, .68], [58, 65, .85], [96, 39, .52], [118, 70, 1.12], [170, 50, .71], [205, 34, .52], [97, 111, .69], [146, 122, .94], [283, 92, .82], [324, 51, 1.17], [290, 37, .57]]) +
    wings("flowers", scatter("bloom", [[29, 51, .88], [85, 96, .57], [127, 77, 1.1], [155, 110, .69], [184, 62, .7], [244, 38, 1.09], [289, 60, .84], [321, 104, .65], [364, 88, .85], [399, 62, .75], [451, 39, .9], [485, 78, .77], [522, 110, 1.11], [567, 84, .74], [601, 52, .95], [640, 21, .69], [698, 62, 1.01], [737, 94, .57], [775, 120, .97], [808, 63, .7], [846, 38, 1.1], [889, 26, .73], [938, 67, .83], [987, 103, .73], [1008, 68, .87], [1052, 32, .97], [1109, 52, .7]])) +
    wings("petals",
      shape(two, "M36 144q25-19 19-3t-19 3M173 116q22-17 19 0t-19 0M263 157q30-19 23-2t-23 2M417 137q5-25 15-13t-15 13M601 115q24-18 23 1t-23-1M750 156q30-16 20-2t-20 2") +
      shape(three, "M110 156q20-3 9 9t-9-9M328 129q25-8 15 4t-15-4M393 73q25 3 12 11t-12-11M665 115q25-23 19-4t-19 4M798 99q25 3 12 11t-12-11"), 855) +
    shape(two, "M29 128q21-15 20-1t-20 1M199 80q26-17 21 0t-21 0M220 138q30-18 20 1t-20-1M301 153q30-19 23-2t-23 2M53 166q5-25 15-13t-15 13") +
    shape(three, "M17 89q20-3 9 9t-9-9M162 17q25-8 15 4t-15-4M250 26q25 3 12 11t-12-11M225 119q25-23 19-4t-19 4")
  );
}

function rollingHills({ one, two, three }) {
  const tree = shape(one, "M-3 0V-17H3V0Z") + disk(one, 0, -23, 13);
  return panorama(one,
    sky(two, three, three) + disk(three, 188, 62, 39) +
    wings("cumulus", shape(three, "M73 48Q79 39 88 40Q99 15 131 37Q149 24 177 48ZM256 32Q276 13 289 26Q306 24 312 32ZM513 52Q537 34 557 41Q586 4 614 36Q639 37 657 52ZM765 47Q795 22 819 47Z"), 855) +
    shape(three, "M21 47Q26 39 42 39Q64 9 88 40Q105 37 112 47ZM247 61Q258 55 274 55Q286 32 309 54Q321 56 328 61Z") +
    ridge("ridges", two, "M0 80C95 80 97 117 206 87S298 80 360 80V180H0Z",
      "M-4 80C106 80 154 63 232 79S368 100 469 71 617 84 700 78 797 80 859 80V180H-4Z", .52, 855) +
    ridge("fields", two, "M0 112C53 112 148 63 216 98S309 112 360 112V180H0Z",
      "M-4 112C62 112 42 79 111 91S200 134 274 117 360 77 428 86 518 89 595 107 700 135 783 110 888 72 999 89 1077 112 1144 112V180H-4Z") +
    ridge("meadow", one, "M0 127C94 127 161 162 236 116S312 127 360 127V180H0Z",
      "M-4 127C97 127 101 89 208 108S363 139 482 119 553 103 629 115 765 127 859 127V180H-4Z", .49, 855) +
    repeat("tree", tree, [[70, 104], [98, 98, .73], [253, 110, .7], [277, 108, .98], [315, 116, .68]]) +
    wings("orchard", scatter("tree", [[46, 102, .8], [78, 91, 1.18], [111, 97, .81], [239, 127, .75], [291, 117, .78], [313, 110, 1.1], [410, 90, .95], [448, 92, .81], [595, 111, 1.13], [621, 118, .74], [763, 119, .83], [794, 113, 1.13], [829, 99, .74], [954, 97, 1.12], [999, 96, .91], [1025, 103, 1.15]])) +
    shape(one, "M133 92V74L150 59 170 75V92ZM152 61H184L202 76V95L170 92V74Z") +
    shape(three, "M136 91V75L150 64 166 76V91H156V81H146V91ZM176 79H184V86H176Z") +
    shape(three, "M156 94Q97 107 182 115T255 156H191Q227 137 160 127T156 94Z") +
    ridge("grass", one, "M0 139C118 139 141 171 226 146S313 139 360 139V180H0Z",
      "M-4 139C122 139 147 157 296 140S432 142 586 145 729 122 826 129 1068 139 1144 139V180H-4Z")
  );
}

function mistyLake({ one, two, three }) {
  return panorama(one,
    sky(one, three, two) + glow(three, 169, 66, 83) + disk(three, 169, 66, 32) +
    ridge("summits", one, "M0 45H28L52 62 90 31 146 81 178 90 239 50 263 66 303 38 332 45H360V100H0Z",
      "M-4 45H38L58 66 100 45 139 21 205 68 246 44 265 64 316 39 349 18 400 51 444 42 518 68 562 49 593 50 638 26 705 61 789 33 836 59 869 39 920 55 989 28 1036 56 1083 45H1144V100H-4Z", .51) +
    wings("caps", shape(three, "M100 45L139 21 205 68 147 34 141 48 130 35ZM316 39L349 18 400 51 362 34 353 44 340 29ZM593 50L638 26 705 61 631 42 624 54 615 46ZM920 55L989 28 1036 56 987 40 978 48 976 41Z", .7)) +
    shape(three, "M64 53L90 31 121 59 91 44 87 57 80 46ZM285 51L303 38 330 45 305 46 307 50 299 47Z", .71) +
    ridge("mountains", one, "M0 65H34L73 84 90 77 144 95H222L274 67 302 74 330 65H360V100H0Z",
      "M-4 65H22L105 81 140 70 210 94 267 82 288 86 379 61 435 77 464 67 518 95 629 78 662 81 705 64 790 89 822 65H859V100H-4Z", 1, 855) +
    ridge("reflection", one, "M0 135H34L73 116 90 123 144 105H222L274 133 302 126 330 135H360V100H0Z",
      "M-4 135H22L105 119 140 130 210 106 267 118 288 114 379 139 435 123 464 133 518 105 629 122 662 119 705 136 790 111 822 135H859V100H-4Z", .35, 855) +
    wings("fog", line(three, 2, "M41 91h85m42-16h105m83 6h94m73 13h75m86-13h74M68 116h56m76 6h96m35 21h89m53-27h76m94 34h80m15-40h91M43 166h96m118-10h70m123 14h90m142-7h95", .55), 855) +
    shape(three, "M97 100H252L146 104 203 110 154 117 191 124 146 137 170 120 126 115 177 109Z", .75) +
    line(three, 2, "M20 88H97M28 110H86M273 89H343M238 112H315M36 126H56M123 144H196M282 151H341M79 164H182", .67) +
    shape(one, "M188 127Q223 137 259 126Q250 144 223 142T188 127ZM217 133V106L238 133Z") +
    line(one, 2, "M207 147H244M218 154H232M199 56q7 0 10 5 4-7 11-7M220 36q10 0 14 7 4-6 13-6")
  );
}

function skylineBridge({ one, two, three }) {
  return panorama(one,
    sky(one, two, three) + disk(three, 180, 92, 44) +
    ridge("town", one, "M0 84H17V42H36V66H60V96H88V88H117V112H148V129H187V115H218V103H245V77H269V68H298V47H319V61H340V84H360V180H0Z",
      "M-4 84H26V43H77V70H122V53H141V29H175V56H210V37H252V58H319V85H376V35H426V67H461V38H515V53H576V26H599V55H633V75H655V43H709V17H740V61H798V84H859V180H-4Z", .52, 855) +
    wings("districts",
      shape(one, "M-4 104H42V61H84V92H126V80H172V102H241V56H278V86H310V35H346V78H405V103H448V83H479V53H514V97H551V89H601V107H660V76H703V91H753V60H775V16H815V92H856V78H892V48H930V104H985V61H1038V92H1094V104H1144V144H-4Z") +
      line(three, 3, "M52 72h24m-24 9h24m147 30h14m16-46h19m-19 12h19m55-33h14m-14 9h14m152 16h20m-20 10h20m155 10h29m78-59h29m-28 12h18m-18 11h29m88 19h23m72 3h22m-22 10h22", .74)) +
    line(one, 4, "M0 104C44 104 88 69 101 22C128 121 232 121 259 22C272 69 316 104 360 104") +
    line(one, 2, "M25 101V122M51 90V122M76 71V122M124 68V122M151 90V122M180 96V122M209 90V122M236 68V122M284 71V122M309 90V122M335 101V122") +
    shape(one, "M0 119H360V130H0ZM94 15H108V160H94ZM252 15H266V160H252Z") +
    line(three, 3, "M90 27H112M248 27H270M95 37H107M253 37H265M0 122H360") +
    ridge("waterfront", one, "M0 132H38L68 154H89V145H113V154H247V145H271V154H292L322 132H360V180H0Z",
      "M-4 132H1144V180H-4Z") +
    wings("quay", line(three, 3, "M-3 122H858M65 140H115M149 163H246M214 150H271M478 144H572M514 152H547M620 166H675M775 142H827", .75), 855) +
    line(three, 3, "M141 158H224M164 164H203M148 171H183M199 174H206M90 161H109M252 161H271")
  );
}

function tropicalShore({ one, two, three }) {
  const palm = shape(one, "M-30 121Q6 69 0 0Q21 55-13 121ZM0 0Q-44-25-63 17L-36 8-38 3-28 6ZM0 0Q-49-5-39 45L-21 26-25 22-17 22ZM0 0Q-12-37-51-31L-38-20-30-23-32-16ZM0 0Q14-44 55-26L35-20 37-26 28-17ZM0 0Q43-21 68 16L49 13 45 7 43 12ZM0 0Q42 1 36 44L21 29 24 22 15 24Z");
  return panorama(one,
    sky(two, three, three) + disk(three, 216, 66, 37) +
    band(two, 101) +
    wings("surf",
      line(three, 3, "M35 114h66m34-6h80m68 10h75m82-5h106m41-3h67m92 11h67M86 126h103m224 7h86m160-8h64") +
      shape(three, "M81 47Q103 28 122 39Q166 13 194 47ZM497 62Q517 38 550 53Q574 49 591 62Z"), 855) +
    ridge("islands", one, "M0 79H32L82 94 136 101H0ZM360 79H336L321 92 298 96 266 101H360Z",
      "M-4 79H55L91 101H-4ZM228 101L303 84 328 63 380 71 401 92 513 101ZM625 101L681 89 700 70 752 78 801 66 860 97 922 101ZM1021 101L1105 79H1144V101Z", .68) +
    line(three, 3, "M13 113H84M104 121H179M181 109H249M213 116H232M265 126H321M141 137H239M202 144H257") +
    ridge("beach", three, "M0 125C119 125 189 174 266 142S334 125 360 125V180H0Z",
      "M-4 125C137 125 128 157 220 141S302 109 439 128 506 149 663 137 883 110 951 120 1068 125 1144 125V180H-4Z") +
    repeat("palm", palm, [[106, 45], [54, 88, .68], [291, 93, .65]]) +
    wings("palms", scatter("palm", [[78, 88, .53], [136, 43, 1], [241, 94, .66], [442, 63, .88], [504, 95, .53], [654, 41, 1.12], [794, 89, .62], [974, 65, .83], [1037, 39, 1.05]])) +
    ridge("shore", one, "M0 137C146 137 182 180 252 155S331 137 360 137V180H0Z",
      "M-4 137C137 137 128 167 220 154S302 124 439 141 506 162 663 150 883 122 951 136 1068 137 1144 137V180H-4Z") +
    line(one, 3, "M233 32q9-2 14 5 2-8 12-9M254 49q9-1 12 5 3-7 11-8")
  );
}

export const sceneryPatterns = {
  "pacific-sunset": pacificSunset,
  "moonlit-pines": moonlitPines,
  "canyon-river": canyonRiver,
  "storm-front": stormFront,
  "desert-night": desertNight,
  "city-lights": cityLights,
  lighthouse,
  "volcanic-island": volcanicIsland,
  "solar-eclipse": solarEclipse,
  "ringed-planet": ringedPlanet,
  "cherry-blossoms": cherryBlossoms,
  "rolling-hills": rollingHills,
  "misty-lake": mistyLake,
  "skyline-bridge": skylineBridge,
  "tropical-shore": tropicalShore,
};
