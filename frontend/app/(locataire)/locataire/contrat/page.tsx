"use client";

import { useEffect, useState } from "react";
import { FileText, Eye, Download, Building2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import DocumentViewerModal from "@/components/proprietaire/DocumentViewerModal";
import type { ViewerDocument } from "@/components/proprietaire/DocumentViewerModal";
import type { MonContrat } from "@/components/proprietaire/types";

function fmt(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

export default function MonContratPage() {
  const [contrats, setContrats] = useState<MonContrat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setContrats(await api.get<MonContrat[]>("/contrats/moi"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger votre contrat.");
    } finally {
      setLoading(false);
    }
  }

  const contrat = contrats[0] ?? null;
  const actif = contrat?.statut === "Envoyé";

  const viewerDocuments: ViewerDocument[] = contrat
    ? [
        {
          id: contrat.id,
          label: "Contrat de bail",
          name: `contrat-${contrat.id}.pdf`,
          source: {
            kind: "remote",
            fetchUrl: `/contrats/moi/${contrat.id}/telecharger?apercu=true`,
            downloadUrl: `/contrats/moi/${contrat.id}/telecharger`,
            mimeType: "application/pdf",
          },
        },
      ]
    : [];

  return (
    <div>
      <header className="sticky top-0 z-10 bg-white px-10 py-6 shadow-sm">
        <h1 className="text-2xl font-medium">Mon contrat</h1>
        <p className="text-sm text-ink-700/60">Votre contrat de bail</p>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {loading ? (
            <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>
          ) : !contrat ? (
            <div className="px-8 py-14 text-center">
              <FileText className="mx-auto mb-3 h-8 w-8 text-ink-700/20" />
              <p className="text-sm text-ink-700/60">Votre propriétaire n&apos;a pas encore transmis votre contrat.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-brass-500 text-white">
                    <FileText className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="font-serif text-lg">Contrat de bail</p>
                    <p className="text-sm text-ink-700/60">
                      Transmis le {contrat.date_envoi ? new Date(contrat.date_envoi).toLocaleDateString("fr-FR") : "—"}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1.5 font-mono text-xs font-semibold ${
                    actif ? "bg-sage-500 text-white" : "bg-stone-300 text-ink-900"
                  }`}
                >
                  {actif ? "🟢 Actif" : "Archivé"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-5 border-b border-stone-200 px-8 py-6 sm:grid-cols-3">
                <Champ label="Bien" value={contrat.bien_nom} icon={Building2} />
                <Champ label="Chambre" value={contrat.chambre_numero} />
                <Champ label="Date de début" value={new Date(contrat.date_debut).toLocaleDateString("fr-FR")} />
                <Champ label="Loyer" value={fmt(contrat.montant_loyer)} />
                <Champ label="Charges" value={fmt(contrat.montant_charges)} />
                <Champ label="Caution" value={fmt(contrat.montant_caution)} />
              </div>

              <div className="flex gap-3 px-8 py-6">
                <button
                  onClick={() => setViewer(true)}
                  className="flex items-center gap-2 rounded-lg bg-ink-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink-800"
                >
                  <Eye className="h-4 w-4" />
                  Consulter
                </button>
                <button
                  onClick={() => api.download(`/contrats/moi/${contrat.id}/telecharger`, `contrat-${contrat.id}.pdf`)}
                  className="flex items-center gap-2 rounded-lg bg-brass-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brass-600"
                >
                  <Download className="h-4 w-4" />
                  Télécharger
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {viewer && <DocumentViewerModal documents={viewerDocuments} onClose={() => setViewer(false)} />}
    </div>
  );
}

function Champ({ label, value, icon: Icon }: { label: string; value: string; icon?: typeof Building2 }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">
        {Icon && <Icon className="h-3 w-3" />}
        {label}
      </p>
      <p className="mt-0.5 font-medium">{value}</p>
    </div>
  );
}
