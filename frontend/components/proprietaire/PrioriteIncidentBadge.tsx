import type { PrioriteIncident } from "./types";

const STYLES: Record<PrioriteIncident, string> = {
  "Urgente": "bg-brick-500 text-white",
  "Haute": "bg-brass-500 text-white",
  "Normale": "bg-stone-300 text-ink-900",
  "Basse": "bg-sage-200/60 text-sage-700",
};

const LABELS: Record<PrioriteIncident, string> = {
  "Urgente": "🔴 Urgente",
  "Haute": "🟠 Haute",
  "Normale": "Normale",
  "Basse": "🟢 Basse",
};

export default function PrioriteIncidentBadge({ priorite }: { priorite: PrioriteIncident }) {
  return (
    <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${STYLES[priorite]}`}>
      {LABELS[priorite]}
    </span>
  );
}
