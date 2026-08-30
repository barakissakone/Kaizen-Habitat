export type TypeBien = "Maison" | "Appartement" | "Immeuble" | "Résidence" | "Logement individuel";

export const TYPES_BIEN: TypeBien[] = ["Maison", "Appartement", "Immeuble", "Résidence", "Logement individuel"];

export interface Bien {
  id: number;
  nom: string;
  type_bien: TypeBien;
  adresse: string | null;
  ville: string | null;
  code_postal: string | null;
  description: string | null;
  equipements: string | null;
  photo_principale: string | null;
  date_creation: string;
  nb_chambres: number;
  nb_chambres_libres: number;
  revenus_mensuels_attendus: string;
}

export type StatutChambre = "Libre" | "Occupée" | "En travaux" | "Indisponible";

export const STATUTS_CHAMBRE: StatutChambre[] = ["Libre", "Occupée", "En travaux", "Indisponible"];

export interface Chambre {
  id: number;
  bien_id: number;
  numero: string;
  nom: string | null;
  description: string | null;
  // Sérialisés en chaîne côté API (Decimal FastAPI) pour préserver la précision.
  loyer_mensuel: string;
  caution: string;
  charges: string;
  echeance_jour_du_mois: number;
  statut: StatutChambre;
  date_disponibilite: string | null;
  date_creation: string;
  locataire_nom: string | null;
  locataire_prenom: string | null;
  locataire_date_entree: string | null;
  statut_paiement_actuel: StatutEcheance | null;
}

export type StatutCompte = "PENDING" | "ACTIVE" | "INVITATION_EXPIRED";

export interface LocataireItem {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  date_creation: string;
  bien_id: number;
  bien_nom: string;
  chambre_id: number;
  chambre_numero: string;
  loyer_mensuel: string;
  charges: string;
  caution: string;
  chambre_statut: StatutChambre;
  statut_compte: StatutCompte;

  // Dossier d'entrée locative — renseigné à l'invitation.
  date_naissance: string | null;
  lieu_naissance: string | null;
  nationalite: string | null;
  date_entree: string | null;
  date_debut_contrat: string | null;
  date_fin_contrat: string | null;
  notes: string | null;

  // Correction logique loyers/échéances : date de début de facturation
  // réellement appliquée — distincte de date_entree/date_debut_contrat.
  date_debut_loyer: string | null;
  premier_loyer_mode: "mois_suivant" | "mois_complet" | "prorata";
}

export interface DocumentItem {
  id: number;
  locataire_id: number | null;
  invitation_id: number | null;
  nom_fichier: string;
  type_document: string | null;
  mime_type: string | null;
  taille_octets: number | null;
  date_upload: string;
}

export type StatutContrat = "Brouillon" | "Généré" | "Envoyé" | "Archivé";

export interface Contrat {
  id: number;
  chambre_id: number;
  locataire_id: number;
  date_debut: string;
  montant_loyer: string;
  montant_caution: string;
  chemin_pdf: string | null;
  statut: StatutContrat;
  date_creation: string;
  date_envoi: string | null;
}

/** Refonte espace locataire §10 : contrat vu par le locataire lui-même —
 * uniquement transmis (jamais un brouillon), enrichi (bien/chambre/charges)
 * contrairement à `Contrat` (vue propriétaire, brute). */
export interface MonContrat {
  id: number;
  bien_nom: string;
  chambre_numero: string;
  date_debut: string;
  montant_loyer: string;
  montant_charges: string;
  montant_caution: string;
  statut: StatutContrat;
  date_creation: string;
  date_envoi: string | null;
}

export interface MonProfil {
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  bien_nom: string;
  chambre_numero: string;
}

// Conservés pour compatibilité (anciens appels) — préférer TYPES_DOCUMENT_LOCATAIRE.
export const TYPES_PIECE_IDENTITE = ["CNI", "Passeport", "Permis de conduire"];
export const TYPES_JUSTIFICATIF_COMPLEMENTAIRE = [
  "Contrat de travail",
  "Bulletin de salaire",
  "Justificatif de domicile",
  "Autre",
];

/** Dossier justificatif complet d'un locataire (§ formulaire Nouveau locataire). */
export const TYPES_DOCUMENT_LOCATAIRE = [
  "Pièce d'identité",
  "Passeport",
  "Justificatif de domicile",
  "Contrat de travail",
  "Bulletin de salaire",
  "Avis d'imposition",
  "Garant",
  "Autre document",
];

export type StatutEcheance = "À venir" | "Partiel" | "Payé" | "En retard";

export interface EcheanceLoyer {
  id: number;
  locataire_id: number;
  locataire_nom: string;
  locataire_prenom: string;
  chambre_id: number;
  chambre_numero: string;
  bien_nom: string;
  periode: string;
  montant_attendu: string;
  montant_paye: string;
  montant_restant: string;
  date_echeance: string;
  statut: StatutEcheance;
  paye_a_lavance: boolean;
}

export type ModePaiement = "Virement" | "Espèces" | "Chèque" | "Autre";
export const MODES_PAIEMENT: ModePaiement[] = ["Virement", "Espèces", "Chèque", "Autre"];

export interface PaiementAffectation {
  echeance_id: number;
  montant_affecte: string;
}

export interface Paiement {
  id: number;
  locataire_id: number;
  montant: string;
  date_paiement: string;
  mode_paiement: ModePaiement;
  commentaire: string | null;
  date_creation: string;
  affectations: PaiementAffectation[];
}

export type StatutEnvoi = "PENDING" | "SENT" | "FAILED";

export interface Recu {
  id: number;
  numero_unique: string;
  paiement_id: number;
  locataire_id: number;
  locataire_nom: string;
  locataire_prenom: string;
  bien_nom: string;
  chambre_numero: string;
  periode: string;
  montant_loyer: string;
  montant_charges: string;
  montant_paye: string;
  montant_restant: string;
  date_paiement: string;
  mode_paiement: string;
  statut_envoi: StatutEnvoi;
  date_generation: string;
  date_envoi: string | null;
}

export interface Notification {
  id: number;
  type: string;
  titre: string;
  message: string;
  lien: string | null;
  lu: boolean;
  date_creation: string;
}

export interface CanalPreference {
  app: boolean;
  email: boolean;
}

export interface NotificationPreferences {
  loyers: CanalPreference;
  factures: CanalPreference;
  incidents: CanalPreference;
  contrats: CanalPreference;
  locataires: CanalPreference;
}

export const CATEGORIES_INCIDENT = [
  "Fuite d'eau",
  "Problème électrique",
  "Chauffage",
  "Wi-Fi",
  "Serrure",
  "Fenêtre",
  "Mobilier",
  "Parties communes",
  "Autre",
];

export type StatutIncident = "NOUVEAU" | "PRIS_EN_CHARGE" | "EN_COURS" | "RESOLU";

export type PrioriteIncident = "Basse" | "Normale" | "Haute" | "Urgente";
export const PRIORITES_INCIDENT: PrioriteIncident[] = ["Basse", "Normale", "Haute", "Urgente"];

export interface IncidentCommentaireItem {
  id: number;
  auteur_id: number;
  auteur_nom: string;
  auteur_role: string;
  message: string;
  date_creation: string;
}

export interface EvenementItem {
  id: number;
  type: string;
  libelle: string;
  date_creation: string;
}

export type StatutIntervention = "À planifier" | "Planifiée" | "En cours" | "Terminée" | "Annulée";
export const STATUTS_INTERVENTION: StatutIntervention[] = ["À planifier", "Planifiée", "En cours", "Terminée", "Annulée"];

export interface InterventionItem {
  id: number;
  incident_id: number;
  prestataire: string;
  date_prevue: string | null;
  description: string | null;
  statut: StatutIntervention;
  date_creation: string;
  date_maj: string;
  nb_depenses: number;
}

export interface IncidentItem {
  id: number;
  categorie: string;
  priorite: PrioriteIncident;
  titre: string;
  description: string | null;
  statut: StatutIncident;
  locataire_id: number;
  locataire_nom: string;
  locataire_prenom: string;
  bien_id: number;
  bien_nom: string;
  chambre_id: number;
  chambre_numero: string;
  date_creation: string;
  date_maj: string;
  archive_le: string | null;
  nb_commentaires: number;
  nb_photos: number;
  nb_interventions: number;
}

export interface IncidentDetail extends IncidentItem {
  commentaires: IncidentCommentaireItem[];
  interventions: InterventionItem[];
  evenements: EvenementItem[];
}

export interface ActionATraiter {
  type: string;
  titre: string;
  description: string;
  lien: string;
}

export interface TableauDeBord {
  annee: number;
  mois: number;
  nb_biens: number;
  nb_chambres: number;
  nb_chambres_occupees: number;
  nb_chambres_disponibles: number;
  nb_locataires: number;
  nb_locataires_en_attente: number;
  loyers_attendus: string;
  loyers_encaisses: string;
  loyers_restants: string;
  nb_payes: number;
  nb_partiels: number;
  nb_en_retard: number;
  nb_dossiers_incomplets: number;
  nb_contrats_en_attente: number;
  nb_incidents_ouverts: number;
  nb_incidents_urgents: number;
  nb_incidents_en_cours: number;
  charges_du_mois: string;
  montant_factures_a_payer: string;
  montant_factures_en_retard: string;
  depenses_du_mois: string;
  revenu_net_estime: string;
  a_traiter: ActionATraiter[];
}

export const CATEGORIES_DEPENSE = ["Plomberie", "Électricité", "Réparation", "Entretien", "Travaux", "Autre"];

export interface DepenseItem {
  id: number;
  bien_id: number;
  bien_nom: string;
  chambre_id: number | null;
  chambre_numero: string | null;
  categorie: string;
  montant: string;
  date_depense: string;
  description: string | null;
  date_creation: string;
  nb_justificatifs: number;
  incident_id: number | null;
  incident_titre: string | null;
  intervention_id: number | null;
}

export const CATEGORIES_FACTURE = [
  "Électricité",
  "Eau",
  "Gaz",
  "Internet / Wi-Fi",
  "Assurance",
  "Taxe",
  "Nettoyage",
  "Entretien",
  "Réparation",
  "Autre",
];

export type StatutFacture = "À payer" | "Payée" | "En retard" | "Annulée";
export type FrequenceRecurrence = "Mensuelle" | "Trimestrielle" | "Annuelle";
export const FREQUENCES_RECURRENCE: FrequenceRecurrence[] = ["Mensuelle", "Trimestrielle", "Annuelle"];

export interface FactureItem {
  id: number;
  bien_id: number;
  bien_nom: string;
  chambre_id: number | null;
  chambre_numero: string | null;
  fournisseur: string;
  categorie: string;
  periode: string;
  date_facture: string | null;
  date_echeance: string;
  montant_ht: string | null;
  montant_tva: string | null;
  montant: string;
  montant_paye: string;
  montant_restant: string;
  date_paiement: string | null;
  statut: StatutFacture;
  description: string | null;
  is_recurring: boolean;
  frequence: FrequenceRecurrence | null;
  date_prochaine_echeance: string | null;
  date_creation: string;
  archive_le: string | null;
  nb_justificatifs: number;
}

export interface RentabiliteBien {
  bien_id: number;
  bien_nom: string;
  nb_chambres: number;
  nb_chambres_occupees: number;
  nb_chambres_libres: number;
  nb_chambres_indisponibles: number;
  revenus_attendus: string;
  revenus_encaisses: string;
  loyers_restants: string;
  charges: string;
  depenses: string;
  revenu_net: string;
  taux_occupation: string;
  taux_encaissement: string;
  performance_nette: string;
  montant_en_retard: string;
  nb_loyers_en_retard: number;
  charges_par_categorie: Record<string, string>;
  depenses_par_categorie: Record<string, string>;
}

export interface LoyerEnRetard {
  echeance_id: number;
  locataire_id: number;
  locataire_nom: string;
  locataire_prenom: string;
  bien_id: number;
  bien_nom: string;
  chambre_numero: string;
  montant_restant: string;
  jours_retard: number;
}

export interface RentabiliteGlobale {
  annee: number;
  mois: number;
  nb_biens: number;
  revenus_attendus: string;
  revenus_encaisses: string;
  loyers_restants: string;
  charges: string;
  depenses: string;
  revenu_net: string;
  taux_occupation: string;
  taux_encaissement: string;
  performance_nette: string;
  montant_en_retard: string;
  nb_loyers_en_retard: number;
  charges_par_categorie: Record<string, string>;
  depenses_par_categorie: Record<string, string>;
  biens: RentabiliteBien[];
  loyers_en_retard: LoyerEnRetard[];
}

export interface EvolutionPeriode {
  annee: number;
  mois: number;
  libelle: string;
  revenus_attendus: string;
  revenus: string;
  charges: string;
  depenses: string;
  net: string;
}

export type PeriodeEvolution = "6mois" | "12mois" | "annee";
