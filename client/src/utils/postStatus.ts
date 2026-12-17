// Statuses the user can still change; the server enforces the same rule.
export const EDITABLE_STATUSES = ["draft", "scheduled", "failed"];

export const isEditable = (status?: string | null) =>
  EDITABLE_STATUSES.includes(status ?? "");

export const STATUS_STYLES: Record<string, string> = {
  draft: "bg-slate-50 text-slate-600 border-dashed border-slate-300",
  scheduled: "bg-brand-50 text-brand-700 border-brand-100",
  publishing: "bg-violet-50 text-violet-700 border-violet-100",
  published: "bg-emerald-50 text-emerald-700 border-emerald-100",
  failed: "bg-amber-50 text-amber-800 border-amber-200",
};
