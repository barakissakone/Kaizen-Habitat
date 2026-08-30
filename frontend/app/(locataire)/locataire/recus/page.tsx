"use client";

import { useEffect, useState } from "react";
import { Eye, Download, Receipt } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import DocumentViewerModal from "@/components/proprietaire/DocumentViewerModal";
import type { ViewerDocument } from "@/components/proprietaire/DocumentViewerModal";
import StatutEnvoiBadge from "@/components/proprietaire/StatutEnvoiBadge";
import type { Recu } from "@/components/proprietaire/types";

function fmtMontant(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

export default function MesRecusPage() {
  const [recus, setRecus] = useState<Recu[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRecus(await api.get<Recu[]>("/locataires/moi/recus"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger vos reçus.");
    } finally {
      setLoading(false);
    }
  }

  const viewerDocuments: ViewerDocument[] = recus.map((r) => ({
    id: r.id,
    label: r.numero_unique,
    name: `${r.numero_unique}.pdf`,
    source: {
      kind: "remote",
      fetchUrl: `/locataires/moi/recus/${r.id}/telecharger?apercu=true`,
      downloadUrl: `/locataires/moi/recus/${r.id}/telecharger`,
      mimeType: "application/pdf",
    },
  }));

  return (
    <div>
      <header className="sticky top-0 z-10 bg-white px-10 py-6 shadow-sm">
        <h1 className="text-2xl font-medium">Mes reçus</h1>
        <p className="text-sm text-ink-700/60">Un reçu est généré automatiquement à chaque paiement enregistré par votre propriétaire</p>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {loading ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/50">Chargement de vos reçus...</p>
          ) : recus.length === 0 ? (
            <div className="px-8 py-14 text-center">
              <Receipt className="mx-auto mb-3 h-8 w-8 text-ink-700/20" />
              <p className="text-sm text-ink-700/60">Aucun reçu pour le moment.</p>
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {recus.map((r, i) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 px-8 py-5">
                  <div>
                    <p className="font-mono text-xs font-semibold text-ink-700/50">{r.numero_unique}</p>
                    <p className="font-serif text-base capitalize">
                      {new Date(r.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                    </p>
                    <p className="mt-0.5 text-sm text-ink-700/60">
                      {fmtMontant(r.montant_paye)} payé
                      {Number(r.montant_restant) > 0 && <> · {fmtMontant(r.montant_restant)} restant</>}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatutEnvoiBadge statut={r.statut_envoi} />
                    <button
                      onClick={() => setViewerIndex(i)}
                      title="Voir"
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => api.download(`/locataires/moi/recus/${r.id}/telecharger`, `${r.numero_unique}.pdf`)}
                      title="Télécharger"
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {viewerIndex !== null && (
        <DocumentViewerModal documents={viewerDocuments} initialIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </div>
  );
}
