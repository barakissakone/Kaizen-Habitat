type Statut = "Libre" | "Occupée" | "En travaux" | "Indisponible";

const STYLES: Record<Statut, string> = {
  "Libre": "bg-brass-500/15 text-brass-600",
  "Occupée": "bg-sage-200 text-sage-600",
  "En travaux": "bg-brick-200 text-brick-600",
  "Indisponible": "bg-stone-200 text-ink-700/60",
};

export function RoomStatusBadge({ statut }: { statut: Statut }) {
  return (
    <span className={`font-mono text-[11px] px-2.5 py-1 rounded-full ${STYLES[statut]}`}>
      {statut}
    </span>
  );
}
