"""Cahier des charges §16 : génération du reçu de paiement en PDF."""
from jinja2 import Environment, FileSystemLoader
from weasyprint import HTML

from app.models.bien import Bien
from app.models.chambre import Chambre
from app.models.paiement import Paiement
from app.models.recu import Recu
from app.models.user import User
from app.services.loyer_service import libelle_periode

_env = Environment(loader=FileSystemLoader("app/templates"))


def generer_recu_pdf(
    *, recu: Recu, paiement: Paiement, locataire: User, proprietaire: User, bien: Bien, chambre: Chambre
) -> bytes:
    template = _env.get_template("recu.html")
    periode_label = libelle_periode(recu.periode)
    html = template.render(
        recu=recu,
        paiement=paiement,
        locataire=locataire,
        proprietaire=proprietaire,
        bien=bien,
        chambre=chambre,
        periode_label=periode_label,
    )
    return HTML(string=html).write_pdf()
