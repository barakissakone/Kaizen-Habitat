import type { StatutEnvoi } from "./types";

const STYLES: Record<StatutEnvoi, string> = {
  SENT: "bg-sage-500 text-white",
  PENDING: "bg-stone-300 text-ink-900",
  FAILED: "bg-brick-500 text-white",
};

const LABELS: Record<StatutEnvoi, string> = {
  SENT: "Envoyé",
  PENDING: "Envoi en attente",
  FAILED: "Échec d'envoi",
};

export default function StatutEnvoiBadge({ statut }: { statut: StatutEnvoi }) {
  return (
    <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${STYLES[statut]}`}>
      {LABELS[statut]}
    </span>
  );
}
