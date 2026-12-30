// Draw in a 180-unit strip. Reuse motifs inside each SVG to keep the paint compact.
function stamp(id, x, y, transform = "") {
  return `<use href="#${id}" transform="translate(${x} ${y}) ${transform}"/>`;
}

function artDeco({ one, two, three }) {
  const fan = `<g id="fan" stroke="${two}" stroke-width="4" stroke-linejoin="round">
    <path fill="${one}" d="M0 0-76-62-48-86-29-84 0-114 29-84 48-86 76-62Z"/>
    <path fill="${three}" d="M0 0-48-86-22-74 0-114 22-74 48-86Z"/>
    <path fill="none" d="M-22-74 0 0 22-74M0 0V-114"/>
    <path fill="${two}" d="M0-90 7-66 0-54-7-66Z"/>
  </g>`;
  return [one, `<defs>${fan}</defs>` +
    stamp("fan", 72, 58) + stamp("fan", 0, 133) + stamp("fan", 144, 133) +
    stamp("fan", 72, 208) + stamp("fan", 0, 283) + stamp("fan", 144, 283), 144];
}

function circuitBoard({ one, two, three }) {
  const traces = `<g id="board" stroke="${two}" stroke-width="6" fill="none">
    <path d="M0 13H90L125 48V65M0 33H80L104 57M0 53H49L70 74H125M0 93H125
      M0 108H40L58 126M125 112H85L34 163H0M126 132L95 163H68M160 0V56"/>
    <g fill="${one}" stroke="${three}">
      <circle cx="106" cy="59" r="7"/><circle cx="61" cy="129" r="7"/>
      <circle cx="68" cy="163" r="7"/><circle cx="33" cy="53" r="7"/>
    </g>
  </g>`;
  return [one, `<defs>${traces}</defs>` + stamp("board", 0, 0) + stamp("board", 320, 0, "scale(-1 1)") +
    `<path d="M160 124V180" stroke="${two}" stroke-width="6"/>
    <rect x="121" y="54" width="78" height="78" rx="8" fill="${one}" stroke="${three}" stroke-width="7"/>
    <path fill="${two}" d="M137 70H183V116H137Z"/>
    <path fill="${one}" d="M148 81H172V105H148Z"/>
    <path fill="${three}" d="M155 88H165V98H155Z"/>`, 320];
}

function carbonFibre({ one, two }) {
  // Two-over, two-under twill with each row displaced by one thread.
  const weave = [];
  for (let y = -1; y < 6; y += 1) {
    for (let x = -1; x < 4; x += 1) {
      const step = (x + y + 4) % 4;
      if (step === 0) weave.push(stamp("tow", x * 30, y * 30));
      if (step === 2) weave.push(stamp("tow", x * 30, y * 30 + 30, "rotate(-90)"));
    }
  }
  return [one, `<defs>
    <linearGradient id="shade" x2="0%" y2="100%">
      <stop stop-color="black" stop-opacity=".65"/><stop offset=".4" stop-color="white" stop-opacity=".1"/>
      <stop offset="1" stop-color="black" stop-opacity=".6"/>
    </linearGradient>
    <g id="tow">
      <rect width="30" height="60" fill="${two}"/>
      <path d="M3 0V60M9 0V60M15 0V60M21 0V60M27 0V60" stroke="${one}" stroke-width="3"/>
      <rect width="30" height="60" fill="url(#shade)"/>
    </g>
  </defs>` + weave.join(""), 120];
}

function peacock({ one, two, three }) {
  const vane = `<path fill="${two}" d="M-3 177Q-65 145-63 94Q-49 133-3 158
    M-19 181Q-65 166-69 140Q-48 165-19 172M-42 99Q-74 74-61 33Q-57 77-33 80"/>`;
  return [one, `<g transform="translate(72 0)">
    ${vane}<g transform="scale(-1 1)">${vane}</g>
    <path fill="${three}" d="M0 153C-76 108-58 26 0 10C58 26 76 108 0 153Z"/>
    <path fill="${two}" d="M0 130C-52 108-55 42 0 38C55 42 52 108 0 130Z"/>
    <path fill="${one}" d="M0 113C-39 102-35 52 0 55C35 52 39 102 0 113Z"/>
    <circle fill="${two}" cy="82" r="16"/>
    <path fill="${three}" d="M-4 147 0 180 4 147Z"/>
  </g>`, 144];
}

function moltenLava({ one, two, three }) {
  const crust = `<g id="crust" fill="${one}" stroke="${two}" stroke-width="10" stroke-linejoin="round">
    <path d="M-40-8 103-8 121 27 72 64 5 54Z"/>
    <path d="M103-8 229-8 204 56 164 70 121 27Z"/>
    <path d="M229-8 320-8 365 54 325 98 252 82 204 56Z"/>
    <path d="M5 54 72 64 85 116 38 147-35 98Z"/>
    <path d="M72 64 121 27 164 70 147 115 85 116Z"/>
    <path d="M164 70 204 56 252 82 218 134 147 115Z"/>
    <path d="M252 82 325 98 288 166 259 185 218 134Z"/>
    <path d="M38 147 85 116 147 115 144 192 54 192Z"/>
    <path d="M147 115 218 134 259 192 144 192Z"/>
    <path d="M-72 166-35 98 38 147 54 192-91 192Z"/>
    <path fill="${three}" stroke="none" d="M-35 98 7 47 51 62 9 59-17 90Z
      M121 27 97 54 75 65 67 54 48 57 73 72 86 116 76 70 97 59Z
      M182 19 201 53 170 66 160 59 161 72 147 115 128 117 148 121 195 127 152 111 169 74 205 61 234 73 209 53 223 5 202 43Z
      M251 82 215 128 190 127 213 137 249 174 223 134Z"/>
    <path fill="${two}" stroke="none" d="M37 150 55 137 61 112 60 134 91 106 101 98 111 90 93 111 88 119 64 132Z
      M240 76 273 56 291 53 276 60 257 85ZM198 129 195 146 178 159 192 145 190 128Z"/>
  </g>`;
  return [one, `<defs>${crust}</defs>` + stamp("crust", 0, 0) + stamp("crust", 360, 0), 360];
}

function opArt({ one, two }) {
  // Bow the stripe boundaries around two opposing bulges.
  const edge = i => {
    const x = i * 20;
    const bend = Math.round(35 * Math.sin(i * Math.PI / 6));
    return [x, x + bend, x - bend];
  };
  const bends = [];
  for (let i = 0; i < 12; i += 2) {
    const [x, a, b] = edge(i);
    const [y, c, d] = edge(i + 1);
    bends.push(`M${x} 0C${a} 0 ${a} 56 ${x} 90S${b} 180 ${x} 180H${y}C${d} 180 ${d} 124 ${y} 90S${c} 0 ${y} 0Z`);
  }
  return [one, `<path fill="${two}" d="${bends.join("")}"/>`, 240];
}

function stainedGlass({ one, two, three }) {
  const petal = `<g id="petal" stroke="${one}" stroke-width="5">
    <path fill="${two}" d="M0-106 40-96 0-57-40-96Z"/>
    <path fill="${three}" d="M0-87Q59-65 0-9Q-59-65 0-87Z"/>
    <path fill="${two}" d="M0-62 12-47 0-15-12-47Z"/>
  </g>`;
  const rose = Array.from({ length: 8 }, (_, i) => stamp("petal", 90, 90, `rotate(${i * 45})`));
  return [one, `<defs>${petal}</defs>` + rose.join("") +
    `<circle cx="90" cy="90" r="20" stroke="${one}" stroke-width="6" fill="${three}"/>`, 180];
}

function inkSplash({ one, two }) {
  const splatter = `<g id="splatter" fill="${two}">
    <path d="M43 97Q67 85 0 37Q80 79 63 49L33 3Q84 66 91 44L95 9Q98 68 131 30Q151 7 157 14Q167 24 144 38
      Q103 70 153 62L214 47Q110 81 165 86Q199 89 183 101Q180 107 148 100Q128 95 177 146
      Q128 106 142 143Q111 101 113 140Q112 169 103 164Q94 162 97 136Q98 104 67 139L37 165Q66 123 59 116Q48 111 27 123T15 112Z"/>
    <circle cx="14" cy="75" r="9"/><circle cx="31" cy="87" r="5"/>
    <circle cx="74" cy="24" r="7"/><circle cx="158" cy="161" r="9"/>
    <circle cx="189" cy="23" r="6"/><circle cx="60" cy="161" r="4"/>
    <path fill="${one}" d="M112 75Q136 66 129 75Q116 87 112 75M48 113Q74 93 72 100Q71 106 48 113"/>
  </g>`;
  return [one, `<defs>${splatter}</defs>` + stamp("splatter", 0, 0) +
    stamp("splatter", 340, 169, "rotate(180) scale(.74)"), 340];
}

function vines({ one, two }) {
  const leaf = `<g id="leaf">
    <path fill="${two}" d="M0 0Q1-49 70-48Q55 6 0 0Z"/>
    <path fill="${one}" d="M0-4 49-34 3 2Z"/>
  </g>`;
  const spray = `<g id="spray">` +
    stamp("leaf", 14, 70, "rotate(-53) scale(.7)") + stamp("leaf", 40, 46, "rotate(139) scale(.92)") +
    stamp("leaf", 84, 29, "rotate(134) scale(.78)") + stamp("leaf", 141, 56, "rotate(142) scale(.92)") + `</g>`;
  return [one, `<defs>${leaf}${spray}</defs>
    <path fill="none" stroke="${two}" stroke-width="8" stroke-linecap="round" d="M-168 90C-116 172 -52 172 0 90S116 8 168 90S284 172 336 90S452 8 504 90
      M74 31C118 10 128 38 150 28S144 3 143 15M242 149C286 170 296 142 318 152S312 177 311 165"/>` +
    stamp("spray", 0, 0) + stamp("spray", 168, 180, "scale(1 -1)"), 336];
}

function soundWave({ one, two, three }) {
  const peaks = [8, 20, 42, 27, 66, 78, 48, 28, 41, 18, 9, 22, 15, 41, 71, 56, 38, 50, 32, 19, 29, 13];
  const bars = peaks.map((peak, i) => {
    const x = i * 20 + 10;
    return `<path stroke="${two}" d="M${x} ${90 + peak}V90"/>
      <path stroke="${three}" d="M${x} ${90 - peak}V90"/>`;
  });
  return [one, `<g stroke-width="13" stroke-linecap="round">${bars.join("")}</g>`, 440];
}

function climbingIvy({ one, two }) {
  const ivy = `<g id="ivy">
    <path fill="${two}" d="M0 0Q-14-18-43-13L-35 12-63 30Q-39 45-22 41Q-20 61 0 87
      Q20 61 22 41Q39 45 63 30L35 12 43-13Q14-18 0 0Z"/>
    <path fill="${one}" d="M0-4 4 19 43 29 3 26 0 69-3 26-43 29-4 19Z
      M-3 12-26-4-2 6ZM3 12 26-4 2 6Z"/>
  </g>`;
  return [one, `<defs>${ivy}</defs>
    <path fill="none" stroke="${two}" stroke-width="9" stroke-linecap="square"
      d="M0 88C78 142 112 142 190 88S302 34 380 88
        M72 121Q52 86 55 68M139 117Q135 90 145 80M225 66Q217 76 225 96M335 62Q330 97 315 101"/>` +
    stamp("ivy", 55, 69, "rotate(153) scale(.71)") +
    stamp("ivy", 145, 80, "rotate(167) scale(.76)") +
    stamp("ivy", 225, 96, "rotate(2) scale(.83)") +
    stamp("ivy", 315, 101, "rotate(-20) scale(.76)"), 380];
}

function fernFronds({ one, two }) {
  // Follow a single arcing rib. The narrow tips turn to follow the leading edge.
  const frond = `<g fill="${two}">
    <path d="M1 169C59 103 112 65 248 32C133 72 84 101 13 175Z
      M31 143Q27 96 64 51Q66 96 31 143
      M58 118Q66 59 103 27Q100 75 58 118
      M94 92Q109 40 150 18Q135 63 94 92
      M133 71Q153 30 194 13Q178 49 133 71
      M173 56Q199 20 236 14Q221 39 173 56
      M214 42Q249 11 288 24Q258 39 214 42
      M29 150Q75 133 124 154Q68 170 29 150
      M60 121Q111 105 165 128Q109 146 60 121
      M98 96Q155 81 200 103Q157 121 98 96
      M139 76Q195 61 235 82Q185 98 139 76
      M180 57Q225 43 256 61Q220 77 180 57
      M220 43Q256 33 278 45Q253 56 220 43"/>
  </g>`;
  return [one, frond, 294];
}

function thornVine({ one, two }) {
  const stem = `<g id="thorn" fill="${two}">
    <path d="M0 40Q50 40 100 90T200 140" fill="none" stroke="${two}" stroke-width="17"/>
    <path d="M16 43Q36 28 32 2Q53 27 43 53ZM184 137Q164 152 168 178Q147 153 157 127Z
      M48 46Q56 73 35 84Q59 81 71 63Z"/>
  </g>`;
  return [one, `<defs>${stem}</defs>` + stamp("thorn", 0, 180, "scale(1 -1)") +
    `<path fill="none" stroke="${one}" stroke-width="31" d="M0 40Q50 40 100 90T200 140"/>` +
    stamp("thorn", 0, 0), 200];
}

function grapevine({ one, two, three }) {
  const leaf = `<g id="grapeLeaf">
    <path fill="${two}" d="M0 0Q-34-6-48 24L-28 28-57 58-30 55-38 78-16 71 0 109
      16 71 38 78 30 55 57 58 28 28 48 24Q34-6 0 0Z"/>
    <path fill="${one}" d="M0 0 4 31 32 18 4 39 4 54 29 48 5 62 0 90-5 62-29 48-4 54-4 39-32 18-4 31Z"/>
  </g>`;
  return [one, `<defs>${leaf}</defs>
    <path fill="none" stroke="${two}" stroke-width="8" d="M0 36C55 36 92 4 170 22S285 36 340 36
      M49 29Q65 34 70 50M170 22Q190 33 179 51M176 38Q165 36 156 53M293 37Q279 38 270 50"/>
    <g fill="${three}">
      <circle cx="123" cy="60" r="15"/><circle cx="155" cy="62" r="15"/>
      <circle cx="187" cy="60" r="15"/><circle cx="219" cy="58" r="15"/>
      <circle cx="139" cy="89" r="15"/><circle cx="171" cy="91" r="15"/><circle cx="203" cy="88" r="15"/>
      <circle cx="155" cy="119" r="14"/><circle cx="187" cy="118" r="15"/><circle cx="171" cy="147" r="13"/>
    </g>` + stamp("grapeLeaf", 67, 47, "rotate(12) scale(.84)") +
    stamp("grapeLeaf", 273, 47, "rotate(-12) scale(.84)"), 340];
}

function floweringVine({ one, two, three }) {
  const bloom = Array.from({ length: 8 }, (_, i) => stamp("petal", 0, 0, `rotate(${i * 45})`));
  return [one, `<defs>
    <g id="petal"><path fill="${three}" d="M0-8Q-34-36 0-70Q34-36 0-8Z"/>
      <path fill="${one}" d="M0-12Q-8-24 0-53Q8-24 0-12Z"/></g>
    <g id="flower">${bloom.join("")}<circle fill="${two}" r="11"/></g>
    <path id="tendril" fill="${two}" d="M0 0Q14-42 89-48Q64-5 0 0Z"/>
  </defs>
  <path fill="none" stroke="${two}" stroke-width="7" stroke-linecap="square"
    d="M0 90C70 165 142 165 211 90S352 15 422 90M180 119Q245 70 320 132"/>` +
    stamp("tendril", 172, 124, "rotate(49)") + stamp("tendril", 202, 101, "rotate(-60) scale(.82)") +
    stamp("tendril", 246, 57, "rotate(37) scale(.71)") + stamp("tendril", 319, 137, "rotate(21) scale(.86)") +
    stamp("flower", 94, 82) + stamp("flower", 303, 99, "rotate(22.5) scale(.68)"), 422];
}

function goldenLaurel({ one, two, three }) {
  const branch = `<g id="laurel">
    <path fill="none" stroke="${two}" stroke-width="6" d="M0 156Q138 142 185 37"/>
    <path fill="${two}" d="M12 153Q36 111 85 101Q66 138 12 153
      M70 139Q83 97 128 75Q121 110 70 139
      M130 106Q121 70 155 37Q158 71 130 106
      M163 72Q153 37 184 6Q189 41 163 72
      M33 152Q90 135 116 164Q70 167 33 152
      M92 132Q136 104 175 130Q133 141 92 132
      M145 95Q170 61 210 77Q177 101 145 95
      M177 54Q188 15 226 14Q211 43 177 54Z"/>
    <g fill="${three}"><circle cx="82" cy="75" r="8"/><circle cx="105" cy="54" r="7"/></g>
  </g>`;
  return [one, `<defs>${branch}</defs>` + stamp("laurel", 230, 0) + stamp("laurel", 230, 0, "scale(-1 1)") +
    `<path fill="${three}" d="M230 15 244 52 284 54 253 79 263 117 230 95 197 117 207 79 176 54 216 52Z"/>
    <path fill="${two}" d="M230 15 230 72 244 52ZM284 54 230 72 253 79ZM263 117 230 72 230 95ZM197 117 230 72 207 79ZM176 54 230 72 216 52Z"/>`, 460];
}

function herringbone({ one, two }) {
  const planks = `<g id="boards" stroke="black" stroke-opacity=".23" stroke-width="3">
    <path fill="${two}" d="M0 0 48 48 32 64-16 16Z"/>
    <path fill="${one}" d="M80 16 96 32 48 80 32 64Z"/>
  </g>`;
  const rows = [];
  for (let y = -64; y < 180; y += 32) {
    rows.push(stamp("boards", 0, y), stamp("boards", 96, y));
  }
  return [one, `<defs>${planks}</defs>` + rows.join(""), 96];
}

function dragonScales({ one, two, three }) {
  const scale = `<g id="scale" stroke-linejoin="round">
    <path fill="${two}" stroke="${one}" stroke-width="7" d="M-44-48H44Q52 7 0 50Q-52 7-44-48Z"/>
    <path fill="${one}" opacity=".57" d="M0-45H42Q49 2 0 46Z"/>
    <path fill="${three}" d="M-37-16Q-29 12 0 24Q29 12 37-16Q29 18 0 39Q-29 18-37-16M0-15 7 3 0 15-7 3Z"/>
  </g>`;
  const rows = [];
  for (let y = 180; y >= -45; y -= 45) {
    rows.push(y % 90 ? stamp("scale", 45, y) : stamp("scale", 0, y) + stamp("scale", 90, y));
  }
  return [one, `<defs>${scale}</defs>` + rows.join(""), 90];
}

function retroArcade({ one, two, three }) {
  return [one, `<g shape-rendering="crispEdges">
    <path fill="${two}" d="M64 22H82V50H94V77H108V89H120V112H108V103H91V116H55V103H38V112H26V89H38V77H52V50H64Z
      M16 18H25V27H16ZM181 133H190V142H181ZM290 73H299V82H290ZM377 144H386V153H377Z"/>
    <path fill="${three}" d="M63 63H83V86H63ZM26 60H38V89H26ZM108 60H120V89H108Z
      M54 125H64V145H54ZM82 125H92V145H82ZM68 125H78V163H68Z
      M205 42H220V28H241V42H256V57H270V86H256V100H218V87H193V56H205Z
      M315 97H326V86H352V97H363V121H352V132H326V121H315Z"/>
    <path fill="${one}" d="M209 56H231V72H209ZM239 78H250V89H239ZM327 101H341V113H327Z"/>
    <path fill="${two}" d="M327 12H337V27H352V37H337V52H327V37H312V27H327Z
      M241 120H251V135H266V145H251V160H241V145H226V135H241Z
      M146 56H155V64H163V73H155V81H146V73H138V64H146Z"/>
  </g>`, 400];
}

export const graphicPatterns = {
  "art-deco": artDeco,
  "circuit-board": circuitBoard,
  "carbon-fibre": carbonFibre,
  peacock,
  "molten-lava": moltenLava,
  "op-art": opArt,
  "stained-glass": stainedGlass,
  "ink-splash": inkSplash,
  vines,
  "climbing-ivy": climbingIvy,
  "fern-fronds": fernFronds,
  "thorn-vine": thornVine,
  grapevine,
  "flowering-vine": floweringVine,
  "golden-laurel": goldenLaurel,
  "sound-wave": soundWave,
  herringbone,
  "dragon-scales": dragonScales,
  "retro-arcade": retroArcade,
};
