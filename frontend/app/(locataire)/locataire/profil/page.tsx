"use client";

import { useEffect, useState } from "react";
import { Mail, Phone, User, Building2, DoorClosed, Info } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { MonProfil } from "@/components/proprietaire/types";

export default function MonProfilPage() {
  const [profil, setProfil] = useState<MonProfil | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<MonProfil>("/locataires/moi/profil")
      .then(setProfil)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Impossible de charger votre profil."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <header className="sticky top-0 z-10 bg-white px-10 py-6 shadow-sm">
        <h1 className="text-2xl font-medium">Mon profil</h1>
        <p className="text-sm text-ink-700/60">Vos informations telles qu&apos;enregistrées par votre propriétaire</p>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl bg-white p-10 text-center text-sm text-ink-700/50 shadow-sm">Chargement...</div>
        ) : profil ? (
          <>
            <div className="mb-6 overflow-hidden rounded-2xl bg-white shadow-sm">
              <div className="grid grid-cols-1 divide-y divide-stone-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                <Champ icon={User} label="Nom complet" value={`${profil.prenom} ${profil.nom}`} />
                <Champ icon={Mail} label="Email" value={profil.email} />
                <Champ icon={Phone} label="Téléphone" value={profil.telephone ?? "Non renseigné"} />
                <Champ icon={Building2} label="Bien" value={profil.bien_nom} />
                <Champ icon={DoorClosed} label="Chambre" value={profil.chambre_numero} />
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-stone-100 p-5 text-sm text-ink-700/70">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-700/50" />
              <p>
                Ces informations sont gérées par votre propriétaire. Pour signaler une erreur ou demander une mise à
                jour (téléphone, etc.), contactez-le directement.
              </p>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function Champ({ icon: Icon, label, value }: { icon: typeof User; label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 p-6">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brass-500 text-white">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-wide text-ink-700/50">{label}</p>
        <p className="truncate font-medium">{value}</p>
      </div>
    </div>
  );
}
