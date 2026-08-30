"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "./Modal";
import type { EcheanceLoyer, ModePaiement, Paiement } from "./types";
import { MODES_PAIEMENT } from "./types";

const inputClass =
  "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

function fmt(montant: string): string {
  return new Intl.NumberFormat("fr-FR").format(Number(montant));
}

/** Confirmation explicite avant tout enregistrement — jamais un paiement
 * silencieux (§8). Le montant est le solde exact, calculé côté backend. */
export default function MarquerPayeModal({
  echeance,
  onClose,
  onConfirme,
}: {
  echeance: EcheanceLoyer;
  onClose: () => void;
  onConfirme: (paiement: Paiement) => void;
}) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState<ModePaiement>("Virement");
  const [commentaire, setCommentaire] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function confirmer() {
    setLoading(true);
    setError("");
    try {
      const paiement = await api.post<Paiement>(`/proprietaires/moi/loyers/${echeance.id}/marquer-paye`, {
        date_paiement: date,
        mode_paiement: mode,
        commentaire: commentaire || null,
      });
      onConfirme(paiement);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'enregistrement du paiement.");
    } finally {
      setLoading(false);
    }
  }

  const periodeLabel = new Date(echeance.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  return (
    <Modal title="Confirmer le paiement" onClose={onClose}>
      {error && (
        <div className="mb-4 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
          {error}
        </div>
      )}

      <div className="mb-5 rounded-lg bg-stone-50 p-4">
        <p className="font-medium">
          {echeance.locataire_prenom} {echeance.locataire_nom}
        </p>
        <p className="text-sm capitalize text-ink-700/60">{periodeLabel}</p>
        <p className="mt-2 font-serif text-2xl font-semibold">{fmt(echeance.montant_restant)} €</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Date</span>
          <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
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

      <label className="mt-4 block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">
          Commentaire (optionnel)
        </span>
        <input value={commentaire} onChange={(e) => setCommentaire(e.target.value)} className={inputClass} />
      </label>

      <div className="mt-6 flex justify-end gap-3">
        <button
          onClick={onClose}
          className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200"
        >
          Annuler
        </button>
        <button
          onClick={confirmer}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg bg-sage-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sage-600 disabled:opacity-60"
        >
          <CheckCircle2 className="h-4 w-4" />
          {loading ? "Confirmation..." : "Confirmer le paiement"}
        </button>
      </div>
    </Modal>
  );
}
