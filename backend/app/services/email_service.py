import smtplib
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from app.config import settings


def _send(
    to_email: str,
    subject: str,
    html_body: str,
    attachments: list[tuple[str, bytes]] | None = None,
) -> None:
    if not settings.smtp_username:
        # En dev sans SMTP configuré : on log au lieu d'échouer (jamais le
        # contenu d'une pièce jointe sensible, seulement son nom).
        pieces = f" | Pièces jointes: {[nom for nom, _ in attachments]}" if attachments else ""
        print(f"[email:dev] À: {to_email} | Sujet: {subject}{pieces}\n{html_body}")
        return

    msg = MIMEMultipart("mixed")
    msg["Subject"] = subject
    msg["From"] = f"{settings.smtp_from_name} <{settings.smtp_username}>"
    msg["To"] = to_email

    corps = MIMEMultipart("alternative")
    corps.attach(MIMEText(html_body, "html"))
    msg.attach(corps)

    for nom_fichier, contenu in attachments or []:
        piece = MIMEApplication(contenu, _subtype="pdf")
        piece.add_header("Content-Disposition", "attachment", filename=nom_fichier)
        msg.attach(piece)

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port) as server:
        server.starttls()
        server.login(settings.smtp_username, settings.smtp_password)
        server.sendmail(settings.smtp_username, [to_email], msg.as_string())


def send_invitation_email(to_email: str, to_name: str, code: str, role: str, inviter_name: str) -> None:
    """Cahier des charges §5 (admin -> propriétaire) et §6 (propriétaire -> locataire).

    inviter_name : nom de la personne à l'origine de l'invitation (l'admin pour
    un propriétaire, le propriétaire pour un locataire) — pour que le
    destinataire sache immédiatement qui l'invite et pourquoi.
    """
    activation_link = f"{settings.frontend_url}/activation?code={code}"
    subject = f"{inviter_name} vous invite sur Kaizen Habitat — votre code d'activation"
    html = f"""
        <div style="font-family:Arial,sans-serif;color:#1B2A3C;max-width:480px">
            <h2 style="color:#9E5613;">Bienvenue sur Kaizen Habitat</h2>
            <p>Bonjour {to_name},</p>
            <p><strong>{inviter_name}</strong> vous invite à créer votre compte {role} sur Kaizen Habitat,
               la plateforme de gestion locative.</p>
            <p>Ce code sert à activer votre compte et à définir votre mot de passe. Il est
               à usage unique et valable 14 jours :</p>
            <p style="font-family:monospace;font-size:20px;background:#F6F1E4;padding:12px 18px;
               border-radius:8px;display:inline-block;letter-spacing:2px;">{code}</p>
            <p style="margin:22px 0;">
                <a href="{activation_link}" style="background:#131F2B;color:#fff;padding:10px 18px;
                   border-radius:6px;text-decoration:none;display:inline-block;">Activer mon compte</a>
            </p>
            <p><small>Le bouton ci-dessus vous amène directement sur la page d'activation, avec
               votre code déjà renseigné. Vous n'aurez qu'à compléter vos informations et
               choisir un mot de passe.</small></p>
        </div>
    """
    _send(to_email, subject, html)


def send_contrat_email(
    to_email: str, to_name: str, proprietaire_name: str, pdf_bytes: bytes, filename: str
) -> None:
    """Cahier des charges §10 : envoi manuel (jamais automatique) du contrat généré.

    Appelé uniquement depuis POST /contrats/{id}/envoyer, sur action
    explicite du propriétaire — jamais depuis la génération elle-même.
    """
    subject = "Votre contrat de location — Kaizen Habitat"
    html = f"""
        <div style="font-family:Arial,sans-serif;color:#1B2A3C;max-width:480px">
            <h2 style="color:#9E5613;">Votre contrat de location</h2>
            <p>Bonjour {to_name},</p>
            <p><strong>{proprietaire_name}</strong> vous transmet votre contrat de location, en pièce jointe.</p>
            <p><small>Ce document est un modèle générique fourni à titre indicatif : merci de le relire
               attentivement et de vérifier qu'il correspond à votre situation avant signature.</small></p>
        </div>
    """
    _send(to_email, subject, html, attachments=[(filename, pdf_bytes)])


def send_recu_email(
    to_email: str,
    to_name: str,
    periode_label: str,
    montant_paye: str,
    pdf_bytes: bytes,
    filename: str,
) -> None:
    """Cahier des charges §16 : envoi automatique dès la génération du reçu
    (jamais une action manuelle) — sauf renvoi explicite après un échec,
    qui appelle cette même fonction depuis POST /recus/{id}/renvoyer."""
    subject = f"Votre reçu de loyer — {periode_label}"
    prenom = to_name.split(" ")[0] or to_name
    lien_recu = f"{settings.frontend_url}/locataire/recus"
    html = f"""
        <div style="font-family:Arial,sans-serif;color:#1B2A3C;max-width:480px">
            <h2 style="color:#9E5613;">Votre reçu de loyer</h2>
            <p>Bonjour {prenom},</p>
            <p>Votre paiement de <strong>{montant_paye}</strong> pour {periode_label} a bien été enregistré.</p>
            <p>Votre reçu est disponible dans votre espace Kaizen Habitat, et joint à cet e-mail.</p>
            <p style="margin:22px 0;">
                <a href="{lien_recu}" style="background:#131F2B;color:#fff;padding:10px 18px;
                   border-radius:6px;text-decoration:none;display:inline-block;">Consulter mon reçu</a>
            </p>
        </div>
    """
    _send(to_email, subject, html, attachments=[(filename, pdf_bytes)])


def send_retard_paiement_email(to_email: str, to_name: str, montant: str, date_echeance: str) -> None:
    """Notifications & Automatisations §10 : le retard de loyer fait partie
    des événements « importants » envoyés par e-mail (en plus de la
    notification in-app), contrairement aux rappels ordinaires qui restent
    uniquement dans l'application."""
    prenom = to_name.split(" ")[0] or to_name
    lien_loyers = f"{settings.frontend_url}/locataire/loyers"
    subject = "Votre loyer est en retard — Kaizen Habitat"
    html = f"""
        <div style="font-family:Arial,sans-serif;color:#1B2A3C;max-width:480px">
            <h2 style="color:#B23B3B;">Loyer en retard</h2>
            <p>Bonjour {prenom},</p>
            <p>Votre loyer de <strong>{montant}</strong>, arrivé à échéance le {date_echeance},
               est actuellement en retard.</p>
            <p>Merci d'effectuer le règlement directement selon les modalités convenues avec
               votre propriétaire.</p>
            <p style="margin:22px 0;">
                <a href="{lien_loyers}" style="background:#131F2B;color:#fff;padding:10px 18px;
                   border-radius:6px;text-decoration:none;display:inline-block;">Voir mes loyers</a>
            </p>
        </div>
    """
    _send(to_email, subject, html)


def send_incident_urgent_email(to_email: str, to_name: str, titre_incident: str, bien_nom: str, chambre_numero: str) -> None:
    """§9/§10 : un incident de priorité URGENTE prévient le propriétaire
    immédiatement, in-app ET par e-mail — c'est la seule notification
    d'incident envoyée par e-mail (les changements de statut restent
    uniquement dans l'application)."""
    subject = f"Incident urgent — {bien_nom}"
    html = f"""
        <div style="font-family:Arial,sans-serif;color:#1B2A3C;max-width:480px">
            <h2 style="color:#B23B3B;">🔴 Incident urgent signalé</h2>
            <p>Bonjour {to_name},</p>
            <p><strong>{titre_incident}</strong> — {bien_nom}, chambre {chambre_numero}.</p>
            <p>Ce signalement nécessite votre attention dès que possible.</p>
        </div>
    """
    _send(to_email, subject, html)


def send_password_reset_email(to_email: str, to_name: str, token: str) -> None:
    reset_link = f"{settings.frontend_url}/reinitialiser-mot-de-passe?token={token}"
    subject = "Réinitialisation de votre mot de passe - Kaizen Habitat"
    html = f"""
        <div style="font-family:Arial,sans-serif;color:#1B2A3C">
            <h2 style="color:#B8863F;">Réinitialisation du mot de passe</h2>
            <p>Bonjour {to_name},</p>
            <p>Cliquez sur le bouton ci-dessous pour définir un nouveau mot de passe :</p>
            <p style="margin:18px 0;">
                <a href="{reset_link}" style="background:#131F2B;color:#fff;padding:10px 18px;
                   border-radius:6px;text-decoration:none;display:inline-block;">Réinitialiser le mot de passe</a>
            </p>
            <p><small>Ce lien est valable 30 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</small></p>
        </div>
    """
    _send(to_email, subject, html)
