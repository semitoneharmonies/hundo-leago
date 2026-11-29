// Approved Quick squish: 180ms approach, 60ms deforming contact, 260ms return.
export function animateHundoBrandSwitch(trigger, mode) {
  const other = mode === "daily" ? "leago" : "daily";
  const mover = trigger.querySelector(`[data-product="${mode}"]`);
  const source = mover?.querySelector(".hl-mode-badge");
  const target = trigger.querySelector(`[data-product="${other}"] .hl-mode-badge`);
  if (!source || !target || typeof mover.animate !== "function") return null;

  const sourceBox = source.getBoundingClientRect(), targetBox = target.getBoundingClientRect();
  const scale = sourceBox.width / source.offsetWidth || 1;
  const distance = (mode === "leago" ? targetBox.left - sourceBox.right : targetBox.right - sourceBox.left) / scale;
  const sourceStyle = getComputedStyle(source), targetStyle = getComputedStyle(target);
  const colors = style => ({ backgroundColor: style.backgroundColor, color: style.color, borderColor: style.borderColor });
  const selected = { backgroundColor: targetStyle.getPropertyValue("--hl-mode-color").trim(),
    color: targetStyle.getPropertyValue("--hl-mode-ink").trim(), borderColor: "transparent" };
  const shapes = points => [[0, 1, 1], [180, 1, 1], ...points, [500, 1, 1]].map(([time, x, y]) => ({
    offset: time / 500, transform: `scale(${x},${y})`, borderRadius: `${5 + Math.max(0, 1 - x) * 20}px`,
    easing: "cubic-bezier(.3,0,.25,1)",
  }));
  const handoff = (from, to) => [{ offset: 0, ...from }, { offset: .36, ...from, easing: "ease-in-out" },
    { offset: .48, ...to }, { offset: 1, ...to }];
  const animations = [];
  const cancel = () => {
    animations.forEach(animation => animation.cancel());
    source.style.removeProperty("transform-origin");
    target.style.removeProperty("transform-origin");
  };
  const play = (element, frames) => {
    const animation = element.animate(frames, { duration: 500, fill: "forwards" });
    // Cancellation is expected when navigation or a motion preference interrupts the switch.
    animation.finished.catch(() => {});
    animations.push(animation);
  };
  source.style.transformOrigin = mode === "leago" ? "right center" : "left center";
  target.style.transformOrigin = mode === "leago" ? "left center" : "right center";
  try {
    play(mover, [{ offset: 0, transform: "translateX(0)", easing: "cubic-bezier(.35,0,.5,1)" },
      { offset: .36, transform: `translateX(${distance}px)` },
      { offset: .48, transform: `translateX(${distance}px)`, easing: "cubic-bezier(.25,0,.2,1)" },
      { offset: 1, transform: "translateX(0)" }]);
    play(source, shapes([[220, .80, 1.18], [340, 1, 1]]));
    play(target, shapes([[220, .84, 1.14], [380, 1, 1]]));
    play(source, handoff(colors(sourceStyle), colors(targetStyle)));
    play(target, handoff(colors(targetStyle), selected));
  } catch {
    cancel();
    return null;
  }
  return { finished: Promise.allSettled(animations.map(animation => animation.finished)), cancel };
}
