import { useEffect, useRef } from "react";

// Reveals a group's children once, when it scrolls into view (CSS in
// index.css: data-reveal and --i on each child). Nothing is hidden unless
// the browser can reveal it again, and a group already on screen stays put.
export const useReveal = <T extends HTMLElement>() => {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;

    el.dataset.reveal = "pending";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        // Let the hidden state paint once so the transition has a start
        requestAnimationFrame(() => {
          el.dataset.reveal = "done";
        });
        observer.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return ref;
};
