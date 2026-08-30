export type StatutProprietaire = "ACTIF" | "DESACTIVE" | "ARCHIVE";

const STYLES: Record<StatutProprietaire, string> = {
  ACTIF: "bg-sage-200 text-sage-600",
  DESACTIVE: "bg-brick-200 text-brick-600",
  ARCHIVE: "bg-brass-500/15 text-brass-600",
};

const LABELS: Record<StatutProprietaire, string> = {
  ACTIF: "🟢 Actif",
  DESACTIVE: "🔴 Désactivé",
  ARCHIVE: "🟡 Archivé",
};

export function statutProprietaire(is_active: boolean, archive_le: string | null): StatutProprietaire {
  if (archive_le) return "ARCHIVE";
  return is_active ? "ACTIF" : "DESACTIVE";
}

export default function StatutProprietaireBadge({ is_active, archive_le }: { is_active: boolean; archive_le: string | null }) {
  const statut = statutProprietaire(is_active, archive_le);
  return (
    <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${STYLES[statut]}`}>
      {LABELS[statut]}
    </span>
  );
}
