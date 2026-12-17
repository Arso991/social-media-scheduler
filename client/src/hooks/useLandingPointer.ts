import { useEffect, type RefObject } from "react";

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// Pointer effects for the landing page, with one listener on its root:
// - the root's red glow trails the mouse (--glow-x / --glow-y, data-glow);
// - [data-spotlight] cards get --mx / --my, the pointer inside them;
// - [data-tilt="<max degrees>"] frames lean toward the pointer (--rx / --ry).
// Mouse and trackpad only: phones get none of it, and pay nothing for it.
export const useLandingPointer = (root: RefObject<HTMLElement | null>) => {
  useEffect(() => {
    const el = root.current;
    const finePointer = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
    if (!el || !finePointer) return;
    const reduce = prefersReducedMotion();

    let targetX = 0;
    let targetY = 0;
    let x = 0;
    let y = 0;
    let frame = 0;
    let tilted: HTMLElement | null = null;

    // The glow eases toward the pointer, and stops computing once it is there
    const follow = () => {
      const ease = reduce ? 1 : 0.12;
      x += (targetX - x) * ease;
      y += (targetY - y) * ease;
      el.style.setProperty("--glow-x", `${x.toFixed(1)}px`);
      el.style.setProperty("--glow-y", `${y.toFixed(1)}px`);
      frame = Math.abs(targetX - x) + Math.abs(targetY - y) > 0.5 ? requestAnimationFrame(follow) : 0;
    };

    const untilt = () => {
      tilted?.style.removeProperty("--rx");
      tilted?.style.removeProperty("--ry");
      tilted = null;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (el.dataset.glow !== "on") {
        // Appear where the mouse is, not slide in from the last place it left
        x = targetX = e.clientX;
        y = targetY = e.clientY;
        el.dataset.glow = "on";
      }
      targetX = e.clientX;
      targetY = e.clientY;
      if (!frame) frame = requestAnimationFrame(follow);

      const target = e.target instanceof Element ? e.target : null;
      const card = target?.closest<HTMLElement>("[data-spotlight]");
      if (card) {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - r.left}px`);
        card.style.setProperty("--my", `${e.clientY - r.top}px`);
      }

      const frameEl = reduce ? null : target?.closest<HTMLElement>("[data-tilt]");
      if (frameEl !== tilted) untilt();
      if (frameEl) {
        const r = frameEl.getBoundingClientRect();
        const max = Number(frameEl.dataset.tilt) || 4;
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        frameEl.style.setProperty("--ry", `${(px * max).toFixed(2)}deg`);
        frameEl.style.setProperty("--rx", `${(-py * max).toFixed(2)}deg`);
        tilted = frameEl;
      }
    };

    const onLeave = () => {
      el.dataset.glow = "off";
      untilt();
    };

    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(frame);
    };
  }, [root]);
};
