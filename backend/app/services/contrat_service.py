"""Cahier des charges §10 : génération des contrats de bail en PDF (version minimale)."""
from datetime import date

from jinja2 import Environment, FileSystemLoader
from weasyprint import HTML

from app.models.bien import Bien
from app.models.chambre import Chambre
from app.models.user import User

_env = Environment(loader=FileSystemLoader("app/templates"))


def generer_contrat_pdf(*, proprietaire: User, locataire: User, bien: Bien, chambre: Chambre, date_debut: date) -> bytes:
    template = _env.get_template("contrat.html")
    html = template.render(
        proprietaire=proprietaire,
        locataire=locataire,
        bien=bien,
        chambre=chambre,
        date_debut=date_debut,
    )
    return HTML(string=html).write_pdf()
