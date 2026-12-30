import { describe, expect, it } from "vitest";

import {
  TEAM_PATTERN_GROUPS,
  TEAM_PATTERN_TEMPLATES,
  teamPatternPaint,
  teamPatternTemplate,
} from "./teamPatternCatalog.js";

describe("team pattern catalog", () => {
  it("publishes the approved deduplicated template set", () => {
    expect(TEAM_PATTERN_TEMPLATES).toHaveLength(108);
    const ids = new Set(TEAM_PATTERN_TEMPLATES.map(({ id }) => id));
    expect(ids.size).toBe(108);
    for (const id of [
      "snowflakes", "puck-drop", "goal-net", "hat-trick", "crossed-sticks",
      "championship-banners", "goal-light", "shooting-stars", "koi-pond",
    ]) expect(ids.has(id), id).toBe(false);
    expect(
      TEAM_PATTERN_GROUPS.map(({ label, templates }) => [
        label,
        templates.length,
      ])
    ).toEqual([
      ["Even splits", 2],
      ["Hockey stripes", 38],
      ["At the rink", 9],
      ["Landscapes and skies", 15],
      ["Graphic patterns", 19],
      ["Patterns", 25],
    ]);
  });

  it("joins neighbouring rinks at the goal lines with two face-off circles per end", () => {
    const { image, entry } = teamPatternPaint("rink-lines", {
      primaryColour: "#112233", secondaryColour: "#ddeeff", tertiaryColour: "#cc3300",
    });
    const source = decodeURIComponent(image.slice(5, -2).split(",")[1]);
    const rink = new DOMParser().parseFromString(source, "image/svg+xml");
    expect(entry.repeat).toBe("repeat-x");
    expect(entry.size).toBe("auto 100%");
    expect(rink.documentElement.getAttribute("viewBox")).toBe("0 0 368 180");
    expect(rink.querySelectorAll('circle[r="30"]')).toHaveLength(4);
    expect(rink.querySelectorAll('circle[cx="184"][fill="none"]')).toHaveLength(1);
    expect(rink.querySelectorAll("path[fill-opacity]")).toHaveLength(2);
    expect(rink.querySelectorAll('path[d="M0 0V180"]')).toHaveLength(2);
    expect(rink.querySelectorAll('g[transform="translate(368 0) scale(-1 1)"] circle')).toHaveLength(2);
  });

  it("keeps Tiger compatible and assigns the new designs their saved colour counts", () => {
    const designs = {
      tiger: 2,
      "shark-teeth": 3,
      "wing-bars": 3,
      "rink-lines": 3,
      "braided-stripe": 3,
      "claw-marks": 2,
      "folded-ribbon": 3,
      "diamond-band": 3,
      sunburst: 2,
      topographic: 2,
      "checkered-flag": 2,
      "ice-shards": 3,
      "northern-lights": 3,
      flames: 3,
      "hockey-sticks": 3,
      rinkside: 3,
      "skate-marks": 2,
      "pacific-sunset": 3,
      "carbon-fibre": 2,
      "centre-trio": 2,
      "climbing-ivy": 2,
      "fern-fronds": 2,
      "thorn-vine": 2,
      grapevine: 3,
      "flowering-vine": 3,
      "golden-laurel": 3,
    };
    for (const [id, colourCount] of Object.entries(designs)) {
      expect(teamPatternTemplate(id)).toMatchObject({ id, colourCount });
    }
  });

  it("gives every template a fixed colour count and usable paint", () => {
    const images = new Set();
    for (const template of TEAM_PATTERN_TEMPLATES) {
      expect([2, 3]).toContain(template.colourCount);
      const paint = teamPatternPaint(template.id, {
        primaryColour: "#112233",
        secondaryColour: "#ddeeff",
        tertiaryColour:
          template.colourCount === 3 ? "#cc3300" : null,
      });
      expect(paint.entry).toBe(template);
      expect(paint.image).toBeTruthy();
      expect(paint.image).not.toContain("undefined");
      const image = paint.image.startsWith("url(") ? decodeURIComponent(paint.image) : paint.image;
      expect(image).toContain("#112233");
      expect(image).toContain("#ddeeff");
      if (template.colourCount === 3) expect(image).toContain("#cc3300");
      images.add(image);
    }
    expect(images.size).toBe(TEAM_PATTERN_TEMPLATES.length);
  });

  it("tiles regular designs and reveals more of each continuous panorama as the banner widens", () => {
    const colours = { primaryColour: "#112233", secondaryColour: "#ddeeff", tertiaryColour: "#cc3300" };
    for (const entry of TEAM_PATTERN_TEMPLATES) {
      const { image } = teamPatternPaint(entry.id, colours);
      const panoramic = entry.group === "Landscapes and skies" || entry.id === "pond-hockey";
      if (panoramic) {
        expect(entry.repeat).toBe("no-repeat");
        expect(entry.size).toBe("100% 100%");
        expect(image).toMatch(/^url\(/);
      } else expect(entry.repeat).toMatch(/^repeat(-x)?$/);
      if (image.startsWith("url(")) {
        const svg = decodeURIComponent(image);
        const doc = new DOMParser().parseFromString(svg.slice(svg.indexOf("<svg"), svg.lastIndexOf("</svg>") + 6), "image/svg+xml");
        expect(doc.documentElement.localName, entry.id).toBe("svg");
        expect(svg).not.toContain('preserveAspectRatio="none"');
        if (panoramic) {
          expect(doc.documentElement.getAttribute("viewBox")).toBe("0 0 7200 180");
          expect(doc.documentElement.getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");
          continue;
        }
        expect(svg).toMatch(/width="\d+" height="\d+" viewBox=/);
        expect(entry.size).toBe(entry.id === "argyle" ? "112px 80px" : "auto 100%");
      }
      if (entry.id.endsWith("-gradient")) expect(image).toContain("repeating-linear-gradient");
    }
  });

  it("preserves legacy two- and three-colour teams with even splits", () => {
    expect(teamPatternTemplate(null, null).id).toBe("even-two");
    expect(teamPatternTemplate(null, "#cc3300").id).toBe("even-three");
  });
});
