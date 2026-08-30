"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, FileText, FolderOpen, Receipt } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import DocumentViewerModal from "@/components/proprietaire/DocumentViewerModal";
import type { ViewerDocument } from "@/components/proprietaire/DocumentViewerModal";
import type { DocumentItem } from "@/components/proprietaire/types";

export default function MesDocumentsPage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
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
      setDocuments(await api.get<DocumentItem[]>("/locataires/moi/documents"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger vos documents.");
    } finally {
      setLoading(false);
    }
  }

  const viewerDocuments: ViewerDocument[] = documents.map((d) => ({
    id: d.id,
    label: d.type_document ?? "Document",
    name: d.nom_fichier,
    source: {
      kind: "remote",
      fetchUrl: `/locataires/moi/documents/${d.id}/telecharger?apercu=true`,
      downloadUrl: `/locataires/moi/documents/${d.id}/telecharger`,
      mimeType: d.mime_type,
    },
  }));

  return (
    <div>
      <header className="sticky top-0 z-10 bg-white px-10 py-6 shadow-sm">
        <h1 className="text-2xl font-medium">Mes documents</h1>
        <p className="text-sm text-ink-700/60">Les justificatifs transmis par votre propriétaire ou vous-même</p>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Link
            href="/locataire/contrat"
            className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm transition-transform hover:-translate-y-0.5"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brass-500 text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif text-base">Mon contrat de bail</p>
              <p className="text-xs text-ink-700/60">Consultable dans la section Mon contrat</p>
            </div>
          </Link>
          <Link
            href="/locataire/recus"
            className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm transition-transform hover:-translate-y-0.5"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brass-500 text-white">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif text-base">Mes reçus de paiement</p>
              <p className="text-xs text-ink-700/60">Consultables dans la section Mes reçus</p>
            </div>
          </Link>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="border-b border-stone-200 px-8 py-6">
            <h2 className="font-serif text-lg">Mes justificatifs</h2>
          </div>
          {loading ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/50">Chargement...</p>
          ) : documents.length === 0 ? (
            <div className="px-8 py-14 text-center">
              <FolderOpen className="mx-auto mb-3 h-8 w-8 text-ink-700/20" />
              <p className="text-sm text-ink-700/60">Aucun document déposé pour le moment.</p>
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {documents.map((d, i) => (
                <div key={d.id} className="flex items-center justify-between gap-4 px-8 py-4">
                  <div className="min-w-0">
                    <p className="font-medium">{d.type_document ?? "Document"}</p>
                    <p className="truncate text-xs text-ink-700/50">
                      {d.nom_fichier} · {new Date(d.date_upload).toLocaleDateString("fr-FR")}
                    </p>
                  </div>
                  <button
                    onClick={() => setViewerIndex(i)}
                    title="Voir"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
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
