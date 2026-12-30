import { hockeyPatterns } from "./teamHockey.js";
import { sceneryPatterns } from "./teamScenery.js";
import { graphicPatterns } from "./teamGraphics.js";

const GROUPS = Object.freeze({
  even: "Even splits",
  hockey: "Hockey stripes",
  rink: "At the rink",
  scenery: "Landscapes and skies",
  graphic: "Graphic patterns",
  pattern: "Patterns",
});

export const DEFAULT_TWO_TEAM_PATTERN = "even-two";
export const DEFAULT_THREE_TEAM_PATTERN = "even-three";

function bands(...entries) {
  return `linear-gradient(180deg, ${entries
    .map(([colour, start, end]) => `${colour} ${start}% ${end}%`)
    .join(", ")})`;
}

function svgUrl(content) {
  return `url("data:image/svg+xml,${encodeURIComponent(content)}")`;
}

function svgPattern(background, body, width = 480, height = 180) {
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      `<rect width="100%" height="100%" fill="${background}"/>${body}</svg>`
  );
}

// Continue organic shapes past either cut edge, including their original curves.
function wrapEdges(body, id = "motif") {
  return `<g id="${id}">${body}</g><use href="#${id}" x="-480"/><use href="#${id}" x="480"/>`;
}

function template(
  id,
  name,
  group,
  colourCount,
  paint,
  { size = "auto 100%", repeat = "repeat-x" } = {}
) {
  return Object.freeze({
    id,
    name,
    group,
    colourCount,
    paint,
    size,
    repeat,
  });
}

function artwork(id, name, group, colourCount, draw) {
  return template(id, name, group, colourCount, colours => svgPattern(...draw(colours)));
}

// Crop the sides of a continuous 40:1 scene, keeping the focal point centred.
function panorama(id, name, group, draw) {
  return template(id, name, group, 3, colours => {
    const [background, body, width] = draw(colours);
    return svgUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${width} 180" preserveAspectRatio="xMidYMid slice">` +
      `<rect width="${width}" height="180" fill="${background}"/>${body}</svg>`
    );
  }, { size: "100% 100%", repeat: "no-repeat" });
}

function racingStripes({ one, two, three }) {
  return svgPattern(one,
    `<path fill="${two}" d="M76 0h48v180H76zM136 0h48v180h-48z"/>` +
    `<path fill="${three}" d="M54 0h10v180H54zM196 0h10v180h-10z"/>`, 260);
}

function diagonalSash({ one, two }) {
  return svgPattern(one, `<path fill="${two}" d="M0 180 137 0h76L76 180z"/>`, 240);
}

function brokenCentre({ one, two, three }) {
  return svgPattern(one,
    `<path stroke="${two}" stroke-width="14" d="M0 44H116M0 136H116"/>` +
    `<path fill="${three}" d="M20 66h88l-16 48H4z"/>`, 116);
}

function pianoKeys({ one, two }) {
  return svgPattern(one,
    `<path stroke="${two}" stroke-width="4" d="M0 0v180M48 0v180M96 0v180M144 0v180M192 0v180M240 0v180M288 0v180M336 0v180"/>` +
    `<path fill="${two}" d="M32 0h28v110H32zM84 0h28v110H84zM176 0h28v110h-28zM226 0h28v110h-28zM276 0h28v110h-28z"/>`, 336);
}

function stairSteps({ one, two, three }) {
  return svgPattern(one,
    `<path fill="${two}" d="M0 92h40V68h40V44h40V20h40v24h40v24h40v24h40v36h-80v-24h-40V80h-40v24H80v24H0z"/>` +
    `<path fill="${three}" d="M0 140h92v-24h40V92h16v24h40v24h92v20H168v-24h-56v24H0z"/>`, 280);
}

function speedLines({ one, two }) {
  return svgPattern(one, wrapEdges(
    `<path fill="${two}" d="M4 42 386 16l-18 26zM126 84 506 54l-22 30zM-40 124 332 94l-22 30zM65 164 438 134l-22 30z"/>`
  ));
}

function zebra({ one, two }) {
  return svgPattern(one, wrapEdges(
    `<path fill="${two}" d="M-25 0H9C-4 58 79 87 31 180H-6C55 88-44 79-25 0Z
      M36 0H80C44 64 119 84 75 161C89 91 11 63 36 0Z
      M107 0H128C87 90 183 76 134 180H94C169 86 55 88 107 0Z
      M166 0H211C151 47 182 98 159 118C166 67 127 42 166 0Z
      M231 0H254C191 84 260 111 212 180H163C226 93 145 94 231 0Z
      M297 0H349C337 49 251 84 276 180H239C273 95 216 76 297 0Z
      M387 0H417C410 66 313 76 340 180H303C277 80 396 65 387 0Z
      M442 0H455C453 71 382 115 416 180H367C336 94 454 71 442 0Z
      M439 180C402 133 475 88 458 53C508 99 430 143 473 180Z"/>` +
    `<path fill="${two}" d="M131 117Q132 61 159 36Q142 61 150 126ZM204 127Q233 96 244 62Q243 109 196 149Z
      M313 138Q250 97 350 44Q280 103 322 118ZM386 123Q440 101 451 68Q443 111 383 146Z"/>`
  ));
}

function buffaloPlaid({ one, two, three }) {
  return svgPattern(one,
    `<defs><pattern id="plaid" width="90" height="90" patternUnits="userSpaceOnUse">` +
      `<path fill="${two}" d="M0 0h45v45H0zM45 45h45v45H45z"/>` +
      `<path fill="${three}" d="M45 0h45v45H45z"/>` +
      `<path stroke="${one}" stroke-width="4" d="M0 15 15 0M0 30 30 0M0 45 45 0M15 45 45 15M30 45 45 30` +
      `M45 60 60 45M45 75 75 45M45 90 90 45M60 90 90 60M75 90 90 75"/>` +
    `</pattern></defs><rect width="90" height="180" fill="url(#plaid)"/>`, 90);
}

function houndstooth({ one, two }) {
  return svgPattern(one,
    `<defs><pattern id="check" width="60" height="60" patternUnits="userSpaceOnUse">` +
    `<path fill="${two}" d="M0 0h30v30H0zM30 0h15L30 15zM30 30 60 0v15L45 30z` +
    `M0 30h15L0 45zM0 60l30-30v15L15 60z"/>` +
    `</pattern></defs><rect width="60" height="180" fill="url(#check)"/>`, 60);
}

function halftone({ one, two }) {
  const dots = [3, 6, 9, 12, 15, 18].map((radius, row) =>
    `<circle cx="${row % 2 ? 48 : 16}" cy="${15 + row * 30}" r="${radius}"/>`
  ).join("");
  return svgPattern(one, `<g fill="${two}">${dots}<circle cx="-16" cy="165" r="18"/></g>`, 64);
}

function lightning({ one, two }) {
  return svgPattern(one,
    `<path fill="${two}" d="M81 0h66L84 72l64-16L12 180l51-88-56 14z"/>`, 160);
}

function alpine({ one, two, three }) {
  return svgPattern(one,
    `<path fill="${two}" d="M0 134 82 44l48 51L214 8l112 118 65-66 89 74v46H0z"/>` +
    `<path fill="${three}" d="M39 91 82 44l46 49-33-16-13 16-18-19z` +
    `M146 78 214 8l70 74-44-19-21 23-24-30zM350 102l41-42 55 46-44-17-14 17-14-17z"/>`, 480);
}

function wingBars({ one, two, three }) {
  const wing = `<path fill="${two}" d="M4 22H105L155 72 138 89 86 49H30ZM48 64H82L132 100 117 115 77 93Z"/>` +
    `<path fill="${three}" d="M80 104 114 124 145 154 119 145Z"/>`;
  return svgPattern(one,
    wing + `<g transform="translate(320 0) scale(-1 1)">${wing}</g>` +
    `<path fill="${three}" d="M160 84 192 116 160 148 128 116Z"/>`, 320);
}

function rinkLines({ one, two, three }) {
  // Two neighbouring tiles share the goal line. Each draws half of its stroke.
  const end = `<path stroke="${two}" stroke-width="5" d="M0 0V180"/>` +
    `<path fill="${three}" fill-opacity=".65" stroke="${two}" stroke-width="3" d="M0 80H11Q22 90 11 100H0"/>` +
    `<g fill="none" stroke="${two}" stroke-width="3.5"><circle cx="45" cy="45" r="30"/><circle cx="45" cy="135" r="30"/></g>` +
    `<path stroke="${two}" stroke-width="10" stroke-linecap="round" d="M45 45h0M45 135h0M146 45h0M146 135h0"/>` +
    `<path stroke="${three}" stroke-width="8" d="M130 0V180"/>`;
  return svgPattern(one, end + `<g transform="translate(368 0) scale(-1 1)">${end}</g>` +
    `<path stroke="${two}" stroke-width="7" d="M184 0V180"/>` +
    `<circle cx="184" cy="90" r="31" fill="none" stroke="${three}" stroke-width="4"/>` +
    `<circle cx="184" cy="90" r="7" fill="${three}"/>`, 368);
}

function braidedStripe({ one, two, three }) {
  const strand = `M-60 142.5Q-33 142.5 0 90T60 37.5 120 90 180 142.5 240 90 300 37.5`;
  return svgPattern(one,
    `<path fill="none" stroke="${two}" stroke-width="30" d="${strand}"/>` +
    `<path fill="none" stroke="${three}" stroke-width="30" transform="translate(0 180) scale(1 -1)" d="${strand}"/>` +
    `<path fill="none" stroke="${two}" stroke-width="30" d="M60 37.5Q87 37.5 120 90T180 142.5"/>`, 240);
}

function clawMarks({ one, two }) {
  return svgPattern(one, `<path fill="${two}" d="M6 177Q31 123 76 81L67 85Q108 40 166 13L110 67 119 64 54 127 56 118Z
    M58 180L121 97 113 101Q163 43 231 3L178 65 190 59 139 109 142 99Z
    M137 166L183 101 175 105Q226 50 282 27L221 83 234 77Z"/>`, 292);
}

function foldedRibbon({ one, two, three }) {
  return svgPattern(one,
    `<path fill="${three}" d="M0 18H60L180 162H120Z"/>` +
    `<path fill="${two}" d="M0 18H60L-60 162H-120ZM240 18H300L180 162H120Z"/>`, 240);
}

function diamondBand({ one, two, three }) {
  return svgPattern(one,
    `<path stroke="${two}" stroke-width="11" d="M0 18H180M0 162H180"/>` +
    `<path fill="${two}" d="M0 62 28 90 0 118ZM180 62 152 90 180 118ZM90 35 145 90 90 145 35 90Z"/>` +
    `<path fill="${one}" d="M90 54 126 90 90 126 54 90Z"/>` +
    `<path fill="${three}" d="M90 68 112 90 90 112 68 90Z"/>`, 180);
}

function sunburst({ one, two }) {
  const rays = Array.from({ length: 12 }, (_, i) =>
    `<path transform="rotate(${i * 15 + 7.5})" d="M0 0-300-20V20Z"/>`
  ).join("");
  return svgPattern(one,
    `<g fill="${two}" transform="translate(180 180)">${rays}` +
      `<circle r="60" stroke="${one}" stroke-width="12"/></g>`, 360);
}

function topographic({ one, two }) {
  const contours = (x, y, angle) => [1, 0.76, 0.52, 0.28].map(scale =>
    `<path transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})" stroke-width="${5 / scale}" ` +
    `d="M-120 13C-132-45-37-33-12-73C22-117 124-75 122-17C121 18 59 25 39 60C13 106-110 74-120 13Z"/>`
  ).join("");
  return svgPattern(one, wrapEdges(
    `<g fill="none" stroke="${two}">${contours(50, 86, -22)}${contours(287, 30, 12)}${contours(295, 205, -8)}</g>`
  ));
}

function checkeredFlag({ one, two }) {
  const wave = [0, -23, -32, -23, 0, 23, 32, 23, 0, -23, -32];
  const squares = [];
  for (let row = -1; row <= 4; row += 1) {
    for (let col = row & 1; col < 10; col += 2) {
      const y = row * 45;
      const left = y + wave[col];
      const right = y + wave[col + 1];
      const mid = y + (wave[col] + wave[col + 1]) / 2 + (col % 8 < 4 ? -4 : 4);
      squares.push(`<path d="M0 ${left}Q30 ${mid} 60 ${right}v45Q30 ${mid + 45} 0 ${left + 45}Z" transform="translate(${60 * col} 0)"/>`);
    }
  }
  return svgPattern(one, `<g fill="${two}" transform="skewX(-13)">${squares.join("")}</g>`);
}

function iceShards({ one, two, three }) {
  return svgPattern(one, wrapEdges(
    `<path fill="${two}" d="M0 0 96 76 -23 115ZM56 180 96 76 208 180ZM144 0 208 180 288 54ZM362 0 288 54 397 103ZM397 103 457 115 366 180Z"/>` +
    `<path fill="${three}" d="M0 0H144L96 76ZM-23 115 56 180H0ZM96 76 144 0 208 180ZM208 180 397 103 366 180ZM288 54 362 0H248ZM397 103 480 0 457 115Z"/>`));
}

function northernLights({ one, two, three }) {
  const curtain = `M0 0H480V96C414 133 391 11 278 67C215 99 200 99 234 72C269 45 187 32 134 89C93 133 49 69 0 96Z`;
  return svgPattern(one,
    `<defs><linearGradient id="sky" x2="0" y2="1">` +
      `<stop stop-color="${three}" stop-opacity="0"/><stop offset=".4" stop-color="${three}"/>` +
      `<stop offset=".75" stop-color="${two}"/><stop offset="1" stop-color="${two}" stop-opacity=".35"/>` +
    `</linearGradient><linearGradient id="rays" x2="0" y2="1">` +
      `<stop stop-color="${two}" stop-opacity="0"/><stop offset="1" stop-color="${two}"/>` +
    `</linearGradient></defs>` +
    `<path fill="url(#sky)" opacity=".6" transform="translate(0 24)" d="${curtain}"/>` +
    `<path fill="url(#sky)" d="${curtain}"/>` +
    `<path fill="url(#rays)" opacity=".72" d="M66 88 82 11 79 91ZM98 102 119 44 110 101ZM130 93 153 8 143 80ZM153 72 169 17 164 65Z` +
    `M284 65 307 5 297 60ZM311 55 326 24 323 54ZM360 60 380 14 374 67ZM407 88 421 35 416 93Z"/>` +
    `<path fill="${one}" d="M0 140 46 115 108 146 180 104 208 123 247 91 321 139 370 101 428 154 480 140V180H0Z"/>` +
    `<path stroke="${two}" stroke-linecap="round" stroke-width="4" d="M38 32h0M91 47h0M186 18h0M262 58h0M340 22h0M413 44h0M458 17h0"/>`);
}

function flames({ one, two, three }) {
  // Wrap each layer separately so the hot core stays in front across the join.
  const outer = `<path fill="${two}" d="M-15 190C-63 134 35 91 7 28Q54 63 34 115C86 55 82 76 101 6C144 67 76 95 128 119Q121 77 191 50C160 75 160 129 191 138C222 123 184 64 267 19C236 60 313 69 260 120Q296 104 333 66C355 117 341 146 393 137C354 95 431 70 406 8C473 72 398 101 454 141Q496 140 510 190Z"/>`;
  const inner = `<path fill="${three}" d="M-6 190Q-3 145 16 115C13 147 42 149 43 166Q60 160 95 87C80 170 146 124 152 180Q172 158 166 129C220 174 238 136 241 88Q269 133 253 156L317 117Q301 155 332 174C353 144 398 173 409 93C433 176 460 131 504 190Z"/>`;
  return svgPattern(one, wrapEdges(outer, "outer") + wrapEdges(inner, "inner"));
}

function tiger({ one, two }) {
  // Offset the two edges and split a few markings into tapered forks.
  return svgPattern(one, wrapEdges(
    `<path fill="${two}" d="M-22-4H32C12 22 28 39 19 58Q17 40 4 33C9 65 50 83 38 128C29 80-13 85-22-4Z
      M51-4H77Q52 32 72 63Q37 38 51-4Z
      M112-4H178C133 19 149 67 87 105C104 83 108 66 110 46Q92 67 72 73C110 35 92 18 112-4Z
      M201-4H251C219 52 261 84 241 144C237 82 195 66 201-4Z
      M263-4H287C254 31 280 64 257 86Q255 64 246 49Z
      M339-4H396C378 15 366 39 364 64Q358 53 360 38C327 70 343 98 295 116C332 78 296 53 339-4Z
      M312-4Q283 43 294 78Q270 41 294-4Z
      M417-4H447C416 32 445 54 432 84C427 50 393 30 417-4Z
      M-24 184H13C-11 147 9 131-19 89Q-9 125-22 151Q-27 126-49 111Z
      M33 184Q57 145 48 113Q73 151 63 184Z
      M81 184C102 148 65 115 54 86C88 104 91 146 138 131Q108 157 126 184Z
      M147 184C184 129 122 104 187 39Q169 78 186 106Q188 89 199 80C185 118 224 146 196 184Z
      M215 185Q237 166 215 103Q251 171 238 185Z
      M250 184C285 144 248 136 296 93C270 139 315 152 306 184Z
      M338 184Q307 142 358 90Q337 137 366 155Q351 114 395 61C376 122 429 149 403 184Z"/>`
  ));
}

function sharkTeeth({ one, two, three }) {
  const tooth = `<path fill="${two}" d="M6 21Q46 8 90 21Q65 44 55 98Q28 43 6 21Z"/>` +
    `<path fill="${one}" opacity=".2" d="M81 26Q62 54 55 98L47 81Z"/>`;
  return svgPattern(one,
    `<path fill="${three}" d="M0 0H96V25Q48 15 0 25ZM0 155Q48 165 96 155V180H0Z"/>` +
    tooth + `<g transform="translate(48 180) scale(1 -1)">${tooth}</g>` +
    `<g transform="translate(-48 180) scale(1 -1)">${tooth}</g>`, 96);
}

function leopard({ one, two, three }) {
  const rosettes = [
    [42, 36, 18, 11, -8],
    [118, 28, 22, 13, 10],
    [205, 45, 19, 12, -14],
    [300, 30, 24, 14, 6],
    [408, 46, 20, 12, -10],
    [76, 112, 23, 14, 12],
    [174, 126, 18, 11, -6],
    [266, 104, 25, 14, 8],
    [368, 124, 21, 13, -12],
    [458, 106, 17, 10, 5],
  ]
    .map(
      ([cx, cy, rx, ry, rotate]) =>
        `<g transform="rotate(${rotate} ${cx} ${cy})">` +
        `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${two}" stroke-width="8" stroke-dasharray="30 8 18 10"/>` +
        `<ellipse cx="${cx}" cy="${cy}" rx="${Math.max(5, rx - 11)}" ry="${Math.max(4, ry - 7)}" fill="${three}"/>` +
        `</g>`
    )
    .join("");
  return svgPattern(one, rosettes);
}

function cowhide({ one, two }) {
  return svgPattern(
    one,
    wrapEdges(`<g fill="${two}">` +
      `<path d="M-15 18C17-8 72-5 88 25C103 52 72 71 39 64C7 58-20 48-15 18Z"/>` +
      `<path d="M128-12C166-18 202 3 197 34C192 62 157 73 126 54C101 39 101 3 128-12Z"/>` +
      `<path d="M260 12C294-7 344 4 354 35C362 62 329 82 296 70C260 57 239 32 260 12Z"/>` +
      `<path d="M407-10C449-17 493 5 497 40C499 65 459 76 427 59C399 45 385 6 407-10Z"/>` +
      `<path d="M42 111C75 86 122 97 130 129C137 158 106 183 69 177C31 171 18 130 42 111Z"/>` +
      `<path d="M194 103C224 82 267 94 272 126C277 155 246 176 216 166C184 155 169 121 194 103Z"/>` +
      `<path d="M344 111C374 88 424 97 434 130C444 160 407 183 371 173C337 164 320 130 344 111Z"/>` +
    `</g>`)
  );
}

function camouflage({ one, two, three }) {
  return svgPattern(
    one,
    wrapEdges(`<g fill="${two}">` +
      `<path d="M-20 30C29-7 85 4 112 35C132 58 105 81 71 76C34 70 7 87-20 70Q-46 50-20 30Z"/>` +
      `<path d="M196-10C240-18 281 9 282 36C284 62 250 73 218 62C187 51 166 11 196-10Z"/>` +
      `<path d="M348 90C390 61 448 79 493 118Q533 164 481 186H374C345 157 324 111 348 90Z"/>` +
    `</g>`) +
    wrapEdges(`<g fill="${three}">` +
      `<path d="M84 109C120 78 179 83 197 117C214 149 177 177 136 170C98 163 58 132 84 109Z"/>` +
      `<path d="M298 16C334-9 388-2 405 31C422 63 386 88 349 80C311 72 272 35 298 16Z"/>` +
      `<path d="M-18 143C13 119 52 128 65 154C72 168 66 178 57 188H-18Q-44 161-18 143Z"/>` +
    `</g>`, "foreground")
  );
}

function snakeScales({ one, two, three }) {
  const cells = [];
  for (let row = -1; row < 7; row += 1) {
    for (let column = -1; column <= 12; column += 1) {
      const x = column * 44 + (row % 2 === 0 ? 0 : 22);
      const y = row * 31;
      const fill = (row + column) % 4 === 0 ? three : one;
      cells.push(
        `<path d="M${x} ${y}Q${x + 22} ${y + 31} ${x + 44} ${y}Q${x + 22} ${y + 18} ${x} ${y}Z" fill="${fill}" stroke="${two}" stroke-width="3"/>`
      );
    }
  }
  return svgPattern(one, cells.join(""), 12 * 44);
}

function honeycomb({ one, two }) {
  const missing = new Set([
    "0:2",
    "0:10",
    "1:6",
    "2:3",
    "2:11",
    "3:8",
    "4:4",
    "5:1",
    "5:9",
  ]);
  const cells = [];
  for (let row = 0; row < 7; row += 1) {
    const y = row * 29;
    const offset = row % 2 === 0 ? 0 : 17;
    for (let column = -1; column < 16; column += 1) {
      if (missing.has(`${row}:${column}`)) continue;
      const x = offset + column * 34;
      cells.push(
        `<polygon points="${x},${y - 18} ${x + 16},${y - 9} ${x + 16},${y + 9} ${x},${y + 18} ${x - 16},${y + 9} ${x - 16},${y - 9}" fill="${two}"/>`
      );
    }
  }
  return svgPattern(one, cells.join(""), 14 * 34);
}

function argyle({ one, two, three }) {
  return svgPattern(
    one,
    `<defs><pattern id="argyle" width="112" height="80" patternUnits="userSpaceOnUse">` +
      `<rect width="112" height="80" fill="${one}"/>` +
      `<path d="M56 2L108 40L56 78L4 40Z" fill="${two}"/>` +
      `<path d="M-2 0L114 80M114 0L-2 80" fill="none" stroke="${three}" stroke-width="4"/>` +
      `</pattern></defs><rect width="100%" height="100%" fill="url(#argyle)"/>`,
    112, 80
  );
}

function chevrons({ one, two, three }) {
  return svgPattern(
    one,
    `<path d="M0 12L140 70L280 12V46L140 104L0 46Z" fill="${two}"/>` +
      `<path d="M0 82L140 140L280 82V116L140 174L0 116Z" fill="${three}"/>`,
    280
  );
}

function oceanWaves({ one, two, three }) {
  return svgPattern(
    one,
    `<path d="M0 74C55 26 110 26 165 74S275 122 330 74V126C275 174 220 174 165 126S55 78 0 126Z" fill="${two}"/>` +
      `<path d="M0 116C55 76 110 76 165 116S275 156 330 116V180H0Z" fill="${three}"/>`,
    330
  );
}

function angularPeak({ one, two }) {
  return svgPattern(
    one,
    `<path d="M0 122L120 42L240 122V160L120 80L0 160Z" fill="${two}"/>`,
    240
  );
}

export const TEAM_PATTERN_TEMPLATES = Object.freeze([
  template("even-two", "Two stripes — even split", GROUPS.even, 2, ({ one, two }) =>
    bands([one, 0, 50], [two, 50, 100])
  ),
  template("even-three", "Three stripes — even split", GROUPS.even, 3, ({ one, two, three }) =>
    bands([one, 0, 34], [two, 34, 66], [three, 66, 100])
  ),

  template("wide-centre-stripe", "Wide centre stripe", GROUPS.hockey, 2, ({ one, two }) =>
    bands([one, 0, 24], [two, 24, 76], [one, 76, 100])
  ),
  template("thin-centre-stripe", "Thin centre stripe", GROUPS.hockey, 2, ({ one, two }) =>
    bands([one, 0, 44], [two, 44, 56], [one, 56, 100])
  ),
  template("triple-pinstripe", "Triple pinstripe", GROUPS.hockey, 2, ({ one, two }) =>
    bands([one, 0, 18], [two, 18, 23], [one, 23, 35], [two, 35, 65], [one, 65, 77], [two, 77, 82], [one, 82, 100])
  ),
  template("double-accent-bands", "Double accent bands", GROUPS.hockey, 2, ({ one, two }) =>
    bands([one, 0, 27], [two, 27, 34], [one, 34, 66], [two, 66, 73], [one, 73, 100])
  ),
  template("angular-peak", "Angular peak", GROUPS.hockey, 2, angularPeak),
  template("mirrored-centre-band", "Mirrored centre band", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 26], [two, 26, 32], [three, 32, 68], [two, 68, 74], [one, 74, 100])
  ),
  template("offset-outlined-stack", "Offset outlined stack", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 18], [two, 18, 24], [three, 24, 46], [two, 46, 52], [three, 52, 76], [one, 76, 100])
  ),
  template("layered-six-band", "Layered six-band", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 15], [two, 15, 28], [one, 28, 34], [three, 34, 66], [one, 66, 72], [two, 72, 85], [one, 85, 100])
  ),
  template("alternating-ladder", "Alternating ladder", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 16], [three, 16, 22], [two, 22, 39], [three, 39, 61], [two, 61, 78], [three, 78, 84], [one, 84, 100])
  ),
  template("double-hairline", "Double hairline", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 28], [two, 28, 31], [one, 31, 49], [three, 49, 52], [one, 52, 100])
  ),
  template("double-light-top-accent", "Double light with top accent", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 19], [two, 19, 25], [one, 25, 39], [three, 39, 54], [one, 54, 68], [three, 68, 83], [one, 83, 100])
  ),
  template("layered-monochrome", "Layered monochrome", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 18], [two, 18, 48], [one, 48, 65], [three, 65, 72], [one, 72, 100])
  ),
  template("split-colour-block", "Split colour block", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 18], [two, 18, 52], [one, 52, 59], [three, 59, 83], [one, 83, 100])
  ),
  template("two-tone-stack", "Two-tone stack", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 17], [three, 17, 28], [two, 28, 56], [three, 56, 83], [one, 83, 100])
  ),
  template("outlined-block", "Outlined block", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 16], [three, 16, 35], [one, 35, 45], [two, 45, 75], [one, 75, 100])
  ),
  template("layered-contrast", "Layered contrast", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 15], [three, 15, 21], [one, 21, 34], [two, 34, 66], [one, 66, 79], [three, 79, 86], [one, 86, 100])
  ),
  template("mirrored-seven-band", "Mirrored seven-band", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 14], [three, 14, 20], [two, 20, 36], [three, 36, 64], [two, 64, 80], [three, 80, 86], [one, 86, 100])
  ),
  template("accent-line-band", "Accent line and band", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 25], [three, 25, 29], [one, 29, 43], [two, 43, 74], [one, 74, 100])
  ),
  template("outlined-centre", "Outlined centre", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 22], [two, 22, 36], [one, 36, 43], [three, 43, 68], [one, 68, 100])
  ),
  template("two-stage-contrast", "Two-stage contrast", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 24], [two, 24, 31], [three, 31, 69], [one, 69, 100])
  ),
  template("layered-double-light", "Layered double-light", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 17], [three, 17, 23], [one, 23, 37], [two, 37, 66], [three, 66, 73], [one, 73, 100])
  ),
  template("racing-stripes", "Racing stripes", GROUPS.hockey, 3, racingStripes),
  template("diagonal-sash", "Diagonal sash", GROUPS.hockey, 2, diagonalSash),
  template("broken-centre", "Broken centre", GROUPS.hockey, 3, brokenCentre),
  template("piano-keys", "Piano keys", GROUPS.hockey, 2, pianoKeys),
  template("stair-steps", "Stair steps", GROUPS.hockey, 3, stairSteps),
  template("speed-lines", "Speed lines", GROUPS.hockey, 2, speedLines),
  template("wing-bars", "Wing bars", GROUPS.hockey, 3, wingBars),
  template("twin-rail", "Twin rail", GROUPS.hockey, 2, ({ one, two }) =>
    bands([one, 0, 10], [two, 10, 24], [one, 24, 76], [two, 76, 90], [one, 90, 100])
  ),
  template("terrace", "Terrace", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 54], [two, 54, 61], [one, 61, 68], [two, 68, 79], [three, 79, 100])
  ),
  template("split-cuff", "Split cuff", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([two, 0, 18], [three, 18, 23], [one, 23, 77], [two, 77, 82], [three, 82, 100])
  ),
  template("centre-trio", "Centre trio", GROUPS.hockey, 2, ({ one, two }) =>
    bands([one, 0, 26], [two, 26, 38], [one, 38, 44], [two, 44, 56], [one, 56, 62], [two, 62, 74], [one, 74, 100])
  ),
  template("thin-ice", "Thin ice", GROUPS.hockey, 3, ({ one, two, three }) =>
    bands([one, 0, 46], [three, 46, 54], [two, 54, 100])
  ),
  template("graduated-bars", "Graduated bars", GROUPS.hockey, 2, ({ one, two }) =>
    bands([one, 0, 17], [two, 17, 21], [one, 21, 31], [two, 31, 39], [one, 39, 49], [two, 49, 61], [one, 61, 71], [two, 71, 87], [one, 87, 100])
  ),
  template("braided-stripe", "Braided stripe", GROUPS.hockey, 3, braidedStripe),
  template("claw-marks", "Claw marks", GROUPS.hockey, 2, clawMarks),
  template("folded-ribbon", "Folded ribbon", GROUPS.hockey, 3, foldedRibbon),
  template("diamond-band", "Diamond band", GROUPS.hockey, 3, diamondBand),

  template("rink-lines", "Rink lines", GROUPS.rink, 3, rinkLines),
  artwork("hockey-sticks", "Hockey sticks", GROUPS.rink, 3, hockeyPatterns["hockey-sticks"]),
  artwork("rinkside", "Rinkside", GROUPS.rink, 3, hockeyPatterns["rinkside"]),
  artwork("goalie-mask", "Goalie mask", GROUPS.rink, 3, hockeyPatterns["goalie-mask"]),
  artwork("skate-laces", "Skate laces", GROUPS.rink, 3, hockeyPatterns["skate-laces"]),
  artwork("power-play", "Power play", GROUPS.rink, 3, hockeyPatterns["power-play"]),
  artwork("ice-resurfacer", "Ice resurfacer", GROUPS.rink, 3, hockeyPatterns["ice-resurfacer"]),
  artwork("skate-marks", "Skate marks", GROUPS.rink, 2, hockeyPatterns["skate-marks"]),
  panorama("pond-hockey", "Pond hockey", GROUPS.rink, hockeyPatterns["pond-hockey"]),

  panorama("pacific-sunset", "Pacific sunset", GROUPS.scenery, sceneryPatterns["pacific-sunset"]),
  panorama("moonlit-pines", "Moonlit pines", GROUPS.scenery, sceneryPatterns["moonlit-pines"]),
  panorama("canyon-river", "Canyon river", GROUPS.scenery, sceneryPatterns["canyon-river"]),
  panorama("storm-front", "Storm front", GROUPS.scenery, sceneryPatterns["storm-front"]),
  panorama("desert-night", "Desert night", GROUPS.scenery, sceneryPatterns["desert-night"]),
  panorama("city-lights", "City lights", GROUPS.scenery, sceneryPatterns["city-lights"]),
  panorama("lighthouse", "Lighthouse", GROUPS.scenery, sceneryPatterns["lighthouse"]),
  panorama("volcanic-island", "Volcanic island", GROUPS.scenery, sceneryPatterns["volcanic-island"]),
  panorama("solar-eclipse", "Solar eclipse", GROUPS.scenery, sceneryPatterns["solar-eclipse"]),
  panorama("ringed-planet", "Ringed planet", GROUPS.scenery, sceneryPatterns["ringed-planet"]),
  panorama("cherry-blossoms", "Cherry blossoms", GROUPS.scenery, sceneryPatterns["cherry-blossoms"]),
  panorama("rolling-hills", "Rolling hills", GROUPS.scenery, sceneryPatterns["rolling-hills"]),
  panorama("misty-lake", "Misty lake", GROUPS.scenery, sceneryPatterns["misty-lake"]),
  panorama("skyline-bridge", "Skyline bridge", GROUPS.scenery, sceneryPatterns["skyline-bridge"]),
  panorama("tropical-shore", "Tropical shore", GROUPS.scenery, sceneryPatterns["tropical-shore"]),

  artwork("art-deco", "Art deco", GROUPS.graphic, 3, graphicPatterns["art-deco"]),
  artwork("circuit-board", "Circuit board", GROUPS.graphic, 3, graphicPatterns["circuit-board"]),
  artwork("carbon-fibre", "Carbon fibre", GROUPS.graphic, 2, graphicPatterns["carbon-fibre"]),
  artwork("peacock", "Peacock", GROUPS.graphic, 3, graphicPatterns["peacock"]),
  artwork("molten-lava", "Molten lava", GROUPS.graphic, 3, graphicPatterns["molten-lava"]),
  artwork("op-art", "Op art", GROUPS.graphic, 2, graphicPatterns["op-art"]),
  artwork("stained-glass", "Stained glass", GROUPS.graphic, 3, graphicPatterns["stained-glass"]),
  artwork("ink-splash", "Ink splash", GROUPS.graphic, 2, graphicPatterns["ink-splash"]),
  artwork("vines", "Vines", GROUPS.graphic, 2, graphicPatterns["vines"]),
  artwork("climbing-ivy", "Climbing ivy", GROUPS.graphic, 2, graphicPatterns["climbing-ivy"]),
  artwork("fern-fronds", "Fern fronds", GROUPS.graphic, 2, graphicPatterns["fern-fronds"]),
  artwork("thorn-vine", "Thorn vine", GROUPS.graphic, 2, graphicPatterns["thorn-vine"]),
  artwork("grapevine", "Grapevine", GROUPS.graphic, 3, graphicPatterns["grapevine"]),
  artwork("flowering-vine", "Flowering vine", GROUPS.graphic, 3, graphicPatterns["flowering-vine"]),
  artwork("golden-laurel", "Golden laurel", GROUPS.graphic, 3, graphicPatterns["golden-laurel"]),
  artwork("sound-wave", "Sound wave", GROUPS.graphic, 3, graphicPatterns["sound-wave"]),
  artwork("herringbone", "Herringbone", GROUPS.graphic, 2, graphicPatterns["herringbone"]),
  artwork("dragon-scales", "Dragon scales", GROUPS.graphic, 3, graphicPatterns["dragon-scales"]),
  artwork("retro-arcade", "Retro arcade", GROUPS.graphic, 3, graphicPatterns["retro-arcade"]),

  template("zebra", "Zebra", GROUPS.pattern, 2, zebra),
  template("buffalo-plaid", "Buffalo plaid", GROUPS.pattern, 3, buffaloPlaid),
  template("houndstooth", "Houndstooth", GROUPS.pattern, 2, houndstooth),
  template("halftone", "Halftone", GROUPS.pattern, 2, halftone),
  template("lightning", "Lightning", GROUPS.pattern, 2, lightning),
  template("alpine", "Alpine", GROUPS.pattern, 3, alpine),
  template("shark-teeth", "Shark teeth", GROUPS.pattern, 3, sharkTeeth),
  template("sunburst", "Sunburst", GROUPS.pattern, 2, sunburst),
  template("topographic", "Topographic", GROUPS.pattern, 2, topographic),
  template("checkered-flag", "Checkered flag", GROUPS.pattern, 2, checkeredFlag),
  template("ice-shards", "Ice shards", GROUPS.pattern, 3, iceShards),
  template("northern-lights", "Northern lights", GROUPS.pattern, 3, northernLights),
  template("flames", "Flames", GROUPS.pattern, 3, flames),
  template("tiger", "Tiger", GROUPS.pattern, 2, tiger),
  template("leopard", "Leopard", GROUPS.pattern, 3, leopard),
  template("cowhide", "Cowhide", GROUPS.pattern, 2, cowhide),
  template("camouflage", "Camouflage", GROUPS.pattern, 3, camouflage),
  template("snake-scales", "Snake scales", GROUPS.pattern, 3, snakeScales),
  template("honeycomb", "Honeycomb", GROUPS.pattern, 2, honeycomb),
  template(
    "checkerboard",
    "Checkerboard",
    GROUPS.pattern,
    2,
    ({ one, two }) =>
      `conic-gradient(from 90deg, ${one} 0 25%, ${two} 0 50%, ${one} 0 75%, ${two} 0)`,
    { size: "32px 32px", repeat: "repeat" }
  ),
  template("argyle", "Argyle", GROUPS.pattern, 3, argyle, {
    size: "112px 80px",
    repeat: "repeat",
  }),
  template("chevrons", "Chevrons", GROUPS.pattern, 3, chevrons),
  template("ocean-waves", "Ocean waves", GROUPS.pattern, 3, oceanWaves),
  template("two-colour-gradient", "Two-colour gradient", GROUPS.pattern, 2, ({ one, two }) =>
    `repeating-linear-gradient(135deg, ${one} 0, ${two} 96px, ${one} 192px)`
  ),
  template("three-colour-gradient", "Three-colour gradient", GROUPS.pattern, 3, ({ one, two, three }) =>
    `repeating-linear-gradient(135deg, ${one} 0, ${two} 64px, ${three} 128px, ${two} 192px, ${one} 256px)`
  ),
]);

const TEMPLATE_BY_ID = new Map(
  TEAM_PATTERN_TEMPLATES.map((entry) => [entry.id, entry])
);

export const TEAM_PATTERN_GROUPS = Object.freeze(
  Object.values(GROUPS).map((label) =>
    Object.freeze({
      label,
      templates: Object.freeze(
        TEAM_PATTERN_TEMPLATES.filter((entry) => entry.group === label)
      ),
    })
  )
);

export function teamPatternTemplate(value, tertiaryColour = null) {
  return (
    TEMPLATE_BY_ID.get(value) ||
    TEMPLATE_BY_ID.get(
      tertiaryColour
        ? DEFAULT_THREE_TEAM_PATTERN
        : DEFAULT_TWO_TEAM_PATTERN
    )
  );
}

export function isTeamPatternTemplate(value) {
  return TEMPLATE_BY_ID.has(value);
}

export function teamPatternPaint(
  patternTemplate,
  { primaryColour, secondaryColour, tertiaryColour }
) {
  const entry = teamPatternTemplate(patternTemplate, tertiaryColour);
  return Object.freeze({
    entry,
    image: entry.paint({
      one: primaryColour,
      two: secondaryColour,
      three: tertiaryColour || primaryColour,
    }),
  });
}
