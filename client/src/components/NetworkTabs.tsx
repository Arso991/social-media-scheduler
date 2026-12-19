import { Fragment, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { PLATFORMS } from "../assets/assets";

interface NetworkTabsProps {
  platforms: string[];
  label: string;
  // A tab that still needs something (e.g. its date) gets a dot
  flagged?: (platform: string) => boolean;
  children: (platform: string, panelId: string) => ReactNode;
}

// One tab per network; the open tab shows everything about that network
const NetworkTabs = ({ platforms, label, flagged, children }: NetworkTabsProps) => {
  const { t } = useTranslation();
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(platforms[0]);
  // The open network was removed: back to the first, for good
  if (platforms.length > 0 && !platforms.includes(active)) setActive(platforms[0]);
  const current = platforms.includes(active) ? active : platforms[0];

  if (!current) return null;

  // Arrow keys, Home and End move between tabs, as screen readers announce
  const onKeyDown = (e: KeyboardEvent) => {
    const at = platforms.indexOf(current);
    const moves: Record<string, number> = {
      ArrowRight: (at + 1) % platforms.length,
      ArrowLeft: (at - 1 + platforms.length) % platforms.length,
      Home: 0,
      End: platforms.length - 1,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const next = platforms[moves[e.key]];
    setActive(next);
    list.current?.querySelector<HTMLElement>(`[data-platform="${next}"]`)?.focus();
  };

  return (
    <div>
      <div ref={list} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex flex-wrap gap-1.5 mb-2">
        {platforms.map((p) => {
          const platform = PLATFORMS.find((x) => x.id === p);
          const selected = p === current;
          const Icon = platform?.icon;
          const name = platform?.name ?? p;
          const missing = flagged?.(p) ?? false;
          return (
            <button
              key={p}
              type="button"
              role="tab"
              data-platform={p}
              id={`${id}-tab-${p}`}
              tabIndex={selected ? 0 : -1}
              aria-selected={selected}
              aria-controls={`${id}-panel`}
              aria-label={missing ? t("networkSchedule.tabMissing", { network: name }) : undefined}
              onClick={() => setActive(p)}
              className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                selected ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-100"
              }`}
            >
              {Icon && <Icon className="size-3.5" aria-hidden="true" />}
              {name}
              {missing && <span aria-hidden="true" className="size-1.5 rounded-full bg-amber-500" />}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${current}`}>
        {/* Keyed by network: a tab's passing state (an upload…) stays its own */}
        <Fragment key={current}>{children(current, `${id}-panel`)}</Fragment>
      </div>
    </div>
  );
};

export default NetworkTabs;
