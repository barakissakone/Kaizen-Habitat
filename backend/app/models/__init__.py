"""
Import centralisé de tous les modèles pour qu'Alembic (autogenerate)
et Base.metadata.create_all() les voient tous.
"""
from app.models.user import User, RoleEnum          # noqa: F401
from app.models.bien import Bien, TypeBienEnum        # noqa: F401
from app.models.chambre import Chambre, StatutChambreEnum  # noqa: F401
from app.models.invitation import Invitation, TypeInvitationEnum  # noqa: F401
from app.models.contrat import Contrat  # noqa: F401
from app.models.document import Document  # noqa: F401
from app.models.echeance_loyer import EcheanceLoyer, StatutEcheanceEnum  # noqa: F401
from app.models.paiement import Paiement, ModePaiementEnum  # noqa: F401
from app.models.paiement_affectation import PaiementAffectation  # noqa: F401
from app.models.recu import Recu, StatutEnvoiEnum  # noqa: F401
from app.models.notification import Notification  # noqa: F401
from app.models.incident import (  # noqa: F401
    Incident,
    IncidentCommentaire,
    IncidentEvenement,
    Intervention,
    CategorieIncidentEnum,
    StatutIncidentEnum,
    PrioriteIncidentEnum,
    StatutInterventionEnum,
)
from app.models.depense import Depense, CategorieDepenseEnum  # noqa: F401
from app.models.facture import Facture, CategorieFactureEnum, StatutFactureEnum, FrequenceRecurrenceEnum  # noqa: F401
