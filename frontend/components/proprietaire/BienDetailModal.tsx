"use client";

import { Building2 } from "lucide-react";
import type { Bien } from "./types";
import Modal from "./Modal";

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3 border-b border-stone-100 pb-2">
      <span className="w-32 shrink-0 font-medium text-ink-900">{label}</span>
      <span className="text-ink-700/70">{value}</span>
    </div>
  );
}

export default function BienDetailModal({ bien, onClose }: { bien: Bien; onClose: () => void }) {
  return (
    <Modal title="Détails du bien" onClose={onClose}>
      <div className="grid grid-cols-[110px_1fr] gap-5">
        {bien.photo_principale ? (
          <img
            src={bien.photo_principale}
            alt={bien.nom}
            className="h-[110px] w-[110px] rounded-xl border-2 border-stone-200 object-cover"
          />
        ) : (
          <div className="flex h-[110px] w-[110px] items-center justify-center rounded-xl bg-brass-500 text-white">
            <Building2 className="h-9 w-9" />
          </div>
        )}
        <div className="grid gap-3 text-sm">
          <DetailRow label="Nom" value={bien.nom} />
          <DetailRow label="Type" value={bien.type_bien} />
          <DetailRow label="Adresse" value={bien.adresse ?? "—"} />
          <DetailRow label="Ville" value={[bien.code_postal, bien.ville].filter(Boolean).join(" ") || "—"} />
          <DetailRow
            label="Chambres"
            value={`${bien.nb_chambres - bien.nb_chambres_libres} occupée(s) / ${bien.nb_chambres} au total`}
          />
          <DetailRow label="Équipements" value={bien.equipements ?? "—"} />
          <DetailRow label="Description" value={bien.description ?? "—"} />
        </div>
      </div>
    </Modal>
  );
}
