import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { PLATFORMS } from "../assets/assets";
import { NETWORK_LIMITS } from "../config/networks";

export type VariantValue = { content: string; variants: Record<string, string> };

interface VariantEditorProps extends VariantValue {
  platforms: string[];
  onChange: (next: VariantValue) => void;
  rows?: number;
}

const TEXTAREA =
  "w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none resize-y text-sm text-slate-800 leading-relaxed focus:border-brand-300 focus:bg-white transition-colors";

// One text per network, in tabs; with no network chosen, the main text.
const VariantEditor = ({ platforms, content, variants, onChange, rows = 7 }: VariantEditorProps) => {
  const { t } = useTranslation();
  const id = useId();
  const [active, setActive] = useState(platforms[0]);

  if (platforms.length === 0) {
    return (
      <div>
        <label htmlFor={`${id}-content`} className="block text-xs text-slate-500 uppercase mb-2">
          {t("scheduler.content")}
        </label>
        <textarea
          id={`${id}-content`}
          rows={rows}
          className={TEXTAREA}
          value={content}
          onChange={(e) => onChange({ content: e.target.value, variants })}
        />
        <Counter text={content} />
      </div>
    );
  }

  const current = platforms.includes(active) ? active : platforms[0];
  const network = PLATFORMS.find((p) => p.id === current);
  const text = variants[current] ?? content;

  return (
    <div>
      <div role="tablist" aria-label={t("variants.tabs")} className="flex flex-wrap gap-1.5 mb-2">
        {platforms.map((p) => {
          const platform = PLATFORMS.find((x) => x.id === p);
          const selected = p === current;
          const Icon = platform?.icon;
          return (
            <button
              key={p}
              type="button"
              role="tab"
              id={`${id}-tab-${p}`}
              aria-selected={selected}
              aria-controls={`${id}-panel`}
              onClick={() => setActive(p)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-colors ${
                selected ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-100"
              }`}
            >
              {Icon && <Icon className="size-3.5" aria-hidden="true" />}
              {platform?.name ?? p}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${current}`}>
        <textarea
          aria-label={t("variants.label", { network: network?.name ?? current })}
          rows={rows}
          className={TEXTAREA}
          value={text}
          onChange={(e) => onChange({ content, variants: { ...variants, [current]: e.target.value } })}
        />
        <Counter text={text} platform={current} name={network?.name ?? current} />
      </div>
    </div>
  );
};

// A guide only: past the limit it warns, it never blocks
const Counter = ({ text, platform, name }: { text: string; platform?: string; name?: string }) => {
  const { t } = useTranslation();
  const limit = platform ? NETWORK_LIMITS[platform] : undefined;
  const count = [...text].length;
  const over = limit !== undefined && count > limit;
  return (
    <div className={`flex flex-wrap justify-between gap-x-3 mt-1.5 text-xs ${over ? "text-amber-700" : "text-slate-500"}`}>
      <span>{over ? t("variants.over", { limit, network: name }) : ""}</span>
      <span className="tabular-nums">
        {limit !== undefined ? t("variants.count", { count, limit }) : t("variants.countNoLimit", { count })}
      </span>
    </div>
  );
};

export default VariantEditor;
