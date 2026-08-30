import type { StatutIncident } from "./types";

const STYLES: Record<StatutIncident, string> = {
  NOUVEAU: "bg-brick-500 text-white",
  PRIS_EN_CHARGE: "bg-brass-500 text-white",
  EN_COURS: "bg-ink-900 text-white",
  RESOLU: "bg-sage-500 text-white",
};

const LABELS: Record<StatutIncident, string> = {
  NOUVEAU: "🔴 Nouveau",
  PRIS_EN_CHARGE: "Pris en charge",
  EN_COURS: "En cours",
  RESOLU: "✓ Résolu",
};

export default function StatutIncidentBadge({ statut }: { statut: StatutIncident }) {
  return (
    <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${STYLES[statut]}`}>
      {LABELS[statut]}
    </span>
  );
}
