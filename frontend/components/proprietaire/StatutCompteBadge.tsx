import type { StatutCompte } from "./types";

const STYLES: Record<StatutCompte, string> = {
  ACTIVE: "bg-sage-200/60 text-sage-600",
  PENDING: "bg-brass-500/15 text-brass-600",
  INVITATION_EXPIRED: "bg-brick-200/60 text-brick-600",
};

const LABELS: Record<StatutCompte, string> = {
  ACTIVE: "🟢 Compte activé",
  PENDING: "🟡 Compte en attente",
  INVITATION_EXPIRED: "🔴 Invitation expirée",
};

export default function StatutCompteBadge({ statut }: { statut: StatutCompte }) {
  return (
    <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${STYLES[statut]}`}>
      {LABELS[statut]}
    </span>
  );
}
