"use client";

import { useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";

export default function MotDePasseOubliePage() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const form = new FormData(e.currentTarget);
    try {
      await api.post("/auth/mot-de-passe-oublie", { email: form.get("email") });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-paper rounded-2xl shadow-2xl p-9">
        <h1 className="text-2xl font-medium text-center mb-1">Mot de passe oublié</h1>
        <p className="text-sm text-ink-700/60 text-center mb-6">
          Vous recevrez un lien de réinitialisation valable 30 minutes.
        </p>

        {error && (
          <div className="mb-4 rounded-lg bg-brick-200 text-brick-600 px-4 py-3 text-sm font-medium">{error}</div>
        )}
        {success ? (
          <div className="rounded-lg bg-sage-200 text-sage-600 px-4 py-3 text-sm font-medium text-center">
            📩 Si un compte existe avec cette adresse, un lien vient d&apos;être envoyé.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <input name="email" type="email" placeholder="Votre adresse e-mail" required className="input" />
            <button disabled={loading} className="btn-primary">Envoyer le lien</button>
          </form>
        )}

        <p className="text-center text-xs text-ink-700/60 mt-5">
          <Link href="/connexion" className="text-brass-600 font-semibold">Retour à la connexion</Link>
        </p>
      </div>
    </div>
  );
}
