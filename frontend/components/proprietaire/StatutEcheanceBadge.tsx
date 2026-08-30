import type { StatutEcheance } from "./types";

const STYLES: Record<StatutEcheance, string> = {
  "Payé": "bg-sage-500 text-white",
  "Partiel": "bg-brass-500 text-white",
  "En retard": "bg-brick-500 text-white",
  "À venir": "bg-stone-300 text-ink-900",
};

export default function StatutEcheanceBadge({
  statut,
  payeALavance = false,
}: {
  statut: StatutEcheance;
  payeALavance?: boolean;
}) {
  const label =
    statut === "Payé"
      ? payeALavance
        ? "✓ Payé d'avance"
        : "✓ Payé"
      : statut === "En retard"
        ? "🔴 En retard"
        : statut === "Partiel"
          ? "🟠 Partiel"
          : statut;

  return (
    <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${STYLES[statut]}`}>
      {label}
    </span>
  );
}
