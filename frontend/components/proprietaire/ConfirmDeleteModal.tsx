"use client";

import { X, Archive, AlertTriangle } from "lucide-react";

const VARIANTS = {
  delete: {
    icon: AlertTriangle,
    iconWrap: "bg-brick-200/60 text-brick-600",
    confirmClass: "bg-brick-500 hover:bg-brick-600",
    defaultTitle: "Confirmer la suppression",
    confirmLabel: "Supprimer",
    confirmLabelLoading: "Suppression...",
    defaultMessage: "Cette action est irréversible.",
  },
  archive: {
    icon: Archive,
    iconWrap: "bg-stone-200 text-ink-700",
    confirmClass: "bg-brass-500 hover:bg-brass-600",
    defaultTitle: "Confirmer l'archivage",
    confirmLabel: "Archiver",
    confirmLabelLoading: "Archivage...",
    defaultMessage: "Cette action est réversible et n'efface aucune donnée.",
  },
} as const;

export default function ConfirmDeleteModal({
  title,
  message,
  warning,
  itemName,
  loading = false,
  variant = "delete",
  onConfirm,
  onClose,
}: {
  title?: string;
  message?: string;
  /** Avertissement supplémentaire mis en avant (ex. perte de données pour une suppression). */
  warning?: string;
  itemName: string;
  loading?: boolean;
  variant?: "delete" | "archive";
  onConfirm: () => void;
  onClose: () => void;
}) {
  const v = VARIANTS[variant];
  const Icon = v.icon;
  const action = variant === "archive" ? "archiver" : "supprimer";

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink-900/50 px-4 py-16"
      onClick={onClose}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-stone-200 px-7 py-5">
          <h3 className="flex items-center gap-2.5 font-serif text-lg">
            <span className={`flex h-8 w-8 items-center justify-center rounded-full ${v.iconWrap}`}>
              <Icon className="h-4 w-4" />
            </span>
            {title ?? v.defaultTitle}
          </h3>
          <button onClick={onClose} className="text-ink-700/50 hover:text-ink-900" aria-label="Fermer">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-7 py-6">
          <p className="text-sm text-ink-700/70">
            Voulez-vous vraiment {action} <strong>{itemName}</strong> ?{" "}
            {message ?? v.defaultMessage}
          </p>
          {variant === "delete" && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-3 text-sm text-brick-600">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{warning ?? "Cette action peut entraîner une perte de données définitive."}</span>
            </div>
          )}
          <div className="mt-6 flex justify-end gap-3">
            <button
              onClick={onClose}
              className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200"
            >
              Annuler
            </button>
            <button
              onClick={onConfirm}
              disabled={loading}
              className={`rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${v.confirmClass}`}
            >
              {loading ? v.confirmLabelLoading : v.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
