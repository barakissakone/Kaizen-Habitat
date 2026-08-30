import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  FileText,
  Home,
  LockKeyhole,
  Menu,
  MessageCircle,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

import { RoomStatusBadge } from "@/components/kaizen/room-status-badge";

const CHAMBRES_EXEMPLE = [
  {
    numero: "01",
    locataire: "J. Dupont · depuis 03/2025",
    statut: "Occupée" as const,
  },
  {
    numero: "02",
    locataire: "L. Martin · depuis 09/2025",
    statut: "Occupée" as const,
  },
  {
    numero: "03",
    locataire: "Disponible dès maintenant",
    statut: "Libre" as const,
  },
  {
    numero: "04",
    locataire: "S. Nguyen · depuis 01/2024",
    statut: "Occupée" as const,
  },
  {
    numero: "05",
    locataire: "Fin de travaux : 12/10/2026",
    statut: "En travaux" as const,
  },
];

const FONCTIONNALITES = [
  {
    icon: Building2,
    titre: "Gestion des biens",
    texte:
      "Réunissez maisons, appartements et chambres dans une vue claire et structurée.",
  },
  {
    icon: Users,
    titre: "Locataires & contrats",
    texte:
      "Conservez les profils, contrats, dates importantes et documents de chaque locataire.",
  },
  {
    icon: FileText,
    titre: "Loyers & reçus",
    texte:
      "Suivez les échéances et préparez vos reçus sans faire transiter les paiements.",
  },
  {
    icon: ShieldCheck,
    titre: "Documents sécurisés",
    texte:
      "Archivez vos baux, justificatifs et états des lieux dans un espace organisé.",
  },
];

const ETAPES = [
  {
    numero: "01",
    titre: "Votre espace est créé",
    texte:
      "L'administrateur configure votre compte et vous transmet votre code d'accès.",
  },
  {
    numero: "02",
    titre: "Vous ajoutez vos biens",
    texte:
      "Configurez vos biens, chambres, locataires et contrats en quelques minutes.",
  },
  {
    numero: "03",
    titre: "Vous pilotez sereinement",
    texte:
      "Retrouvez toutes les informations utiles depuis une interface unique.",
  },
];

const TEMOIGNAGES = [
  {
    initiales: "FK",
    nom: "Fatou K.",
    role: "Propriétaire · Abidjan",
    texte:
      "Kaizen Habitat m'aide à garder une vision claire de mes biens et de mes locataires. Tout est beaucoup mieux organisé.",
  },
  {
    initiales: "SD",
    nom: "Serge D.",
    role: "Investisseur · Dakar",
    texte:
      "La centralisation des documents et des contrats me fait gagner énormément de temps au quotidien.",
  },
  {
    initiales: "MB",
    nom: "Mariam B.",
    role: "Gestionnaire · Lomé",
    texte:
      "Une interface simple, élégante et adaptée à la réalité de la gestion immobilière.",
  },
];

function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brass-500 shadow-md transition-transform duration-300 group-hover:rotate-3 group-hover:scale-105">
        <Building2 size={21} strokeWidth={2.2} />
      </span>

      <span className="font-sans text-xl font-bold tracking-[0.08em] text-white">
        KAIZEN <span className="font-normal text-white/75">HABITAT</span>
      </span>
    </Link>
  );
}

function FeatureCard({
  icon: Icon,
  titre,
  texte,
  index,
}: {
  icon: typeof Building2;
  titre: string;
  texte: string;
  index: number;
}) {
  return (
    <article
      className="animate-fade-up group rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-2 hover:border-brass-300 hover:shadow-xl"
      style={{ animationDelay: `${index * 100}ms` }}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brass-500 text-white shadow-md shadow-brass-500/20 transition-transform duration-300 group-hover:rotate-3 group-hover:scale-105">
        <Icon size={22} />
      </div>

      <h3 className="mt-6 font-serif text-xl text-ink-900">{titre}</h3>

      <p className="mt-3 text-sm leading-relaxed text-ink-700">{texte}</p>

      <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-brass-500">
        En savoir plus
        <ArrowRight
          size={14}
          className="transition-transform group-hover:translate-x-1"
        />
      </div>
    </article>
  );
}

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-x-hidden bg-stone-50 text-ink-900">
      {/* Navigation */}
      <header className="fixed inset-x-0 top-0 z-50 bg-brass-500 shadow-lg shadow-ink-900/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 lg:px-8">
          <Logo />

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigation principale">
            <Link
              href="#accueil"
              className="rounded-lg px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              Accueil
            </Link>

            <Link
              href="#apropos"
              className="rounded-lg px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              À propos
            </Link>

            <Link
              href="#fonctionnalites"
              className="rounded-lg px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              Fonctionnalités
            </Link>

            <Link
              href="#temoignages"
              className="rounded-lg px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              Témoignages
            </Link>

            <Link
              href="#contact"
              className="rounded-lg px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              Contact
            </Link>

            <Link
              href="/connexion"
              className="ml-3 inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-brass-500 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <LockKeyhole size={16} />
              Connexion
            </Link>
          </nav>

          <button
            type="button"
            aria-label="Ouvrir le menu"
            className="rounded-lg border border-white/20 p-2 text-white lg:hidden"
          >
            <Menu size={22} />
          </button>
        </div>
      </header>

      {/* Hero */}
      <section
        id="accueil"
        className="relative flex min-h-[720px] items-center overflow-hidden bg-ink-900 pt-24 text-white"
      >
        <div
          className="animate-ken-burns absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=2200&q=85')",
          }}
        />

        <div className="absolute inset-0 bg-gradient-to-r from-ink-900/95 via-ink-900/75 to-brass-500/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900/70 via-transparent to-ink-900/20" />

        <div className="relative mx-auto w-full max-w-7xl px-6 py-24 lg:px-8">
          <div className="max-w-3xl">
            <div className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-white backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-gold-500" />
              Gestion immobilière moderne
            </div>

            <h1
              className="animate-fade-up mt-7 max-w-3xl font-serif text-5xl leading-[1.08] text-white md:text-7xl"
              style={{ animationDelay: "100ms" }}
            >
              Pilotez vos biens avec{" "}
              <span className="italic text-gold-500">excellence</span> et
              simplicité.
            </h1>

            <p
              className="animate-fade-up mt-7 max-w-2xl text-base leading-relaxed text-stone-100 md:text-lg"
              style={{ animationDelay: "200ms" }}
            >
              Kaizen Habitat centralise vos biens, chambres, locataires, contrats,
              loyers, reçus et documents dans une interface claire et
              professionnelle.
            </p>

            <div
              className="animate-fade-up mt-9 flex flex-wrap gap-4"
              style={{ animationDelay: "300ms" }}
            >
              <Link
                href="/activation"
                className="inline-flex items-center gap-3 rounded-lg bg-white px-6 py-3.5 font-bold text-brass-500 shadow-xl transition-all duration-300 hover:-translate-y-1 hover:bg-stone-50"
              >
                Activer mon espace
                <ArrowRight size={18} />
              </Link>

              <Link
                href="#fonctionnalites"
                className="inline-flex items-center gap-3 rounded-lg border-2 border-white px-6 py-3.5 font-bold text-white transition-all duration-300 hover:-translate-y-1 hover:bg-white hover:text-brass-500"
              >
                Découvrir nos fonctionnalités
              </Link>
            </div>
          </div>

          <div className="absolute bottom-7 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-xs text-white/75 md:flex">
            <span>Découvrir</span>
            <ArrowDown size={17} className="animate-scroll-indicator" />
          </div>
        </div>
      </section>

      {/* Statistiques */}
      <section className="bg-brass-500 py-10 text-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-6 md:grid-cols-4 lg:px-8">
          <div className="text-center">
            <Users className="mx-auto mb-3 text-gold-500" size={27} />
            <p className="font-serif text-4xl">500+</p>
            <p className="mt-1 text-sm text-white/80">Clients accompagnés</p>
          </div>

          <div className="text-center">
            <Building2 className="mx-auto mb-3 text-gold-500" size={27} />
            <p className="font-serif text-4xl">1 200+</p>
            <p className="mt-1 text-sm text-white/80">Biens gérés</p>
          </div>

          <div className="text-center">
            <ClipboardList className="mx-auto mb-3 text-gold-500" size={27} />
            <p className="font-serif text-4xl">350+</p>
            <p className="mt-1 text-sm text-white/80">Dossiers suivis</p>
          </div>

          <div className="text-center">
            <BarChart3 className="mx-auto mb-3 text-gold-500" size={27} />
            <p className="font-serif text-4xl">98%</p>
            <p className="mt-1 text-sm text-white/80">De satisfaction</p>
          </div>
        </div>
      </section>

      {/* À propos */}
      <section id="apropos" className="py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-6 lg:grid-cols-2 lg:px-8">
          <div className="relative">
            <div
              className="min-h-[430px] rounded-3xl bg-cover bg-center shadow-2xl"
              style={{
                backgroundImage:
                  "url('https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=85')",
              }}
            />

            <div className="absolute -bottom-7 -right-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:-right-7">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-brass-500">
                Gestion simplifiée
              </p>
              <p className="mt-2 font-serif text-2xl text-ink-900">
                Tout au même endroit
              </p>
            </div>
          </div>

          <div>
            <p className="inline-flex rounded-md bg-brass-500/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-brass-500">
              À propos de Kaizen Habitat
            </p>

            <h2 className="mt-5 font-serif text-4xl leading-tight md:text-5xl">
              Une plateforme pensée pour l'immobilier d'aujourd'hui.
            </h2>

            <p className="mt-6 leading-relaxed text-ink-700">
              Kaizen Habitat vous aide à structurer votre gestion immobilière et à
              garder une vision claire de votre patrimoine.
            </p>

            <p className="mt-4 leading-relaxed text-ink-700">
              De la gestion des chambres au suivi des contrats, chaque
              information importante reste accessible depuis un espace unique.
            </p>

            <div className="mt-8 space-y-4">
              {[
                "Une interface claire et accessible",
                "Des informations centralisées",
                "Un suivi locatif plus professionnel",
              ].map((point) => (
                <div key={point} className="flex items-center gap-3">
                  <CheckCircle2 className="shrink-0 text-sage-600" size={20} />
                  <span className="text-sm font-medium text-ink-900">
                    {point}
                  </span>
                </div>
              ))}
            </div>

            <Link href="#contact" className="btn-brass mt-9">
              <MessageCircle size={17} />
              Parler à un expert
            </Link>
          </div>
        </div>
      </section>

      {/* Fonctionnalités */}
      <section id="fonctionnalites" className="bg-stone-100 py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brass-500">
              Nos fonctionnalités
            </p>

            <h2 className="mt-4 font-serif text-4xl leading-tight md:text-5xl">
              Tout pour gérer vos biens avec sérénité.
            </h2>

            <p className="mt-5 leading-relaxed text-ink-700">
              Des outils simples pour structurer votre activité et gagner du
              temps au quotidien.
            </p>
          </div>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FONCTIONNALITES.map((fonctionnalite, index) => (
              <FeatureCard
                key={fonctionnalite.titre}
                {...fonctionnalite}
                index={index}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Aperçu du bien */}
      <section className="py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brass-500">
              Votre tableau de bord
            </p>

            <h2 className="mt-4 font-serif text-4xl leading-tight md:text-5xl">
              Une vision claire de chaque bien.
            </h2>

            <p className="mt-6 leading-relaxed text-ink-700">
              Visualisez rapidement l'occupation de vos chambres, les
              disponibilités et les informations importantes de chaque bien.
            </p>

            <div className="mt-8 space-y-4">
              <div className="flex gap-3">
                <CheckCircle2 className="mt-0.5 shrink-0 text-sage-600" size={20} />
                <p className="text-sm text-ink-700">
                  Suivi des chambres disponibles et occupées.
                </p>
              </div>

              <div className="flex gap-3">
                <CheckCircle2 className="mt-0.5 shrink-0 text-sage-600" size={20} />
                <p className="text-sm text-ink-700">
                  Informations locataires accessibles rapidement.
                </p>
              </div>

              <div className="flex gap-3">
                <CheckCircle2 className="mt-0.5 shrink-0 text-sage-600" size={20} />
                <p className="text-sm text-ink-700">
                  Historique et documents conservés au même endroit.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xl md:p-7">
            <div className="mb-5 flex items-end justify-between border-b border-dashed border-stone-200 pb-5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-brass-500">
                  Aperçu du bien
                </p>
                <h3 className="mt-1 font-serif text-2xl">Maison Lille</h3>
              </div>

              <span className="font-mono text-[10px] text-ink-700/60">
                BIEN-2026-0014
              </span>
            </div>

            <div className="mb-5 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-stone-100 p-3">
                <p className="text-xs text-ink-700">Chambres</p>
                <p className="mt-1 font-serif text-2xl">05</p>
              </div>

              <div className="rounded-xl bg-sage-200/50 p-3">
                <p className="text-xs text-sage-600">Occupées</p>
                <p className="mt-1 font-serif text-2xl text-sage-600">04</p>
              </div>

              <div className="rounded-xl bg-brass-500/10 p-3">
                <p className="text-xs text-brass-500">Disponible</p>
                <p className="mt-1 font-serif text-2xl text-brass-500">01</p>
              </div>
            </div>

            <div className="space-y-1">
              {CHAMBRES_EXEMPLE.map((chambre) => (
                <div
                  key={chambre.numero}
                  className="grid grid-cols-[36px_1fr_auto] items-center gap-3 rounded-xl px-2 py-3 transition hover:bg-stone-50"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 font-mono text-xs text-ink-700">
                    {chambre.numero}
                  </span>

                  <div>
                    <p className="text-sm font-semibold">
                      Chambre {chambre.numero}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-ink-700/60">
                      {chambre.locataire}
                    </p>
                  </div>

                  <RoomStatusBadge statut={chambre.statut} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Comment ça marche */}
      <section id="fonctionnement" className="bg-ink-900 py-24 text-white">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-gold-500">
              Mise en route
            </p>

            <h2 className="mt-4 font-serif text-4xl md:text-5xl">
              Commencez en trois étapes.
            </h2>
          </div>

          <div className="relative mt-16 grid gap-10 md:grid-cols-3">
            <div className="absolute left-[17%] right-[17%] top-7 hidden h-px bg-white/20 md:block" />

            {ETAPES.map((etape) => (
              <div key={etape.numero} className="relative text-center">
                <span className="relative z-10 inline-flex h-14 w-14 items-center justify-center rounded-full border-4 border-ink-900 bg-gold-500 font-serif text-lg font-bold text-ink-900">
                  {etape.numero}
                </span>

                <h3 className="mt-6 font-serif text-xl">{etape.titre}</h3>

                <p className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-stone-300">
                  {etape.texte}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Témoignages */}
      <section id="temoignages" className="bg-brass-500/10 py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brass-500">
              Témoignages
            </p>

            <h2 className="mt-4 font-serif text-4xl md:text-5xl">
              Ils nous font confiance.
            </h2>
          </div>

          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {TEMOIGNAGES.map((temoignage) => (
              <article
                key={temoignage.nom}
                className="rounded-2xl border border-stone-200 bg-white p-7 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="flex gap-1 text-gold-500" aria-label="5 étoiles">
                  {"★★★★★".split("").map((star, index) => (
                    <span key={`${star}-${index}`}>{star}</span>
                  ))}
                </div>

                <p className="mt-5 text-sm italic leading-relaxed text-ink-700">
                  “{temoignage.texte}”
                </p>

                <div className="mt-6 flex items-center gap-3 border-t border-stone-100 pt-5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-brass-500 font-semibold text-white">
                    {temoignage.initiales}
                  </div>

                  <div>
                    <p className="text-sm font-bold">{temoignage.nom}</p>
                    <p className="text-xs text-ink-700/70">{temoignage.role}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section id="contact" className="px-6 py-24">
        <div className="mx-auto max-w-5xl rounded-3xl bg-ink-900 px-7 py-16 text-center text-white shadow-2xl md:px-16">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-gold-500">
            Votre espace propriétaire
          </p>

          <h2 className="mx-auto mt-5 max-w-2xl font-serif text-4xl leading-tight md:text-5xl">
            Prêt à simplifier la gestion de vos biens ?
          </h2>

          <p className="mx-auto mt-5 max-w-xl leading-relaxed text-stone-300">
            Demandez votre code d'accès et retrouvez vos biens, contrats et
            documents dans un espace unique.
          </p>

          <Link
            href="/activation"
            className="mt-9 inline-flex items-center gap-3 rounded-lg bg-brass-500 px-7 py-3.5 font-bold text-white transition-all duration-300 hover:-translate-y-1 hover:bg-brass-600 hover:shadow-lg"
          >
            Demander mon code d'accès
            <ArrowRight size={18} />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-brass-500 py-12 text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-6 md:grid-cols-4 lg:px-8">
          <div className="md:col-span-2">
            <Logo />

            <p className="mt-5 max-w-md text-sm leading-relaxed text-white/80">
              Kaizen Habitat vous accompagne dans une gestion immobilière plus
              simple, plus claire et plus professionnelle.
            </p>
          </div>

          <div>
            <h3 className="font-semibold">Navigation</h3>

            <div className="mt-4 flex flex-col gap-3 text-sm text-white/80">
              <Link href="#accueil" className="transition hover:text-white">
                Accueil
              </Link>
              <Link href="#apropos" className="transition hover:text-white">
                À propos
              </Link>
              <Link
                href="#fonctionnalites"
                className="transition hover:text-white"
              >
                Fonctionnalités
              </Link>
              <Link
                href="#temoignages"
                className="transition hover:text-white"
              >
                Témoignages
              </Link>
            </div>
          </div>

          <div>
            <h3 className="font-semibold">Accès</h3>

            <div className="mt-4 flex flex-col gap-3 text-sm text-white/80">
              <Link href="/connexion" className="transition hover:text-white">
                Se connecter
              </Link>
              <Link href="/activation" className="transition hover:text-white">
                Activer mon espace
              </Link>
              <Link href="#contact" className="transition hover:text-white">
                Nous contacter
              </Link>
            </div>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-7xl border-t border-white/20 px-6 pt-6 text-xs text-white/70 lg:px-8">
          © 2026 Kaizen Habitat — Gestion locative.
        </div>
      </footer>
    </main>
  );
}