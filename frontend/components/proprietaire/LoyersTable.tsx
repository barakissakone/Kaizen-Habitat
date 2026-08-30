"use client";

import { Wallet, CheckCircle2 } from "lucide-react";
import StatutEcheanceBadge from "./StatutEcheanceBadge";
import type { EcheanceLoyer } from "./types";

function fmt(montant: string): string {
  return new Intl.NumberFormat("fr-FR").format(Number(montant));
}

export default function LoyersTable({
  echeances,
  loading,
  onEnregistrerPaiement,
  onMarquerPaye,
}: {
  echeances: EcheanceLoyer[];
  loading: boolean;
  onEnregistrerPaiement: (echeance: EcheanceLoyer) => void;
  onMarquerPaye: (echeance: EcheanceLoyer) => void;
}) {
  return (
    <table className="w-full">
      <thead className="bg-stone-100">
        <tr>
          {["Locataire", "Chambre", "Attendu", "Payé", "Reste", "Statut", "Actions"].map((h) => (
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
            <td colSpan={7} className="px-8 py-14 text-center text-sm text-ink-700/50">
              Chargement des loyers...
            </td>
          </tr>
        ) : echeances.length === 0 ? (
          <tr>
            <td colSpan={7} className="px-8 py-14 text-center text-sm text-ink-700/60">
              Aucun locataire à suivre pour ce mois.
            </td>
          </tr>
        ) : (
          echeances.map((e) => (
            <tr key={e.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
              <td className="px-8 py-4">
                <p className="font-medium">
                  {e.locataire_prenom} {e.locataire_nom}
                </p>
                <p className="text-xs text-ink-700/50">{e.bien_nom}</p>
              </td>
              <td className="px-8 py-4 text-sm">Chambre {e.chambre_numero}</td>
              <td className="px-8 py-4 text-sm">{fmt(e.montant_attendu)} €</td>
              <td className="px-8 py-4 text-sm">{fmt(e.montant_paye)} €</td>
              <td className="px-8 py-4 text-sm font-medium">{fmt(e.montant_restant)} €</td>
              <td className="px-8 py-4">
                <StatutEcheanceBadge statut={e.statut} payeALavance={e.paye_a_lavance} />
              </td>
              <td className="px-8 py-4">
                <div className="flex gap-2">
                  <button
                    onClick={() => onEnregistrerPaiement(e)}
                    title="Enregistrer un paiement"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600"
                  >
                    <Wallet className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onMarquerPaye(e)}
                    disabled={e.statut === "Payé"}
                    title="Marquer comme payé"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-500 text-white transition-transform hover:scale-110 hover:bg-sage-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
                  >
                    <CheckCircle2 className="h-4 w-4" />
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
