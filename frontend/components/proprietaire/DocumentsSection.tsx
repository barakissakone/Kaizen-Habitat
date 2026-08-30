"use client";

import { useEffect, useState } from "react";
import { Upload, FileText, Trash2, Download, Eye, CheckCircle2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import DocumentViewerModal from "./DocumentViewerModal";
import type { ViewerDocument } from "./DocumentViewerModal";
import type { DocumentItem } from "./types";
import { TYPES_DOCUMENT_LOCATAIRE } from "./types";

const TYPES_DOCUMENT = TYPES_DOCUMENT_LOCATAIRE;

export default function DocumentsSection({ locataireId }: { locataireId: number }) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [typeDocument, setTypeDocument] = useState(TYPES_DOCUMENT[0]);
  const [file, setFile] = useState<File | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    load();
  }, [locataireId]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<DocumentItem[]>(`/locataires/${locataireId}/documents`);
      setDocuments(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les justificatifs.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("type_document", typeDocument);
      formData.append("fichier", file);
      await api.postForm(`/locataires/${locataireId}/documents`, formData);
      setFile(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'envoi du fichier.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc: DocumentItem) {
    try {
      await api.download(`/locataires/${locataireId}/documents/${doc.id}/telecharger`, doc.nom_fichier);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors du téléchargement.");
    }
  }

  function handleView(doc: DocumentItem) {
    setViewerIndex(documents.findIndex((d) => d.id === doc.id));
  }

  const viewerDocuments: ViewerDocument[] = documents.map((d) => ({
    id: d.id,
    label: d.type_document ?? "Document",
    name: d.nom_fichier,
    source: {
      kind: "remote",
      fetchUrl: `/locataires/${locataireId}/documents/${d.id}/telecharger?apercu=true`,
      downloadUrl: `/locataires/${locataireId}/documents/${d.id}/telecharger`,
      mimeType: d.mime_type,
    },
  }));

  async function handleDelete(doc: DocumentItem) {
    setDeletingId(doc.id);
    try {
      await api.delete(`/locataires/${locataireId}/documents/${doc.id}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div>
      {error && (
        <div className="mb-3 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2 text-xs font-medium text-brick-600">
          {error}
        </div>
      )}

      <div className="mb-4 overflow-hidden rounded-lg border border-stone-200">
        {loading ? (
          <p className="px-4 py-6 text-center text-xs text-ink-700/50">Chargement...</p>
        ) : documents.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-ink-700/60">Aucun justificatif pour le moment.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {documents.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-brass-600" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-700/50">
                      {doc.type_document ?? "Document"}
                    </p>
                    <p className="truncate text-sm font-medium">{doc.nom_fichier}</p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-700/50">
                      <span>{new Date(doc.date_upload).toLocaleDateString("fr-FR")}</span>
                      <span className="flex items-center gap-1 text-sage-600">
                        <CheckCircle2 className="h-3 w-3" /> Disponible
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    onClick={() => handleView(doc)}
                    title="Voir"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDownload(doc)}
                    title="Télécharger"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-sage-500 text-white transition-transform hover:scale-110 hover:bg-sage-600"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(doc)}
                    disabled={deletingId === doc.id}
                    title="Supprimer"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-brick-500 text-white transition-transform hover:scale-110 hover:bg-brick-600 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={handleUpload} className="flex flex-wrap items-center gap-3 rounded-lg bg-stone-50 p-4">
        <select
          value={typeDocument}
          onChange={(e) => setTypeDocument(e.target.value)}
          className="rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
        >
          {TYPES_DOCUMENT.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <input
          type="file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="flex-1 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
        />
        <button
          type="submit"
          disabled={!file || uploading}
          className="flex items-center gap-2 rounded-lg bg-brass-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
        >
          <Upload className="h-4 w-4" />
          {uploading ? "Envoi..." : "Ajouter"}
        </button>
      </form>

      {viewerIndex !== null && (
        <DocumentViewerModal
          documents={viewerDocuments}
          initialIndex={viewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}
    </div>
  );
}
