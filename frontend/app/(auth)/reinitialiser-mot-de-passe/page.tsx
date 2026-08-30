"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";

export default function ReinitialiserMotDePassePage() {
  return (
    <Suspense>
      <ReinitialiserMotDePasseForm />
    </Suspense>
  );
}

function ReinitialiserMotDePasseForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const form = new FormData(e.currentTarget);
    const nouveau = form.get("nouveau_password") as string;
    const confirmation = form.get("confirmation") as string;
    if (nouveau !== confirmation) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }

    setLoading(true);
    try {
      await api.post("/auth/reinitialiser-mot-de-passe", { token, nouveau_password: nouveau });
      setSuccess(true);
      setTimeout(() => router.push("/connexion"), 1800);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-paper rounded-2xl shadow-2xl p-9">
        <h1 className="text-2xl font-medium text-center mb-1">Nouveau mot de passe</h1>
        <p className="text-sm text-ink-700/60 text-center mb-6">
          Choisissez un nouveau mot de passe pour votre compte.
        </p>

        {!token && (
          <div className="mb-4 rounded-lg bg-brick-200 text-brick-600 px-4 py-3 text-sm font-medium">
            Lien invalide : aucun jeton de réinitialisation trouvé. Redemandez un lien depuis la page{" "}
            <Link href="/mot-de-passe-oublie" className="underline">
              mot de passe oublié
            </Link>
            .
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg bg-brick-200 text-brick-600 px-4 py-3 text-sm font-medium">{error}</div>
        )}

        {success ? (
          <div className="rounded-lg bg-sage-200 text-sage-600 px-4 py-3 text-sm font-medium text-center">
            ✅ Mot de passe réinitialisé. Redirection vers la connexion…
          </div>
        ) : (
          token && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <input
                name="nouveau_password"
                type="password"
                placeholder="Nouveau mot de passe"
                required
                minLength={8}
                className="input"
              />
              <input
                name="confirmation"
                type="password"
                placeholder="Confirmer le mot de passe"
                required
                minLength={8}
                className="input"
              />
              <button disabled={loading} className="btn-primary mt-1">
                {loading ? "Réinitialisation..." : "Réinitialiser le mot de passe"}
              </button>
            </form>
          )
        )}

        <p className="text-center text-xs text-ink-700/60 mt-5">
          <Link href="/connexion" className="text-brass-600 font-semibold">
            Retour à la connexion
          </Link>
        </p>
      </div>
    </div>
  );
}
