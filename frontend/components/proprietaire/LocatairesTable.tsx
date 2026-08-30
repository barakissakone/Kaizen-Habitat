"use client";

import { Eye, User as UserIcon, Wallet, Archive, Trash2, Send } from "lucide-react";
import StatutCompteBadge from "./StatutCompteBadge";
import type { LocataireItem } from "./types";

export default function LocatairesTable({
  locataires,
  loading,
  hasSearch,
  onView,
  onAjouterLoyer,
  onRenvoyerInvitation,
  renvoyerLoadingId,
  onArchiver,
  onSupprimer,
}: {
  locataires: LocataireItem[];
  loading: boolean;
  hasSearch: boolean;
  onView: (locataire: LocataireItem) => void;
  onAjouterLoyer: (locataire: LocataireItem) => void;
  onRenvoyerInvitation: (locataire: LocataireItem) => void;
  renvoyerLoadingId?: number | null;
  onArchiver: (locataire: LocataireItem) => void;
  onSupprimer: (locataire: LocataireItem) => void;
}) {
  return (
    <table className="w-full">
      <thead className="bg-stone-100">
        <tr>
          {["Locataire", "Bien / Chambre", "Loyer", "Paiement (ce mois)", "Depuis", "Actions"].map((h) => (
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
            <td colSpan={6} className="px-8 py-14 text-center text-sm text-ink-700/50">
              Chargement de vos locataires...
            </td>
          </tr>
        ) : locataires.length === 0 ? (
          <tr>
            <td colSpan={6} className="px-8 py-14 text-center text-sm text-ink-700/60">
              {hasSearch ? "Aucun résultat pour cette recherche." : "Aucun locataire pour le moment."}
            </td>
          </tr>
        ) : (
          locataires.map((l) => (
            <tr key={l.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
              <td className="px-8 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brass-500 text-white">
                    <UserIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-medium">
                      {l.prenom} {l.nom}
                    </p>
                    <p className="text-xs text-ink-700/50">{l.email}</p>
                    <div className="mt-1">
                      <StatutCompteBadge statut={l.statut_compte} />
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-8 py-4 text-sm">
                {l.bien_nom} — Ch. {l.chambre_numero}
              </td>
              <td className="px-8 py-4 text-sm">
                {new Intl.NumberFormat("fr-FR").format(Number(l.loyer_mensuel))} €
              </td>
              <td className="px-8 py-4">
                <span className="rounded-full bg-stone-200 px-2.5 py-1 font-mono text-[11px] font-semibold text-ink-700/70">
                  Suivi à venir
                </span>
              </td>
              <td className="px-8 py-4 text-sm text-ink-700/70">
                {new Date(l.date_creation).toLocaleDateString("fr-FR")}
              </td>
              <td className="px-8 py-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => onView(l)}
                    title="Voir le dossier"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-500 text-white transition-transform hover:scale-110 hover:bg-sage-600"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  {l.statut_compte !== "ACTIVE" && (
                    <button
                      onClick={() => onRenvoyerInvitation(l)}
                      disabled={renvoyerLoadingId === l.id}
                      title="Renvoyer l'invitation"
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900 text-white transition-transform hover:scale-110 hover:bg-ink-800 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    onClick={() => onAjouterLoyer(l)}
                    title="Ajouter un paiement"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600"
                  >
                    <Wallet className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onArchiver(l)}
                    title="Archiver ce locataire"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-stone-200 text-ink-700 transition-transform hover:scale-110 hover:bg-stone-300"
                  >
                    <Archive className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onSupprimer(l)}
                    title="Supprimer ce locataire"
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
