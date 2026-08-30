"use client";

import { Building2, Eye, DoorOpen, Archive, Trash2, MapPin } from "lucide-react";
import type { Bien } from "./types";

function fmt(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

function OccupancyBadge({ occupees, total }: { occupees: number; total: number }) {
  if (total === 0) {
    return <span className="font-mono text-[11px] text-ink-700/60">Aucune chambre</span>;
  }
  const libres = total - occupees;
  return (
    <div className="flex items-center gap-2">
      <span className="rounded-full bg-brass-500/15 px-2.5 py-1 font-mono text-[11px] font-bold text-brass-600">
        {libres} libre{libres > 1 ? "s" : ""}
      </span>
      <span className="rounded-full bg-sage-200 px-2.5 py-1 font-mono text-[11px] font-bold text-sage-600">
        {occupees} occupée{occupees > 1 ? "s" : ""}
      </span>
    </div>
  );
}

export default function BiensTable({
  biens,
  loading,
  hasSearch,
  onView,
  onManageRooms,
  onArchive,
  onDelete,
}: {
  biens: Bien[];
  loading: boolean;
  hasSearch: boolean;
  onView: (bien: Bien) => void;
  onManageRooms: (bien: Bien) => void;
  onArchive: (bien: Bien) => void;
  onDelete: (bien: Bien) => void;
}) {
  return (
    <table className="w-full">
      <thead className="bg-stone-100">
        <tr>
          {["Bien", "Adresse", "Chambres", "Revenus attendus", "Actions"].map((h) => (
            <th
              key={h}
              className="px-8 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {loading ? (
          <tr>
            <td colSpan={5} className="px-8 py-14 text-center text-sm text-ink-700/50">
              Chargement de vos biens...
            </td>
          </tr>
        ) : biens.length === 0 ? (
          <tr>
            <td colSpan={5} className="px-8 py-14 text-center text-sm text-ink-700/60">
              {hasSearch ? "Aucun résultat pour cette recherche." : "Aucun bien enregistré pour le moment."}
            </td>
          </tr>
        ) : (
          biens.map((bien) => (
            <tr key={bien.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
              <td className="px-8 py-4">
                <div className="flex items-center gap-3">
                  {bien.photo_principale ? (
                    <img
                      src={bien.photo_principale}
                      alt={bien.nom}
                      className="h-11 w-11 shrink-0 rounded-xl border border-stone-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brass-500 text-white">
                      <Building2 className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <p className="font-medium">{bien.nom}</p>
                    <p className="text-xs text-ink-700/50">{bien.type_bien}</p>
                  </div>
                </div>
              </td>
              <td className="px-8 py-4 text-sm text-ink-700/70">
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-700/40" />
                  {[bien.adresse, bien.ville].filter(Boolean).join(", ") || "—"}
                </span>
              </td>
              <td className="px-8 py-4">
                <OccupancyBadge occupees={bien.nb_chambres - bien.nb_chambres_libres} total={bien.nb_chambres} />
              </td>
              <td className="px-8 py-4 text-sm font-medium">{fmt(bien.revenus_mensuels_attendus)}</td>
              <td className="px-8 py-4">
                <div className="flex gap-2">
                  <button
                    onClick={() => onView(bien)}
                    title="Voir"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-500 text-white transition-transform hover:scale-110 hover:bg-sage-600"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onManageRooms(bien)}
                    title="Gérer les chambres"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600"
                  >
                    <DoorOpen className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onArchive(bien)}
                    title="Archiver"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-stone-200 text-ink-700 transition-transform hover:scale-110 hover:bg-stone-300"
                  >
                    <Archive className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onDelete(bien)}
                    title="Supprimer"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-brick-500 text-white transition-transform hover:scale-110 hover:bg-brick-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
