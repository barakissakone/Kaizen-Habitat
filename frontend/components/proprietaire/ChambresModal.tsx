"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, DoorOpen } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { RoomStatusBadge } from "@/components/kaizen/room-status-badge";
import Modal from "./Modal";
import ConfirmDeleteModal from "./ConfirmDeleteModal";
import StatutEcheanceBadge from "./StatutEcheanceBadge";
import { STATUTS_CHAMBRE, type Bien, type Chambre, type StatutChambre } from "./types";

const inputClass =
  "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

export default function ChambresModal({
  bien,
  onClose,
  onChanged,
}: {
  bien: Bien;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [chambres, setChambres] = useState<Chambre[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);

  const [form, setForm] = useState({ numero: "", loyer_mensuel: "", statut: "Libre" as StatutChambre });
  const [addLoading, setAddLoading] = useState(false);
  const [deleting, setDeleting] = useState<Chambre | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<Chambre[]>(`/biens/${bien.id}/chambres`);
      setChambres(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les chambres.");
    } finally {
      setLoading(false);
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setAddLoading(true);
    setError("");
    try {
      await api.post(`/biens/${bien.id}/chambres`, {
        numero: form.numero,
        loyer_mensuel: Number(form.loyer_mensuel) || 0,
        statut: form.statut,
      });
      setForm({ numero: "", loyer_mensuel: "", statut: "Libre" });
      setDirty(true);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'ajout de la chambre.");
    } finally {
      setAddLoading(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/biens/${bien.id}/chambres/${deleting.id}`);
      setDeleting(null);
      setDirty(true);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
    } finally {
      setDeleteLoading(false);
    }
  }

  function handleClose() {
    if (dirty) onChanged();
    onClose();
  }

  return (
    <Modal title={`Chambres — ${bien.nom}`} onClose={handleClose} maxWidth="max-w-3xl">
      {error && (
        <div className="mb-4 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
          {error}
        </div>
      )}

      <div className="mb-6 max-h-80 overflow-y-auto rounded-lg border border-stone-200">
        <table className="w-full">
          <thead className="bg-stone-100">
            <tr>
              {["Numéro", "Loyer", "Charges", "Statut", "Locataire", "Entrée", "Paiement", ""].map((h) => (
                <th
                  key={h}
                  className="px-4 py-2.5 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-ink-700/50">
                  Chargement...
                </td>
              </tr>
            ) : chambres.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-ink-700/60">
                  Aucune chambre pour ce bien.
                </td>
              </tr>
            ) : (
              chambres.map((ch) => (
                <tr key={ch.id} className="border-t border-stone-100 hover:bg-stone-50">
                  <td className="px-4 py-2.5 text-sm font-medium">{ch.numero}</td>
                  <td className="px-4 py-2.5 text-sm text-ink-700/70">
                    {new Intl.NumberFormat("fr-FR").format(Number(ch.loyer_mensuel))} €
                  </td>
                  <td className="px-4 py-2.5 text-sm text-ink-700/70">
                    {new Intl.NumberFormat("fr-FR").format(Number(ch.charges))} €
                  </td>
                  <td className="px-4 py-2.5">
                    <RoomStatusBadge statut={ch.statut} />
                  </td>
                  <td className="px-4 py-2.5 text-sm text-ink-700/70">
                    {ch.locataire_prenom ? `${ch.locataire_prenom} ${ch.locataire_nom}` : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-sm text-ink-700/70">
                    {ch.locataire_date_entree ? new Date(ch.locataire_date_entree).toLocaleDateString("fr-FR") : "—"}
                  </td>
                  <td className="px-4 py-2.5">
                    {ch.statut_paiement_actuel ? <StatutEcheanceBadge statut={ch.statut_paiement_actuel} /> : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      onClick={() => setDeleting(ch)}
                      title="Supprimer"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-brick-500/10 text-brick-600 transition-transform hover:scale-110 hover:bg-brick-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleAdd} className="rounded-lg bg-stone-50 p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-900">
          <DoorOpen className="h-4 w-4 text-brass-600" />
          Ajouter une chambre
        </div>
        <div className="grid grid-cols-3 gap-3">
          <input
            required
            placeholder="Numéro"
            value={form.numero}
            onChange={(e) => setForm((f) => ({ ...f, numero: e.target.value }))}
            className={inputClass}
          />
          <input
            required
            type="number"
            min="0"
            placeholder="Loyer mensuel"
            value={form.loyer_mensuel}
            onChange={(e) => setForm((f) => ({ ...f, loyer_mensuel: e.target.value }))}
            className={inputClass}
          />
          <select
            value={form.statut}
            onChange={(e) => setForm((f) => ({ ...f, statut: e.target.value as StatutChambre }))}
            className={inputClass}
          >
            {STATUTS_CHAMBRE.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={addLoading}
          className="mt-3 flex items-center gap-2 rounded-lg bg-brass-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          {addLoading ? "Ajout..." : "Ajouter"}
        </button>
      </form>

      {deleting && (
        <ConfirmDeleteModal
          itemName={`la chambre ${deleting.numero}`}
          loading={deleteLoading}
          onConfirm={confirmDelete}
          onClose={() => setDeleting(null)}
        />
      )}
    </Modal>
  );
}
