"use client";

import { useEffect, useMemo, useState } from "react";
import { Receipt, Eye, Download, RotateCw, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import DocumentViewerModal from "@/components/proprietaire/DocumentViewerModal";
import type { ViewerDocument } from "@/components/proprietaire/DocumentViewerModal";
import StatutEnvoiBadge from "@/components/proprietaire/StatutEnvoiBadge";
import type { Recu, Bien, LocataireItem } from "@/components/proprietaire/types";

const MOIS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

function fmt(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

export default function RecusPage() {
  const [recus, setRecus] = useState<Recu[]>([]);
  const [biens, setBiens] = useState<Bien[]>([]);
  const [locataires, setLocataires] = useState<LocataireItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [renvoiEnCoursId, setRenvoiEnCoursId] = useState<number | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const [annee, setAnnee] = useState<string>("");
  const [mois, setMois] = useState<string>("");
  const [bienId, setBienId] = useState<string>("");
  const [locataireId, setLocataireId] = useState<string>("");

  useEffect(() => {
    Promise.all([
      api.get<Bien[]>("/biens").catch(() => []),
      api.get<LocataireItem[]>("/proprietaires/moi/locataires").catch(() => []),
    ]).then(([b, l]) => {
      setBiens(b);
      setLocataires(l);
    });
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annee, mois, bienId, locataireId]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (annee) params.set("annee", annee);
      if (mois) params.set("mois", mois);
      if (bienId) params.set("bien_id", bienId);
      if (locataireId) params.set("locataire_id", locataireId);
      setRecus(await api.get<Recu[]>(`/recus?${params.toString()}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les reçus.");
    } finally {
      setLoading(false);
    }
  }

  async function renvoyer(recu: Recu) {
    setRenvoiEnCoursId(recu.id);
    setError("");
    try {
      const maj = await api.post<Recu>(`/recus/${recu.id}/renvoyer`);
      setRecus((prev) => prev.map((r) => (r.id === maj.id ? maj : r)));
      setFlash(`Reçu ${maj.numero_unique} renvoyé.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors du renvoi du reçu.");
    } finally {
      setRenvoiEnCoursId(null);
    }
  }

  const annees = useMemo(() => {
    const aujourdhui = new Date().getFullYear();
    return [aujourdhui, aujourdhui - 1, aujourdhui - 2];
  }, []);

  const viewerDocuments: ViewerDocument[] = recus.map((r) => ({
    id: r.id,
    label: r.numero_unique,
    name: `${r.numero_unique}.pdf`,
    source: {
      kind: "remote",
      fetchUrl: `/recus/${r.id}/telecharger?apercu=true`,
      downloadUrl: `/recus/${r.id}/telecharger`,
      mimeType: "application/pdf",
    },
  }));

  const selectClass =
    "rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 bg-white px-10 py-6 shadow-sm">
        <h1 className="text-2xl font-medium">Reçus</h1>
        <p className="text-sm text-ink-700/60">Tous les reçus générés automatiquement à chaque paiement</p>
      </header>

      <div className="px-10 py-8">
        {flash && (
          <div className="mb-6 flex items-center justify-between rounded-lg border-l-4 border-sage-500 bg-sage-200/40 px-5 py-3 text-sm font-medium text-sage-600">
            {flash}
            <button onClick={() => setFlash("")} aria-label="Fermer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {error && (
          <div className="mb-6 flex items-center justify-between rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
            <button onClick={() => setError("")} aria-label="Fermer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-lg">Historique des reçus</h2>
              <span className="rounded-full bg-ink-900 px-3 py-1 font-mono text-[11px] text-white">
                {recus.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select value={annee} onChange={(e) => setAnnee(e.target.value)} className={selectClass}>
                <option value="">Toutes les années</option>
                {annees.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <select value={mois} onChange={(e) => setMois(e.target.value)} className={selectClass}>
                <option value="">Tous les mois</option>
                {MOIS_FR.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select value={bienId} onChange={(e) => setBienId(e.target.value)} className={selectClass}>
                <option value="">Tous les biens</option>
                {biens.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nom}
                  </option>
                ))}
              </select>
              <select value={locataireId} onChange={(e) => setLocataireId(e.target.value)} className={selectClass}>
                <option value="">Tous les locataires</option>
                {locataires.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.prenom} {l.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/50">Chargement...</p>
          ) : recus.length === 0 ? (
            <div className="px-8 py-14 text-center">
              <Receipt className="mx-auto mb-3 h-8 w-8 text-ink-700/20" />
              <p className="text-sm text-ink-700/60">Aucun reçu pour ces filtres.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="bg-stone-50">
                <tr>
                  {["N°", "Locataire", "Bien / Chambre", "Période", "Montant payé", "Statut envoi", "Actions"].map((h) => (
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
                {recus.map((r, i) => (
                  <tr key={r.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                    <td className="px-8 py-4 font-mono text-xs text-ink-700/60">{r.numero_unique}</td>
                    <td className="px-8 py-4 text-sm font-medium">
                      {r.locataire_prenom} {r.locataire_nom}
                    </td>
                    <td className="px-8 py-4 text-sm text-ink-700/70">
                      {r.bien_nom} — Ch. {r.chambre_numero}
                    </td>
                    <td className="px-8 py-4 text-sm capitalize">
                      {new Date(r.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                    </td>
                    <td className="px-8 py-4 text-sm font-medium">{fmt(r.montant_paye)}</td>
                    <td className="px-8 py-4">
                      <StatutEnvoiBadge statut={r.statut_envoi} />
                    </td>
                    <td className="px-8 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => setViewerIndex(i)}
                          title="Voir"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => api.download(`/recus/${r.id}/telecharger`, `${r.numero_unique}.pdf`)}
                          title="Télécharger"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-500 text-white transition-transform hover:scale-110 hover:bg-sage-600"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => renvoyer(r)}
                          disabled={renvoiEnCoursId === r.id}
                          title="Renvoyer par e-mail"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600 disabled:opacity-50"
                        >
                          <RotateCw className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {viewerIndex !== null && (
        <DocumentViewerModal documents={viewerDocuments} initialIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </div>
  );
}
