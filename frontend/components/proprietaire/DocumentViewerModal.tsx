"use client";

import { useEffect, useState } from "react";
import { X, ChevronLeft, ChevronRight, Download, FileWarning } from "lucide-react";
import { api, ApiError } from "@/lib/api";

export type ViewerSource =
  | { kind: "local"; file: File }
  | { kind: "remote"; fetchUrl: string; downloadUrl: string; mimeType: string | null };

export interface ViewerDocument {
  id: string | number;
  label: string;
  name: string;
  source: ViewerSource;
}

function estPrevisualisable(mime: string | null): boolean {
  return mime === "application/pdf" || (mime?.startsWith("image/") ?? false);
}

/** Visionneuse en modal au-dessus de la page courante — jamais de navigation
 * vers une autre page/onglet. Les documents déjà envoyés restent privés :
 * leur contenu passe toujours par l'API authentifiée (api.fetchBlob), jamais
 * par une URL publique. */
export default function DocumentViewerModal({
  documents,
  initialIndex = 0,
  onClose,
}: {
  documents: ViewerDocument[];
  initialIndex?: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const doc = documents[index];

  useEffect(() => {
    let cancelled = false;
    let localUrl: string | null = null;
    setLoading(true);
    setError("");
    setObjectUrl(null);

    async function load() {
      if (!doc) return;
      if (doc.source.kind === "local") {
        localUrl = URL.createObjectURL(doc.source.file);
        if (!cancelled) {
          setObjectUrl(localUrl);
          setMimeType(doc.source.file.type || null);
          setLoading(false);
        }
        return;
      }
      try {
        const blob = await api.fetchBlob(doc.source.fetchUrl);
        localUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setObjectUrl(localUrl);
          setMimeType(doc.source.mimeType ?? blob.type ?? null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : "Impossible de charger l'aperçu.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();

    return () => {
      cancelled = true;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [doc]);

  function telecharger() {
    if (!doc) return;
    if (doc.source.kind === "local") {
      const a = document.createElement("a");
      a.href = objectUrl ?? URL.createObjectURL(doc.source.file);
      a.download = doc.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else {
      api.download(doc.source.downloadUrl, doc.name).catch(() => setError("Erreur lors du téléchargement."));
    }
  }

  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ink-900/70 px-4 py-8"
      onClick={onClose}
    >
      <div
        className="flex h-full max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-wide text-ink-700/50">{doc.label}</p>
            <h3 className="truncate font-serif text-base">{doc.name}</h3>
          </div>
          <button onClick={onClose} className="shrink-0 text-ink-700/50 hover:text-ink-900" aria-label="Fermer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-auto bg-stone-100 p-4">
          {loading ? (
            <p className="text-sm text-ink-700/50">Chargement de l&apos;aperçu...</p>
          ) : error ? (
            <div className="text-center">
              <FileWarning className="mx-auto mb-3 h-10 w-10 text-brick-500" />
              <p className="text-sm font-medium text-brick-600">{error}</p>
            </div>
          ) : mimeType === "application/pdf" && objectUrl ? (
            <iframe src={objectUrl} title={doc.name} className="h-full w-full rounded-lg bg-white" />
          ) : mimeType?.startsWith("image/") && objectUrl ? (
            <img src={objectUrl} alt={doc.name} className="max-h-full max-w-full rounded-lg object-contain shadow-sm" />
          ) : (
            <div className="text-center">
              <FileWarning className="mx-auto mb-3 h-10 w-10 text-ink-700/30" />
              <p className="mb-4 text-sm font-medium text-ink-700/60">Prévisualisation indisponible</p>
              <button
                onClick={telecharger}
                className="inline-flex items-center gap-2 rounded-lg bg-brass-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brass-600"
              >
                <Download className="h-4 w-4" />
                Télécharger le document
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-stone-200 px-6 py-4">
          <span className="font-mono text-xs text-ink-700/50">
            {index + 1} / {documents.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={index === 0}
              className="flex items-center gap-1.5 rounded-lg bg-stone-100 px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-stone-200 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Précédent
            </button>
            <button
              onClick={() => setIndex((i) => Math.min(documents.length - 1, i + 1))}
              disabled={index === documents.length - 1}
              className="flex items-center gap-1.5 rounded-lg bg-stone-100 px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-stone-200 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Suivant
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {!loading && !error && (mimeType === "application/pdf" || mimeType?.startsWith("image/")) && (
            <button
              onClick={telecharger}
              className="flex items-center gap-2 rounded-lg bg-ink-900 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-800"
            >
              <Download className="h-4 w-4" />
              Télécharger
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
