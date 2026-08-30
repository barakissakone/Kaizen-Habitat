"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "./Modal";
import { TYPES_BIEN, type Bien, type TypeBien } from "./types";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">{label}</span>
      {children}
    </label>
  );
}

const inputClass =
  "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

export default function BienFormModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (bien: Bien) => void;
}) {
  const [form, setForm] = useState({
    nom: "",
    type_bien: "Appartement" as TypeBien,
    adresse: "",
    ville: "",
    code_postal: "",
    equipements: "",
    description: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const bien = await api.post<Bien>("/biens", form);
      onCreated(bien);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la création du bien.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Nouveau bien" onClose={onClose}>
      <form onSubmit={handleSubmit} className="grid gap-4">
        {error && (
          <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}
        <Field label="Nom">
          <input
            required
            value={form.nom}
            onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
            className={inputClass}
          />
        </Field>
        <Field label="Type de bien">
          <select
            value={form.type_bien}
            onChange={(e) => setForm((f) => ({ ...f, type_bien: e.target.value as TypeBien }))}
            className={inputClass}
          >
            {TYPES_BIEN.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Adresse">
          <input
            value={form.adresse}
            onChange={(e) => setForm((f) => ({ ...f, adresse: e.target.value }))}
            className={inputClass}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Ville">
            <input
              value={form.ville}
              onChange={(e) => setForm((f) => ({ ...f, ville: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Code postal">
            <input
              value={form.code_postal}
              onChange={(e) => setForm((f) => ({ ...f, code_postal: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label="Équipements">
          <input
            value={form.equipements}
            onChange={(e) => setForm((f) => ({ ...f, equipements: e.target.value }))}
            className={inputClass}
          />
        </Field>
        <Field label="Description">
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className={inputClass}
          />
        </Field>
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
            <Plus className="h-4 w-4" />
            {loading ? "Création..." : "Créer le bien"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
