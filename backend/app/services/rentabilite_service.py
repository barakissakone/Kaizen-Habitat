"""Refonte espace propriétaire — Rentabilité & pilotage financier.

RÈGLE (§1 du cahier des charges) — ne jamais dévier de ces définitions :

    REVENUS  = loyers réellement ENCAISSÉS (jamais le montant attendu)
    CHARGES  = factures (Facture) du bien sur la période concernée dont le
               statut n'est PAS "Annulée" — ARCHIVÉES INCLUSES (§12 :
               l'archivage ne doit jamais fausser un historique), mais une
               facture annulée n'a jamais représenté une charge réelle et ne
               doit donc jamais gonfler le coût du bien
    DÉPENSES = dépenses ponctuelles (Depense) du bien sur la période
    NET      = REVENUS - CHARGES - DÉPENSES
    PERFORMANCE NETTE = NET / REVENUS ATTENDUS — 0 si aucun revenu attendu
                (jamais confondue avec un "ROI immobilier" : ne tient compte
                ni du prix d'achat ni d'aucune donnée patrimoniale absente
                du système — Pilotage & rentabilité §16)

Tous les montants sont des Decimal — jamais un float (§13). Le calcul des
échéances de loyer réutilise loyer_service.lister_echeances_du_mois, déjà
utilisé par le Dashboard et la page Loyers : mêmes chiffres partout, aucune
logique de calcul de loyer réinventée ici — y compris la correction "date de
début du loyer" (Pilotage & rentabilité §33) : une échéance n'existe que si
la période est réellement facturable, donc jamais de faux revenu attendu ni
de faux retard pour un locataire dont le bail n'a pas encore démarré.

Occupation (§10) : une chambre "En travaux" ou "Indisponible" n'est pas
disponible à la location — elle ne doit fausser le taux d'occupation ni à la
hausse ni à la baisse. Le taux se calcule donc sur (occupées + libres),
jamais sur le total brut des chambres.
"""
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import extract
from sqlalchemy.orm import Session

from app.models.bien import Bien
from app.models.chambre import Chambre, StatutChambreEnum
from app.models.depense import Depense
from app.models.echeance_loyer import StatutEcheanceEnum
from app.models.facture import Facture, StatutFactureEnum
from app.schemas.rentabilite import EvolutionPeriodeOut, LoyerEnRetardOut, RentabiliteBienOut, RentabiliteGlobaleOut
from app.services import loyer_service

MOIS_FR = [
    "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
]

# Slicer MOIS_FR[:3] confondrait "Juin" et "Juillet" (tous deux "Jui") —
# abréviations explicites pour éviter toute ambiguïté dans les libellés.
MOIS_FR_ABREGE = [
    "Jan", "Fév", "Mar", "Avr", "Mai", "Jun",
    "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc",
]

CHAMBRE_STATUTS_INDISPONIBLES = (StatutChambreEnum.en_travaux, StatutChambreEnum.indisponible)


def _pourcentage(numerateur: Decimal, denominateur: Decimal) -> Decimal:
    if denominateur <= 0:
        return Decimal("0.0")
    return (numerateur / denominateur * 100).quantize(Decimal("0.1"))


def mois_precedents(n: int, depuis: date | None = None) -> list[tuple[int, int]]:
    """Les n derniers mois (calendaires), du plus ancien au plus récent,
    en incluant le mois courant."""
    depuis = depuis or datetime.now(timezone.utc).date()
    resultat = []
    annee, mois = depuis.year, depuis.month
    for _ in range(n):
        resultat.append((annee, mois))
        mois -= 1
        if mois == 0:
            mois = 12
            annee -= 1
    return list(reversed(resultat))


def _financier_par_bien(
    db: Session, proprietaire_id: int, bien_ids: list[int], annee: int, mois: int
) -> dict[int, dict]:
    """Revenus/charges/dépenses par bien pour un mois donné, plus le détail
    nécessaire à l'affichage (répartition par catégorie, liste des loyers en
    retard). Ne calcule PAS les compteurs de chambres (occupation) : ceux-ci
    n'ont pas d'historique (voir TODO Chambre §8) et restent donc un
    instantané au moment de la consultation, jamais recalculés
    rétroactivement ici."""
    par_bien: dict[int, dict] = {
        bien_id: {
            "revenus_attendus": Decimal("0.00"),
            "revenus_encaisses": Decimal("0.00"),
            "montant_en_retard": Decimal("0.00"),
            "nb_loyers_en_retard": 0,
            "charges": Decimal("0.00"),
            "depenses": Decimal("0.00"),
            "charges_par_categorie": {},
            "depenses_par_categorie": {},
            "loyers_en_retard": [],
        }
        for bien_id in bien_ids
    }
    if not bien_ids:
        return par_bien

    aujourdhui = datetime.now(timezone.utc).date()
    echeances = loyer_service.lister_echeances_du_mois(db, proprietaire_id, annee, mois)
    for echeance in echeances:
        bien_id = echeance.chambre.bien_id
        if bien_id not in par_bien:
            continue
        alloue = loyer_service.recalculer_statut(db, echeance)
        par_bien[bien_id]["revenus_attendus"] += echeance.montant_attendu
        par_bien[bien_id]["revenus_encaisses"] += alloue
        if echeance.statut == StatutEcheanceEnum.retard:
            restant = echeance.montant_attendu - alloue
            par_bien[bien_id]["montant_en_retard"] += restant
            par_bien[bien_id]["nb_loyers_en_retard"] += 1
            par_bien[bien_id]["loyers_en_retard"].append(
                LoyerEnRetardOut(
                    echeance_id=echeance.id,
                    locataire_id=echeance.locataire_id,
                    locataire_nom=echeance.locataire.nom,
                    locataire_prenom=echeance.locataire.prenom,
                    bien_id=bien_id,
                    bien_nom=echeance.chambre.bien.nom,
                    chambre_numero=echeance.chambre.numero,
                    montant_restant=restant,
                    jours_retard=(aujourdhui - echeance.date_echeance).days,
                )
            )
    db.commit()

    periode = loyer_service.premier_jour_du_mois(annee, mois)
    factures = (
        db.query(Facture)
        .filter(
            Facture.bien_id.in_(bien_ids),
            Facture.periode == periode,
            Facture.statut != StatutFactureEnum.annulee,
        )
        .all()
    )
    for f in factures:
        par_bien[f.bien_id]["charges"] += f.montant
        cat = par_bien[f.bien_id]["charges_par_categorie"]
        cat[f.categorie.value] = cat.get(f.categorie.value, Decimal("0.00")) + f.montant

    depenses = (
        db.query(Depense)
        .filter(
            Depense.bien_id.in_(bien_ids),
            extract("year", Depense.date_depense) == annee,
            extract("month", Depense.date_depense) == mois,
        )
        .all()
    )
    for d in depenses:
        par_bien[d.bien_id]["depenses"] += d.montant
        cat = par_bien[d.bien_id]["depenses_par_categorie"]
        cat[d.categorie.value] = cat.get(d.categorie.value, Decimal("0.00")) + d.montant

    return par_bien


def _compteurs_chambres(db: Session, bien_id: int) -> tuple[int, int, int, int]:
    """(nb_total, nb_occupees, nb_libres, nb_indisponibles) — instantané
    actuel, même limite que biens.py::_avec_compteurs (pas d'historique
    d'occupation, §8). "Indisponible" regroupe En travaux + Indisponible :
    ni occupée ni proposable à la location (§10)."""
    chambres = db.query(Chambre).filter(Chambre.bien_id == bien_id).all()
    occupees = sum(1 for c in chambres if c.statut == StatutChambreEnum.occupee)
    indisponibles = sum(1 for c in chambres if c.statut in CHAMBRE_STATUTS_INDISPONIBLES)
    libres = len(chambres) - occupees - indisponibles
    return len(chambres), occupees, libres, indisponibles


def _construire_rentabilite_bien(bien: Bien, data: dict, compteurs: tuple[int, int, int, int]) -> RentabiliteBienOut:
    """Assemble un RentabiliteBienOut à partir de données déjà chargées —
    aucune requête ici, pour que rentabilite_globale puisse construire tous
    ses biens à partir d'un seul appel à _financier_par_bien (§23 : éviter
    les agrégations redondantes, jamais une requête par bien)."""
    nb_total, nb_occupees, nb_libres, nb_indisponibles = compteurs
    revenu_net = data["revenus_encaisses"] - data["charges"] - data["depenses"]

    return RentabiliteBienOut(
        bien_id=bien.id,
        bien_nom=bien.nom,
        nb_chambres=nb_total,
        nb_chambres_occupees=nb_occupees,
        nb_chambres_libres=nb_libres,
        nb_chambres_indisponibles=nb_indisponibles,
        revenus_attendus=data["revenus_attendus"],
        revenus_encaisses=data["revenus_encaisses"],
        loyers_restants=data["revenus_attendus"] - data["revenus_encaisses"],
        charges=data["charges"],
        depenses=data["depenses"],
        revenu_net=revenu_net,
        taux_occupation=_pourcentage(Decimal(nb_occupees), Decimal(nb_occupees + nb_libres)),
        taux_encaissement=_pourcentage(data["revenus_encaisses"], data["revenus_attendus"]),
        performance_nette=_pourcentage(revenu_net, data["revenus_attendus"]),
        montant_en_retard=data["montant_en_retard"],
        nb_loyers_en_retard=data["nb_loyers_en_retard"],
        charges_par_categorie=data["charges_par_categorie"],
        depenses_par_categorie=data["depenses_par_categorie"],
    )


def rentabilite_bien(db: Session, bien: Bien, annee: int, mois: int) -> RentabiliteBienOut:
    data = _financier_par_bien(db, bien.proprietaire_id, [bien.id], annee, mois)[bien.id]
    return _construire_rentabilite_bien(bien, data, _compteurs_chambres(db, bien.id))


def rentabilite_globale(db: Session, biens: list[Bien], annee: int, mois: int) -> RentabiliteGlobaleOut:
    proprietaire_id = biens[0].proprietaire_id if biens else 0
    donnees = _financier_par_bien(db, proprietaire_id, [b.id for b in biens], annee, mois)
    biens_out = [
        _construire_rentabilite_bien(bien, donnees[bien.id], _compteurs_chambres(db, bien.id)) for bien in biens
    ]

    def total(champ: str) -> Decimal:
        return sum((getattr(b, champ) for b in biens_out), Decimal("0.00"))

    def total_categories(champ: str) -> dict[str, Decimal]:
        fusion: dict[str, Decimal] = {}
        for b in biens_out:
            for cat, montant in getattr(b, champ).items():
                fusion[cat] = fusion.get(cat, Decimal("0.00")) + montant
        return fusion

    nb_chambres_occupees = sum(b.nb_chambres_occupees for b in biens_out)
    nb_chambres_libres = sum(b.nb_chambres_libres for b in biens_out)
    revenus_attendus = total("revenus_attendus")
    revenus_encaisses = total("revenus_encaisses")
    revenu_net = total("revenu_net")

    loyers_en_retard: list[LoyerEnRetardOut] = sorted(
        (l for d in donnees.values() for l in d["loyers_en_retard"]),
        key=lambda l: l.jours_retard, reverse=True,
    )

    return RentabiliteGlobaleOut(
        annee=annee,
        mois=mois,
        nb_biens=len(biens_out),
        revenus_attendus=revenus_attendus,
        revenus_encaisses=revenus_encaisses,
        loyers_restants=revenus_attendus - revenus_encaisses,
        charges=total("charges"),
        depenses=total("depenses"),
        revenu_net=revenu_net,
        taux_occupation=_pourcentage(Decimal(nb_chambres_occupees), Decimal(nb_chambres_occupees + nb_chambres_libres)),
        taux_encaissement=_pourcentage(revenus_encaisses, revenus_attendus),
        performance_nette=_pourcentage(revenu_net, revenus_attendus),
        montant_en_retard=total("montant_en_retard"),
        nb_loyers_en_retard=sum(b.nb_loyers_en_retard for b in biens_out),
        charges_par_categorie=total_categories("charges_par_categorie"),
        depenses_par_categorie=total_categories("depenses_par_categorie"),
        biens=biens_out,
        loyers_en_retard=loyers_en_retard,
    )


def evolution(
    db: Session, proprietaire_id: int, bien_ids: list[int], periodes: list[tuple[int, int]]
) -> list[EvolutionPeriodeOut]:
    resultat = []
    for annee, mois in periodes:
        data = _financier_par_bien(db, proprietaire_id, bien_ids, annee, mois)
        revenus_attendus = sum((d["revenus_attendus"] for d in data.values()), Decimal("0.00"))
        revenus = sum((d["revenus_encaisses"] for d in data.values()), Decimal("0.00"))
        charges = sum((d["charges"] for d in data.values()), Decimal("0.00"))
        depenses = sum((d["depenses"] for d in data.values()), Decimal("0.00"))
        resultat.append(
            EvolutionPeriodeOut(
                annee=annee,
                mois=mois,
                libelle=f"{MOIS_FR_ABREGE[mois - 1]} {annee}",
                revenus_attendus=revenus_attendus,
                revenus=revenus,
                charges=charges,
                depenses=depenses,
                net=revenus - charges - depenses,
            )
        )
    return resultat
