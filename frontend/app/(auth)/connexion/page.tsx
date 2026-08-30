"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { User, UserCog, ShieldCheck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { saveSession, homePathForRole, type Role } from "@/lib/auth";

const ROLE_CARDS: { key: Role; icon: typeof User; title: string; subtitle: string }[] = [
  { key: "locataire", icon: User, title: "Locataire", subtitle: "Connexion à votre espace" },
  { key: "proprietaire", icon: UserCog, title: "Propriétaire", subtitle: "Connexion à votre espace" },
  { key: "admin", icon: ShieldCheck, title: "Administrateur", subtitle: "Accès réservé à l'équipe Kaizen Habitat" },
];

export default function ConnexionPage() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("locataire");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const form = new FormData(e.currentTarget);
    try {
      const data = await api.post<{ access_token: string; role: Role; nom: string; prenom: string }>(
        "/auth/login",
        { email: form.get("email"), password: form.get("password"), role_attendu: role }
      );
      saveSession({ token: data.access_token, role: data.role, nom: data.nom, prenom: data.prenom });
      router.push(homePathForRole(data.role));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-xl bg-paper rounded-2xl shadow-2xl overflow-hidden">
        <div className="pt-9 px-10 text-center">
          <h1 className="text-2xl font-medium">Kaizen Habitat</h1>
          <p className="text-sm text-ink-700/60 mb-6">Connectez-vous à votre espace</p>
        </div>

        <div className="flex gap-3 px-10 pb-7 flex-wrap">
          {ROLE_CARDS.map(({ key, icon: Icon, title, subtitle }) => (
            <button
              key={key}
              onClick={() => setRole(key)}
              className={`flex-1 min-w-[150px] rounded-xl border-2 p-4 text-center transition-colors ${
                role === key ? "bg-ink-900 border-ink-900 text-white" : "bg-stone-50 border-stone-200 hover:border-brass-500"
              }`}
            >
              <Icon className={`mx-auto mb-2 h-5 w-5 ${role === key ? "text-white" : "text-brass-600"}`} />
              <h3 className="font-serif text-sm">{title}</h3>
              <p className={`text-[10.5px] leading-tight mt-1 ${role === key ? "text-white/60" : "text-stone-300"}`}>
                {subtitle}
              </p>
            </button>
          ))}
        </div>

        {error && (
          <div className="mx-10 mb-4 rounded-lg bg-brick-200 text-brick-600 px-4 py-3 text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="px-10 pb-10 max-w-md mx-auto flex flex-col gap-3">
          <input name="email" type="email" placeholder="Adresse e-mail" required className="input" />
          <input name="password" type="password" placeholder="Mot de passe" required className="input" />
          <div className="flex items-center justify-between mt-1">
            <Link href="/mot-de-passe-oublie" className="text-brass-600 text-sm font-semibold">
              Mot de passe oublié ?
            </Link>
            <button disabled={loading} className="btn-primary w-auto px-6">Se connecter</button>
          </div>
          {role !== "admin" && (
            <p className="text-center text-xs text-ink-700/60 mt-2">
              Première connexion avec un code d&apos;invitation ?{" "}
              <Link href="/activation" className="text-brass-600 font-semibold">
                Activer mon compte
              </Link>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
