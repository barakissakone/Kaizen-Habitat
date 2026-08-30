"use client";

import { useState } from "react";
import { Wallet } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "./Modal";
import type { EcheanceLoyer, ModePaiement, Paiement } from "./types";
import { MODES_PAIEMENT } from "./types";

const inputClass =
  "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

function fmt(montant: number | string): string {
  return new Intl.NumberFormat("fr-FR").format(Number(montant));
}

export default function PaiementFormModal({
  echeance,
  onClose,
  onEnregistre,
}: {
  echeance: EcheanceLoyer;
  onClose: () => void;
  onEnregistre: (paiement: Paiement) => void;
}) {
  const [montant, setMontant] = useState(echeance.montant_restant);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState<ModePaiement>("Virement");
  const [commentaire, setCommentaire] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const paiement = await api.post<Paiement>("/proprietaires/moi/paiements", {
        locataire_id: echeance.locataire_id,
        montant: Number(montant),
        date_paiement: date,
        mode_paiement: mode,
        commentaire: commentaire || null,
        echeance_id: echeance.id,
      });
      onEnregistre(paiement);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'enregistrement du paiement.");
    } finally {
      setLoading(false);
    }
  }

  const periodeLabel = new Date(echeance.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  return (
    <Modal title="Enregistrer un paiement" onClose={onClose}>
      <form onSubmit={handleSubmit} className="grid gap-4">
        {error && (
          <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        <div className="rounded-lg bg-stone-50 p-4 text-sm">
          <p className="font-medium">
            {echeance.locataire_prenom} {echeance.locataire_nom} — {periodeLabel}
          </p>
          <p className="mt-1 text-ink-700/60">
            Montant attendu : <strong>{fmt(echeance.montant_attendu)} €</strong>
            {Number(echeance.montant_paye) > 0 && (
              <> · déjà {fmt(echeance.montant_paye)} € payés · reste {fmt(echeance.montant_restant)} €</>
            )}
          </p>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">
            Montant reçu (€)
          </span>
          <input
            required
            type="number"
            min="1"
            step="1"
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
            className={inputClass}
          />
        </label>

        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Date</span>
            <input
              required
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Mode</span>
            <select value={mode} onChange={(e) => setMode(e.target.value as ModePaiement)} className={inputClass}>
              {MODES_PAIEMENT.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">
            Commentaire (optionnel)
          </span>
          <textarea
            rows={2}
            value={commentaire}
            onChange={(e) => setCommentaire(e.target.value)}
            className={inputClass}
          />
        </label>

        <div className="mt-2 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
          >
            <Wallet className="h-4 w-4" />
            {loading ? "Enregistrement..." : "Enregistrer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
