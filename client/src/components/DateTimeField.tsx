import { useTranslation } from "react-i18next";
import { CalendarIcon, ClockIcon, SparklesIcon } from "lucide-react";
import { addDays, dayKey, timeKey } from "../utils/calendar";
import { nextMonday, relativeWhen } from "../utils/relativeWhen";

interface DateTimeFieldProps {
  idPrefix: string;
  label: string;
  date: string; // AAAA-MM-JJ
  time: string; // HH:MM
  onChange: (date: string, time: string) => void;
  showTime?: boolean;
  showRelative?: boolean;
  allowPast?: boolean;
}

const QUICK_TIMES = ["09:00", "12:30", "18:00"];

const CHIP =
  "px-3 py-1.5 rounded-full text-xs border transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none";
const chipStyle = (on: boolean) =>
  on
    ? "bg-brand-600 border-brand-600 text-white shadow-sm shadow-brand-200"
    : "bg-white border-slate-200 text-slate-600 hover:border-brand-300 hover:text-brand-700";

// Opens the system picker wherever the tile is clicked (browsers that only
// open it from their own small icon otherwise)
const openPicker = (input: HTMLInputElement) => {
  try {
    input.showPicker?.();
  } catch {
    // Not allowed here: the field still takes typing
  }
};

// Date and time as two large tiles over the browser's own fields: the
// system picker still opens (best on phones), only the look changes.
const DateTimeField = ({
  idPrefix,
  label,
  date,
  time,
  onChange,
  showTime = true,
  showRelative = true,
  allowPast = false,
}: DateTimeFieldProps) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const now = new Date();
  const today = dayKey(now);
  const shortcuts = [
    { label: t("dateField.today"), value: today },
    { label: t("dateField.tomorrow"), value: dayKey(addDays(now, 1)) },
    { label: t("dateField.monday"), value: dayKey(nextMonday(now)) },
  ];

  const [year, month, day] = date.split("-").map(Number);
  const picked = date ? new Date(year, month - 1, day) : null;
  const when = date && time ? new Date(`${date}T${time}`) : null;
  const relative = when && showRelative && showTime ? relativeWhen(when, now, locale) : null;

  return (
    <fieldset className="space-y-3">
      <legend className="block text-xs text-slate-500 uppercase mb-2">{label}</legend>

      <div className="flex flex-wrap gap-2">
        {shortcuts.map((s) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={date === s.value}
            onClick={() => onChange(s.value, time)}
            className={`${CHIP} ${chipStyle(date === s.value)}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className={`grid gap-3 ${showTime ? "grid-cols-2" : "grid-cols-1"}`}>
        <Tile icon={CalendarIcon} caption={t("scheduler.date")}>
          <span aria-hidden="true">
          {picked ? (
            <>
              <span key={date} className="tick-up block text-3xl font-medium tabular-nums text-slate-900">
                {picked.getDate()}
              </span>
              <span className="block text-sm text-slate-500 first-letter:uppercase">
                {`${picked.toLocaleDateString(locale, { weekday: "long" })} · ${picked.toLocaleDateString(locale, { month: "short" })}`}
              </span>
            </>
          ) : (
            <span className="block text-2xl text-slate-400">{t("dateField.choose")}</span>
          )}
          </span>
          <input
            id={`${idPrefix}-date`}
            type="date"
            aria-label={t("scheduler.date")}
            min={allowPast ? undefined : today}
            value={date}
            onChange={(e) => onChange(e.target.value, time)}
            onClick={(e) => openPicker(e.currentTarget)}
            className="absolute inset-0 size-full opacity-0 cursor-pointer"
          />
        </Tile>

        {showTime && (
          <Tile icon={ClockIcon} caption={t("scheduler.time")}>
            <span aria-hidden="true">
            {time ? (
              <span key={time} className="tick-up block text-3xl font-medium tabular-nums text-slate-900">
                {time}
              </span>
            ) : (
              <span className="block text-2xl text-slate-400">{t("dateField.choose")}</span>
            )}
            <span className="block text-sm text-slate-500">&nbsp;</span>
            </span>
            <input
              id={`${idPrefix}-time`}
              type="time"
              aria-label={t("scheduler.time")}
              value={time}
              onChange={(e) => onChange(date, e.target.value)}
              onClick={(e) => openPicker(e.currentTarget)}
              className="absolute inset-0 size-full opacity-0 cursor-pointer"
            />
          </Tile>
        )}
      </div>

      {showTime && (
        <div className="flex flex-wrap gap-2">
          {QUICK_TIMES.map((quick) => (
            <button
              key={quick}
              type="button"
              aria-pressed={time === quick}
              disabled={!allowPast && date === today && quick <= timeKey(now)}
              onClick={() => onChange(date, quick)}
              className={`${CHIP} tabular-nums ${chipStyle(time === quick)}`}
            >
              {quick}
            </button>
          ))}
        </div>
      )}

      {/* Always mounted, so its first message is announced too */}
      <p
        aria-live="polite"
        className={`flex items-center gap-1.5 text-sm empty:hidden ${relative?.key === "past" ? "text-amber-700" : "text-brand-700"}`}
      >
        {relative && (
          <>
            <SparklesIcon className="size-4 shrink-0" aria-hidden="true" />
            <span key={relative.key + (relative.params?.count ?? "")} className="tick-up">
              {t(`dateField.relative.${relative.key}`, {
                ...relative.params,
                period: relative.params?.period ? t(`dateField.period.${relative.params.period}`) : undefined,
              })}
            </span>
          </>
        )}
      </p>
    </fieldset>
  );
};

const Tile = ({
  icon: Icon,
  caption,
  children,
}: {
  icon: React.ElementType;
  caption: string;
  children: React.ReactNode;
}) => (
  <div className="group relative min-w-0 rounded-2xl border border-slate-200 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md hover:shadow-brand-100/70 focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-100">
    <span className="flex items-center gap-2 mb-2 text-xs text-slate-500 uppercase">
      <span className="inline-flex size-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white group-focus-within:bg-brand-600 group-focus-within:text-white">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      {caption}
    </span>
    {children}
  </div>
);

export default DateTimeField;
