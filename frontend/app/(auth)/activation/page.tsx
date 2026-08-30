"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";

export default function ActivationPage() {
  return (
    <Suspense>
      <ActivationForm />
    </Suspense>
  );
}

function ActivationForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const codePrerempli = searchParams.get("code") ?? "";
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const form = new FormData(e.currentTarget);
    try {
      await api.post("/auth/activation", {
        code: form.get("code"),
        nom: form.get("nom"),
        prenom: form.get("prenom"),
        email: form.get("email"),
        password: form.get("password"),
        confirm_password: form.get("confirm_password"),
      });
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
        <h1 className="text-2xl font-medium text-center mb-1">Première connexion</h1>
        <p className="text-sm text-ink-700/60 text-center mb-6">
          Propriétaire ou locataire, activez votre compte avec le code reçu par e-mail.
        </p>

        {error && (
          <div className="mb-4 rounded-lg bg-brick-200 text-brick-600 px-4 py-3 text-sm font-medium">{error}</div>
        )}
        {success && (
          <div className="mb-4 rounded-lg bg-sage-200 text-sage-600 px-4 py-3 text-sm font-medium">
            ✅ Compte activé. Redirection vers la connexion…
          </div>
        )}

        {!success && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <p className="text-xs bg-stone-50 rounded-lg p-3 text-ink-700/70">
              Le code vous a été transmis par e-mail lors de votre invitation (par l&apos;administrateur si vous
              êtes propriétaire, par votre propriétaire si vous êtes locataire).
            </p>
            <input
              name="code"
              placeholder="Code d'activation"
              defaultValue={codePrerempli}
              required
              className="input"
            />
            <input name="nom" placeholder="Nom" required className="input" />
            <input name="prenom" placeholder="Prénom" required className="input" />
            <input name="email" type="email" placeholder="Adresse e-mail" required className="input" />
            <input name="password" type="password" placeholder="Créer un mot de passe" required className="input" />
            <input name="confirm_password" type="password" placeholder="Confirmer le mot de passe" required className="input" />
            <button disabled={loading} className="btn-primary mt-1">Activer mon compte</button>
          </form>
        )}
      </div>
    </div>
  );
}
