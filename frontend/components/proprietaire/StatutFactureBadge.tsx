import type { StatutFacture } from "./types";

const STYLES: Record<StatutFacture, string> = {
  "Payée": "bg-sage-500 text-white",
  "À payer": "bg-brass-500 text-white",
  "En retard": "bg-brick-500 text-white",
  "Annulée": "bg-stone-300 text-ink-900",
};

const LABELS: Record<StatutFacture, string> = {
  "Payée": "🟢 Payée",
  "À payer": "🟠 À payer",
  "En retard": "🔴 En retard",
  "Annulée": "Annulée",
};

export default function StatutFactureBadge({ statut }: { statut: StatutFacture }) {
  return (
    <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${STYLES[statut]}`}>
      {LABELS[statut]}
    </span>
  );
}
