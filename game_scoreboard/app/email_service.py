import os
import re
import json
import smtplib
from pathlib import Path
from datetime import datetime
from typing import Dict, Any, List, Optional, Tuple
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.image import MIMEImage
from email.mime.base import MIMEBase
from email import encoders

from database import DATA_DIR, BASE_DIR, AVATARS_DIR, get_db_connection

EMAIL_CONFIG_FILE = DATA_DIR / "email_config.json"
DEFAULT_BANNER_PATH = BASE_DIR / "static" / "img" / "email_banner.jpg"


# -----------------------------------------------------------------------------
# CONFIGURATION
# -----------------------------------------------------------------------------
def get_email_config() -> Dict[str, Any]:
    """Retrieve saved email configuration, or sensible defaults."""
    default_config = {
        "is_enabled": True,
        "smtp_host": "smtp.gmail.com",
        "smtp_port": 587,
        "sender_email": "",
        "sender_name": "Game Scoreboard 🎮",
        "smtp_password": "",
        "use_tls": True
    }
    if EMAIL_CONFIG_FILE.exists():
        try:
            with open(EMAIL_CONFIG_FILE, "r", encoding="utf-8") as f:
                saved = json.load(f)
                default_config.update(saved)
        except Exception as e:
            print(f"[EmailService] Error loading config: {e}")
    return default_config


def save_email_config(config: Dict[str, Any]) -> Dict[str, Any]:
    """Save email configuration to disk."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    existing = get_email_config()

    new_pw = (config.get("smtp_password") or "").strip()
    if not new_pw or new_pw == "********":
        config["smtp_password"] = existing.get("smtp_password", "")
    else:
        config["smtp_password"] = new_pw.replace(" ", "")

    existing.update(config)
    with open(EMAIL_CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(existing, f, indent=2)

    return get_public_email_config()


def get_public_email_config() -> Dict[str, Any]:
    """Return config with password masked for frontend security."""
    cfg = get_email_config()
    pw = cfg.get("smtp_password", "")
    return {
        "is_enabled": cfg.get("is_enabled", True),
        "smtp_host": cfg.get("smtp_host", "smtp.gmail.com"),
        "smtp_port": cfg.get("smtp_port", 587),
        "sender_email": cfg.get("sender_email", ""),
        "sender_name": cfg.get("sender_name", "Game Scoreboard 🎮"),
        "has_password": bool(pw),
        "use_tls": cfg.get("use_tls", True)
    }


# -----------------------------------------------------------------------------
# LOGGING
# -----------------------------------------------------------------------------
def log_email(recipient: str, subject: str, trigger_type: str, status: str, error_message: Optional[str] = None):
    """Save an email attempt record into email_logs."""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO email_logs (recipient, subject, trigger_type, status, error_message)
        VALUES (?, ?, ?, ?, ?)
        """, (recipient, subject, trigger_type, status, error_message))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"[EmailService] Error writing email log: {e}")


def get_email_logs(limit: int = 50) -> List[Dict[str, Any]]:
    """Fetch recent email logs."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT id, recipient, subject, trigger_type, status, error_message, created_at
    FROM email_logs
    ORDER BY id DESC
    LIMIT ?
    """, (limit,))
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows


def clear_email_logs():
    """Clear all email logs."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM email_logs")
    conn.commit()
    conn.close()


# -----------------------------------------------------------------------------
# LOW-LEVEL SMTP SENDER
# -----------------------------------------------------------------------------
def send_mime_message(
    recipients: List[str],
    subject: str,
    html_body: str,
    plain_body: str,
    trigger_type: str = "custom",
    banner_file: Optional[Path] = None,
    override_config: Optional[Dict[str, Any]] = None,
    extra_inline_images: Optional[Dict[str, Path]] = None,
    attachments: Optional[List[Tuple[str, bytes, str]]] = None,
    attach_default_banner: bool = True,
):
    """
    Connect to SMTP and deliver email to recipients, recording status in email_logs.
    Supports optional file attachments as tuples of (filename, raw_bytes, mime_type).
    """
    cfg = get_email_config()
    if override_config:
        new_pw = (override_config.get("smtp_password") or "").strip()
        if new_pw and new_pw != "********":
            override_config["smtp_password"] = new_pw.replace(" ", "")
        else:
            override_config["smtp_password"] = cfg.get("smtp_password", "")
        cfg.update({k: v for k, v in override_config.items() if v is not None})

    sender_email = (cfg.get("sender_email") or "").strip()
    smtp_password = (cfg.get("smtp_password") or "").strip()
    smtp_host = (cfg.get("smtp_host") or "smtp.gmail.com").strip()
    smtp_port = int(cfg.get("smtp_port") or 587)
    sender_name = cfg.get("sender_name") or "Game Scoreboard 🎮"
    use_tls = cfg.get("use_tls", True)

    if not sender_email or not smtp_password:
        raise ValueError("Configuración SMTP incompleta: Ingresa tu correo remitente y la contraseña de aplicación de Google.")

    if not recipients:
        raise ValueError("No hay destinatarios especificados para enviar el correo.")

    msg_related = MIMEMultipart("related")
    msg_alternative = MIMEMultipart("alternative")
    msg_related.attach(msg_alternative)

    msg_alternative.attach(MIMEText(plain_body, "plain", "utf-8"))
    msg_alternative.attach(MIMEText(html_body, "html", "utf-8"))

    # Attach banner if specified or available (unless explicitly disabled)
    img_to_attach = None
    if banner_file and banner_file.exists():
        img_to_attach = banner_file
    elif attach_default_banner and DEFAULT_BANNER_PATH.exists():
        img_to_attach = DEFAULT_BANNER_PATH

    if img_to_attach and img_to_attach.exists():
        try:
            subtype = "png" if img_to_attach.suffix.lower() == ".png" else "jpeg"
            with open(img_to_attach, "rb") as img_f:
                img_part = MIMEImage(img_f.read(), _subtype=subtype)
                img_part.add_header("Content-ID", "<tournament_banner>")
                img_part.add_header("Content-Disposition", "inline", filename=img_to_attach.name)
                msg_related.attach(img_part)
        except Exception as e:
            print(f"[EmailService] Could not attach banner: {e}")

    # Attach any extra inline images (e.g. monthly evolution chart)
    if extra_inline_images:
        for cid_key, path_obj in extra_inline_images.items():
            if path_obj and path_obj.exists():
                try:
                    subtype = "png" if path_obj.suffix.lower() == ".png" else "jpeg"
                    with open(path_obj, "rb") as f:
                        part = MIMEImage(f.read(), _subtype=subtype)
                        part.add_header("Content-ID", f"<{cid_key}>")
                        part.add_header("Content-Disposition", "inline", filename=path_obj.name)
                        msg_related.attach(part)
                except Exception as e:
                    print(f"[EmailService] Could not attach inline image {cid_key}: {e}")

    if attachments:
        msg_root = MIMEMultipart("mixed")
        msg_root.attach(msg_related)
        for att_filename, att_bytes, att_mime in attachments:
            maintype, _, subtype = (att_mime or "application/octet-stream").partition("/")
            if not subtype:
                maintype, subtype = "application", "octet-stream"
            att_part = MIMEBase(maintype, subtype)
            att_part.set_payload(att_bytes)
            encoders.encode_base64(att_part)
            att_part.add_header("Content-Disposition", "attachment", filename=att_filename)
            msg_root.attach(att_part)
    else:
        msg_root = msg_related

    msg_root["Subject"] = subject
    msg_root["From"] = f"{sender_name} <{sender_email}>"
    msg_root["To"] = ", ".join(recipients)

    smtp_timeout = 90 if attachments else 12
    try:
        server = smtplib.SMTP(smtp_host, smtp_port, timeout=smtp_timeout)
        if use_tls:
            server.starttls()
        server.login(sender_email, smtp_password)
        server.sendmail(sender_email, recipients, msg_root.as_string())
        server.quit()

        # Log successes
        for r in recipients:
            log_email(recipient=r, subject=subject, trigger_type=trigger_type, status="sent")

        return {"status": "ok", "recipients": recipients}
    except Exception as e:
        error_msg = str(e)
        for r in recipients:
            log_email(recipient=r, subject=subject, trigger_type=trigger_type, status="failed", error_message=error_msg)
        raise


def send_custom_email(
    recipients: List[str],
    subject: str,
    html_body: str,
    plain_body: Optional[str] = None,
    trigger_type: str = "custom",
    attachments: Optional[List[Tuple[str, bytes, str]]] = None,
    include_banner: bool = False,
) -> Dict[str, Any]:
    """Send a custom HTML email (with optional binary attachments like MP4 videos) using saved SMTP credentials."""
    clean_recipients = [r.strip() for r in recipients if r and "@" in r]
    if not clean_recipients:
        raise ValueError("Ingresa al menos un correo destinatario válido.")
    if not (subject or "").strip():
        raise ValueError("El asunto del correo es obligatorio.")
    if not (html_body or "").strip():
        raise ValueError("El contenido HTML del correo es obligatorio.")

    plain = (plain_body or "").strip()
    if not plain:
        plain = re.sub(r"<[^>]+>", " ", html_body)
        plain = re.sub(r"\s+", " ", plain).strip()

    res = send_mime_message(
        recipients=clean_recipients,
        subject=subject.strip(),
        html_body=html_body,
        plain_body=plain,
        trigger_type=trigger_type or "custom",
        attachments=attachments,
        attach_default_banner=include_banner,
    )
    res["attachment_count"] = len(attachments or [])
    return res


# -----------------------------------------------------------------------------
# TEST EMAIL (TARGETED MANUAL EMAIL)
# -----------------------------------------------------------------------------
def send_test_email(target_email: str, override_config: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Send a test email ONLY to a single specified target email address for debugging.
    """
    target = (target_email or "").strip()
    if not target or "@" not in target:
        raise ValueError("Ingresa una dirección de correo válida para realizar la prueba.")

    subject = "🎮 Game Scoreboard: Prueba de Conexión SMTP Exitosa 🏁"

    html_content = f"""
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Prueba de Conexión</title>
    </head>
    <body style="margin: 0; padding: 20px; background-color: #020617; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f8fafc;">
      <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #0f172a; border: 1px solid #1e293b; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
        <tr>
          <td style="padding: 0; text-align: center; background-color: #090d16;">
            <img src="cid:tournament_banner" alt="Game Scoreboard" width="600" style="width: 100%; max-width: 600px; height: auto; display: block; border-top-left-radius: 20px; border-top-right-radius: 20px; margin: 0 auto;" />
          </td>
        </tr>
        <tr>
          <td style="padding: 28px 24px;">
            <div style="background-color: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.3); border-radius: 12px; padding: 6px 12px; display: inline-block; margin-bottom: 16px;">
              <span style="color: #818cf8; font-size: 11px; font-weight: bold; text-transform: uppercase;">⚡ Correo de Depuración</span>
            </div>

            <h1 style="color: #ffffff; font-size: 20px; font-weight: 800; margin: 0 0 10px 0;">
              ¡Conexión SMTP exitosa! 🚀
            </h1>
            <p style="color: #94a3b8; font-size: 13px; line-height: 1.6; margin: 0 0 20px 0;">
              Este es un correo de prueba de depuración enviado exclusivamente a <strong>{target}</strong> desde tu complemento de Home Assistant.
            </p>

            <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 14px; margin-bottom: 20px;">
              <div style="color: #cbd5e1; font-size: 12px; line-height: 1.6;">
                ✔ Servidor SMTP conectado correctamente.<br>
                ✔ Autenticación TLS verificada.<br>
                ✔ Fecha y hora de prueba: <strong>{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}</strong>
              </div>
            </div>

            <p style="color: #64748b; font-size: 11px; text-align: center; margin: 20px 0 0 0; border-top: 1px solid #1e293b; padding-top: 14px;">
              Game Scoreboard · Home Assistant Native Add-on
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
    """

    plain_content = f"Prueba de Conexión Exitosa con Game Scoreboard.\nEnviado a {target} a las {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}."

    send_mime_message(
        recipients=[target],
        subject=subject,
        html_body=html_content,
        plain_body=plain_content,
        trigger_type="test",
        override_config=override_config
    )

    return {
        "status": "ok",
        "message": f"¡Correo de prueba enviado con éxito a {target}!",
        "recipient": target
    }


# -----------------------------------------------------------------------------
# TEMPLATES MANAGEMENT
# -----------------------------------------------------------------------------
def list_email_templates() -> List[Dict[str, Any]]:
    """List all email templates."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT id, name, subject_template, banner_url, intro_text,
           include_podium, include_standings, include_matches, include_metrics, footer_text, created_at
    FROM email_templates
    ORDER BY name ASC
    """)
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows


def get_email_template(template_id: str) -> Optional[Dict[str, Any]]:
    """Get single email template by id."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM email_templates WHERE id = ?", (template_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def update_email_template(template_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    """Update an existing email template."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM email_templates WHERE id = ?", (template_id,))
    if not cursor.fetchone():
        conn.close()
        raise ValueError(f"Plantilla '{template_id}' no encontrada.")

    cursor.execute("""
    UPDATE email_templates SET
        name = ?,
        subject_template = ?,
        banner_url = ?,
        intro_text = ?,
        include_podium = ?,
        include_standings = ?,
        include_matches = ?,
        include_metrics = ?,
        footer_text = ?
    WHERE id = ?
    """, (
        data.get("name"),
        data.get("subject_template"),
        data.get("banner_url", "static/img/email_banner.jpg"),
        data.get("intro_text", ""),
        1 if data.get("include_podium", True) else 0,
        1 if data.get("include_standings", True) else 0,
        1 if data.get("include_matches", True) else 0,
        1 if data.get("include_metrics", True) else 0,
        data.get("footer_text", ""),
        template_id
    ))
    conn.commit()
    conn.close()
    return get_email_template(template_id)


# -----------------------------------------------------------------------------
# AUTOMATIONS MANAGEMENT (CRUD)
# -----------------------------------------------------------------------------
def list_automations() -> List[Dict[str, Any]]:
    """List all automations."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT a.*, t.name AS template_name
    FROM automations a
    LEFT JOIN email_templates t ON a.template_id = t.id
    ORDER BY a.id ASC
    """)
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows


def get_automation(automation_id: int) -> Optional[Dict[str, Any]]:
    """Get single automation."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT a.*, t.name AS template_name
    FROM automations a
    LEFT JOIN email_templates t ON a.template_id = t.id
    WHERE a.id = ?
    """, (automation_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def create_automation(data: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new automation."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    INSERT INTO automations (
        name, trigger_type, content_type, template_id, target_recipients, custom_emails, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (
        data.get("name", "Nueva Automatización"),
        data.get("trigger_type", "session_finished"),
        data.get("content_type", "session_summary"),
        data.get("template_id", "session_mario_kart"),
        data.get("target_recipients", "session_participants"),
        data.get("custom_emails", ""),
        1 if data.get("is_active", True) else 0
    ))
    new_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return get_automation(new_id)


def update_automation(automation_id: int, data: Dict[str, Any]) -> Dict[str, Any]:
    """Update an automation."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM automations WHERE id = ?", (automation_id,))
    if not cursor.fetchone():
        conn.close()
        raise ValueError("Automatización no encontrada")

    cursor.execute("""
    UPDATE automations SET
        name = ?,
        trigger_type = ?,
        content_type = ?,
        template_id = ?,
        target_recipients = ?,
        custom_emails = ?,
        is_active = ?
    WHERE id = ?
    """, (
        data.get("name"),
        data.get("trigger_type"),
        data.get("content_type"),
        data.get("template_id"),
        data.get("target_recipients"),
        data.get("custom_emails", ""),
        1 if data.get("is_active", True) else 0,
        automation_id
    ))
    conn.commit()
    conn.close()
    return get_automation(automation_id)


def toggle_automation(automation_id: int) -> Dict[str, Any]:
    """Toggle automation is_active status."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT is_active FROM automations WHERE id = ?", (automation_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise ValueError("Automatización no encontrada")
    new_status = 0 if row["is_active"] else 1
    cursor.execute("UPDATE automations SET is_active = ? WHERE id = ?", (new_status, automation_id))
    conn.commit()
    conn.close()
    return get_automation(automation_id)


def duplicate_automation(automation_id: int) -> Dict[str, Any]:
    """Duplicate/copy an existing automation."""
    existing = get_automation(automation_id)
    if not existing:
        raise ValueError("Automatización no encontrada")
    existing["name"] = f"{existing['name']} (Copia)"
    return create_automation(existing)


def delete_automation(automation_id: int):
    """Delete an automation."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM automations WHERE id = ?", (automation_id,))
    conn.commit()
    conn.close()


# -----------------------------------------------------------------------------
# AUTOMATION EXECUTION ENGINE
# -----------------------------------------------------------------------------
def execute_automation(automation: Dict[str, Any], context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Execute an automation, generating the appropriate template content and sending to target recipients.
    """
    if not automation.get("is_active"):
        return {"status": "inactive", "message": "Automation is deactivated"}

    template = get_email_template(automation.get("template_id", "session_mario_kart")) or {
        "name": "Plantilla General",
        "subject_template": "Reporte de Torneo: {{session_title}}",
        "banner_url": "static/img/email_banner.jpg",
        "intro_text": "Resultados oficiales:",
        "include_podium": 1,
        "include_standings": 1,
        "include_matches": 1,
        "include_metrics": 1,
        "footer_text": "Game Scoreboard"
    }

    content_type = automation.get("content_type", "session_summary")
    target_recipients = automation.get("target_recipients", "session_participants")

    # Determine recipients
    recipients = []
    if target_recipients == "session_participants":
        if context and "session" in context:
            recipients = [(p.get("email") or "").strip() for p in context["session"].get("players", []) if (p.get("email") or "").strip()]
    elif target_recipients == "all_players":
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT email FROM players WHERE email IS NOT NULL AND TRIM(email) != ''")
        recipients = [(r["email"] or "").strip() for r in cursor.fetchall() if (r["email"] or "").strip()]
        conn.close()
    elif target_recipients == "custom":
        raw = automation.get("custom_emails") or ""
        recipients = [e.strip() for e in raw.split(",") if "@" in e]

    if not recipients:
        return {"status": "skipped", "message": "No recipients found for automation"}

    # Render Subject & Body based on content_type
    subject = template.get("subject_template") or "Reporte de Game Scoreboard"
    month_name = datetime.now().strftime("%B %Y")
    extra_inline_images: Dict[str, Path] = {}

    # Banner path
    banner_file = _resolve_template_banner(template)

    if template.get("id") == "monthly_mario_kart" or (content_type == "monthly_summary" and "mario" in str(template.get("id", "")).lower()):
        subject = subject.replace("{{session_title}}", "Resumen Mensual")
        subject = subject.replace("{{game_name}}", "Mario Kart 8 Deluxe")
        subject = subject.replace("{{month}}", month_name)
        html_body, plain_body, chart_file = render_monthly_mario_kart_email(template)
        if chart_file and chart_file.exists():
            extra_inline_images["monthly_chart"] = chart_file
        result = send_mime_message(
            recipients=recipients,
            subject=subject,
            html_body=html_body,
            plain_body=plain_body,
            trigger_type=automation.get("trigger_type", "automation"),
            banner_file=banner_file,
            extra_inline_images=extra_inline_images
        )
    elif content_type == "session_summary" and context and "session" in context:
        s = context["session"]
        result = send_session_summary_emails(
            session=s,
            template=template,
            recipients=recipients,
            trigger_type=automation.get("trigger_type", "automation"),
            banner_file=banner_file,
        )
    elif content_type in ["global_leaderboard", "monthly_summary"]:
        subject = subject.replace("{{session_title}}", "Resumen General")
        subject = subject.replace("{{game_name}}", "Todos los juegos")
        subject = subject.replace("{{month}}", month_name)
        html_body, plain_body = render_global_digest_email(template, content_type)
        result = send_mime_message(
            recipients=recipients,
            subject=subject,
            html_body=html_body,
            plain_body=plain_body,
            trigger_type=automation.get("trigger_type", "automation"),
            banner_file=banner_file,
            extra_inline_images=extra_inline_images
        )
    else:
        subject = subject.replace("{{session_title}}", "Notificación")
        subject = subject.replace("{{month}}", month_name)
        html_body = f"<p>{template.get('intro_text', 'Notificación de Game Scoreboard')}</p>"
        plain_body = template.get('intro_text', 'Notificación de Game Scoreboard')
        result = send_mime_message(
            recipients=recipients,
            subject=subject,
            html_body=html_body,
            plain_body=plain_body,
            trigger_type=automation.get("trigger_type", "automation"),
            banner_file=banner_file,
            extra_inline_images=extra_inline_images
        )

    # Update last_triggered_at
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE automations SET last_triggered_at = CURRENT_TIMESTAMP WHERE id = ?", (automation["id"],))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"[EmailService] Error updating last_triggered_at: {e}")

    return result


def _resolve_template_banner(template: Dict[str, Any]) -> Path:
    banner_rel = (template.get("banner_url") or "static/img/banner_mario_kart.jpg").lstrip("/")
    banner_file = BASE_DIR / banner_rel
    if not banner_file.exists():
        if "mario" in str(template.get("id", "")).lower() and (BASE_DIR / "static/img/banner_mario_kart.jpg").exists():
            banner_file = BASE_DIR / "static/img/banner_mario_kart.jpg"
        else:
            banner_file = DEFAULT_BANNER_PATH
    return banner_file


def _get_chart_font(size: int = 14, bold: bool = False):
    """Load a crisp TrueType font if available on the host, falling back to Pillow default."""
    from PIL import ImageFont
    candidates = (
        [
            "/usr/share/fonts/ttf-dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        ]
        if bold
        else [
            "/usr/share/fonts/ttf-dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/TTF/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        ]
    )
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except Exception:
                continue
    return ImageFont.load_default()


def _compute_session_elo_context(session: Dict[str, Any]) -> Dict[str, Any]:
    """Compute current Leaderboard Rating / Skill Elo and session deltas for all players."""
    try:
        from routers.stats import _fetch_matches_for_rating
        from rating_engine import compute_leaderboard_ratings

        conn = get_db_connection()
        cursor = conn.cursor()
        players_map, matches_data = _fetch_matches_for_rating(
            cursor, game_id=session.get("game_id"), include_practice=False
        )
        conn.close()

        current_month_str = datetime.now().strftime("%Y-%m")
        after_lb = compute_leaderboard_ratings(matches_data, players_map, current_month_str=current_month_str)
        after_by_pid = {int(r["player_id"]): r for r in after_lb}

        session_match_ids = {int(m["id"]) for m in session.get("matches", []) if m.get("id") is not None}
        before_matches = [m for m in matches_data if int(m["match_id"]) not in session_match_ids]
        before_lb = compute_leaderboard_ratings(before_matches, players_map, current_month_str=current_month_str)
        before_by_pid = {int(r["player_id"]): r for r in before_lb}

        deltas: Dict[int, Dict[str, Any]] = {}
        for pid, after_r in after_by_pid.items():
            before_r = before_by_pid.get(pid)
            if before_r:
                elo_delta = int(round(after_r["skill_elo"] - before_r["skill_elo"]))
                rating_delta = round(float(after_r["rating"]) - float(before_r["rating"]), 1)
            else:
                elo_delta = int(round(after_r["skill_elo"] - 1500))
                rating_delta = None
            deltas[pid] = {
                "elo_delta": elo_delta,
                "rating_delta": rating_delta,
            }

        return {
            "after": after_by_pid,
            "before": before_by_pid,
            "deltas": deltas,
        }
    except Exception as e:
        print(f"[EmailService] Could not compute session Elo context: {e}")
        return {"after": {}, "before": {}, "deltas": {}}


def _collect_session_races_flat(session: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], List[int]]:
    """Collect all individual races across matches in chronological order and match boundary indices."""
    flat_races: List[Dict[str, Any]] = []
    match_boundaries: List[int] = []
    matches = sorted(session.get("matches", []), key=lambda m: (m.get("match_number", 0), m.get("id", 0)))
    for m in matches:
        races = m.get("races") or []
        if not races:
            continue
        if flat_races:
            match_boundaries.append(len(flat_races))
        for r in races:
            flat_races.append({
                "match_number": m.get("match_number", 1),
                "race_number": r.get("race_number", len(flat_races) + 1),
                "track_name": r.get("track_name", ""),
                "scores": r.get("scores") or [],
            })
    return flat_races, match_boundaries


def generate_session_positions_chart_image(
    session: Dict[str, Any],
    out_filename: Optional[str] = None,
    title_prefix: str = "Lugares vs Carreras",
) -> Optional[Path]:
    """Generate dark-mode 'Lugares vs Carreras' chart (inverted Y-axis: 1º top -> 12º bottom) using Pillow."""
    flat_races, match_boundaries = _collect_session_races_flat(session)
    if not flat_races:
        return None

    try:
        from PIL import Image, ImageDraw

        DATA_DIR.mkdir(parents=True, exist_ok=True)
        w, h = 1040, 480
        img = Image.new("RGB", (w, h), color="#0b1329")
        draw = ImageDraw.Draw(img)

        font_title = _get_chart_font(18, bold=True)
        font_sub = _get_chart_font(12, bold=False)
        font_axis = _get_chart_font(12, bold=False)
        font_leg = _get_chart_font(13, bold=True)

        vibrant_palette = ["#6366f1", "#ec4899", "#10b981", "#f59e0b", "#38bdf8", "#a855f7", "#ef4444", "#14b8a6"]
        players_by_id = {int(p["id"]): p for p in session.get("players", []) if p.get("id") is not None}

        participating_ids: List[int] = []
        seen_pids = set()
        for r in flat_races:
            for rs in r["scores"]:
                pid = int(rs["player_id"])
                if pid not in seen_pids:
                    seen_pids.add(pid)
                    participating_ids.append(pid)

        if not participating_ids:
            return None

        # Order legend by session standing if available
        standing_order = {int(st["player_id"]): idx for idx, st in enumerate(session.get("standings", [])) if st.get("player_id") is not None}
        participating_ids.sort(key=lambda pid: standing_order.get(pid, 999))

        legend_rows = 1 if len(participating_ids) <= 5 else 2
        pad_left, pad_right = 68, 40
        pad_top = 84 if legend_rows == 1 else 108
        pad_bottom = 54
        plot_w = w - pad_left - pad_right
        plot_h = h - pad_top - pad_bottom

        # Header title
        n_races = len(flat_races)
        draw.text((pad_left, 18), f"{title_prefix} ({n_races} carreras)", fill="#f8fafc", font=font_title)
        draw.text((pad_left, 42), "Posicion obtenida en cada carrera (1o arriba = mejor)", fill="#94a3b8", font=font_sub)

        # Plot background
        draw.rounded_rectangle([(pad_left, pad_top), (w - pad_right, h - pad_bottom)], radius=12, fill="#0f172a", outline="#1e293b", width=1)

        max_pos = 12
        for r in flat_races:
            for rs in r["scores"]:
                pos_val = int(rs.get("position") or 1)
                if pos_val > max_pos:
                    max_pos = pos_val

        def get_y(pos: float) -> int:
            ratio = (pos - 1.0) / max(1.0, float(max_pos - 1))
            return pad_top + 14 + int(ratio * (plot_h - 28))

        # Subtle podium zone (1º - 3º)
        podium_bottom_y = get_y(3.3)
        draw.rectangle([(pad_left + 1, pad_top + 1), (w - pad_right - 1, podium_bottom_y)], fill="#10222f")

        # Horizontal grid lines (1º, 3º, 6º, 9º, 12º)
        y_ticks = [1, 3, 6, 9, max_pos] if max_pos >= 12 else list(range(1, max_pos + 1))
        for pos_t in y_ticks:
            yp = get_y(pos_t)
            line_col = "#1e3a4c" if pos_t == 3 else "#1e293b"
            draw.line([(pad_left + 1, yp), (w - pad_right - 1, yp)], fill=line_col, width=1)
            lbl_col = "#fbbf24" if pos_t == 1 else ("#34d399" if pos_t == 3 else "#64748b")
            draw.text((pad_left - 42, yp - 7), f"{pos_t}o", fill=lbl_col, font=font_axis)

        xs = (
            [pad_left + 14 + int(i * (plot_w - 28) / max(1, n_races - 1)) for i in range(n_races)]
            if n_races > 1
            else [pad_left + plot_w // 2]
        )

        # Match boundaries if session had multiple recorded matches
        for b_idx in match_boundaries:
            if 0 < b_idx < len(xs):
                bx = (xs[b_idx - 1] + xs[b_idx]) // 2
                draw.line([(bx, pad_top + 4), (bx, h - pad_bottom - 4)], fill="#334155", width=1)

        # Legend
        per_row = 5
        for idx, pid in enumerate(participating_ids):
            p_info = players_by_id.get(pid, {})
            p_name = (p_info.get("nickname") or p_info.get("name") or f"P{pid}")[:13]
            color = p_info.get("color_hex") or vibrant_palette[idx % len(vibrant_palette)]
            row_i = idx // per_row
            col_i = idx % per_row
            lx = pad_left + col_i * 185
            ly = 62 + row_i * 22
            draw.rounded_rectangle([(lx, ly + 2), (lx + 12, ly + 14)], radius=3, fill=color)
            draw.text((lx + 18, ly), p_name, fill="#e2e8f0", font=font_leg)

        # Plot each player's race positions
        dot_r = 4 if n_races <= 24 else (3 if n_races <= 48 else 2)
        line_w = 3 if n_races <= 48 else 2

        for idx, pid in enumerate(participating_ids):
            p_info = players_by_id.get(pid, {})
            color = p_info.get("color_hex") or vibrant_palette[idx % len(vibrant_palette)]

            pts_xy: List[Optional[Tuple[int, int]]] = []
            for r_i, r in enumerate(flat_races):
                rs = next((s for s in r["scores"] if int(s["player_id"]) == pid), None)
                if rs and rs.get("position"):
                    pts_xy.append((xs[r_i], get_y(float(rs["position"]))))
                else:
                    pts_xy.append(None)

            for i in range(len(pts_xy) - 1):
                if pts_xy[i] is not None and pts_xy[i + 1] is not None:
                    draw.line([pts_xy[i], pts_xy[i + 1]], fill=color, width=line_w)

            for pt in pts_xy:
                if pt is not None:
                    cx, cy = pt
                    draw.ellipse([(cx - dot_r, cy - dot_r), (cx + dot_r, cy + dot_r)], fill=color, outline="#0f172a", width=1)

        # X-axis labels
        step_x = max(1, n_races // 12)
        tick_indices = list(range(0, n_races, step_x))
        if (n_races - 1) not in tick_indices:
            tick_indices.append(n_races - 1)
        for i in tick_indices:
            draw.text((xs[i] - 10, h - pad_bottom + 12), f"C{i + 1}", fill="#94a3b8", font=font_axis)

        out_path = DATA_DIR / (out_filename or f"cache_session_{session.get('id', 'latest')}_positions.png")
        img.save(out_path, "PNG", optimize=True)
        return out_path
    except Exception as e:
        print(f"[EmailService] Could not generate session positions chart: {e}")
        return None


def generate_match_positions_chart_image(match: Dict[str, Any], session: Dict[str, Any]) -> Optional[Path]:
    """Generate a per-match 'Lugares vs Carreras' plot to embed inside each match card."""
    if not match.get("races"):
        return None
    pseudo_session = {
        "id": session.get("id", "latest"),
        "players": session.get("players", []),
        "standings": session.get("standings", []),
        "matches": [match],
    }
    m_id = match.get("id") or match.get("match_number") or 1
    m_num = match.get("match_number") or 1
    return generate_session_positions_chart_image(
        pseudo_session,
        out_filename=f"cache_match_{m_id}_positions.png",
        title_prefix=f"Partida #{m_num} - Lugares vs Carreras",
    )


def generate_session_points_chart_image(session: Dict[str, Any]) -> Optional[Path]:
    """Generate dark-mode cumulative points chart across races (or across matches if no race breakdown)."""
    flat_races, match_boundaries = _collect_session_races_flat(session)
    matches = sorted(session.get("matches", []), key=lambda m: (m.get("match_number", 0), m.get("id", 0)))

    use_races = len(flat_races) >= 2
    if not use_races and len(matches) < 2:
        return None

    try:
        from PIL import Image, ImageDraw

        DATA_DIR.mkdir(parents=True, exist_ok=True)
        w, h = 1040, 440
        img = Image.new("RGB", (w, h), color="#0b1329")
        draw = ImageDraw.Draw(img)

        font_title = _get_chart_font(18, bold=True)
        font_sub = _get_chart_font(12, bold=False)
        font_axis = _get_chart_font(12, bold=False)
        font_leg = _get_chart_font(13, bold=True)

        vibrant_palette = ["#6366f1", "#ec4899", "#10b981", "#f59e0b", "#38bdf8", "#a855f7", "#ef4444", "#14b8a6"]
        players_by_id = {int(p["id"]): p for p in session.get("players", []) if p.get("id") is not None}

        series: Dict[int, List[float]] = {}
        labels: List[str] = []

        if use_races:
            pids = []
            seen = set()
            for r in flat_races:
                for rs in r["scores"]:
                    pid = int(rs["player_id"])
                    if pid not in seen:
                        seen.add(pid)
                        pids.append(pid)
            standing_order = {int(st["player_id"]): idx for idx, st in enumerate(session.get("standings", [])) if st.get("player_id") is not None}
            pids.sort(key=lambda pid: standing_order.get(pid, 999))
            running = {pid: 0.0 for pid in pids}
            series = {pid: [] for pid in pids}
            for idx, r in enumerate(flat_races, start=1):
                labels.append(f"C{idx}")
                race_map = {int(rs["player_id"]): float(rs.get("points") or 0.0) for rs in r["scores"]}
                for pid in pids:
                    running[pid] += race_map.get(pid, 0.0)
                    series[pid].append(running[pid])
            title_txt = f"Evolucion de Puntos Acumulados ({len(flat_races)} carreras)"
            sub_txt = "Puntaje acumulado carrera por carrera durante la sesion"
        else:
            pids = [int(st["player_id"]) for st in session.get("standings", []) if st.get("player_id") is not None]
            if not pids:
                return None
            running = {pid: 0.0 for pid in pids}
            series = {pid: [] for pid in pids}
            for m in matches:
                labels.append(f"P{m.get('match_number', 1)}")
                m_map = {int(sc["player_id"]): float(sc.get("score") or 0.0) for sc in m.get("scores", [])}
                for pid in pids:
                    running[pid] += m_map.get(pid, 0.0)
                    series[pid].append(running[pid])
            title_txt = f"Evolucion de Puntos Acumulados ({len(matches)} partidas)"
            sub_txt = "Puntaje acumulado partida por partida durante la sesion"

        if not series:
            return None

        legend_rows = 1 if len(series) <= 5 else 2
        pad_left, pad_right = 72, 40
        pad_top = 84 if legend_rows == 1 else 108
        pad_bottom = 52
        plot_w = w - pad_left - pad_right
        plot_h = h - pad_top - pad_bottom

        draw.text((pad_left, 18), title_txt, fill="#f8fafc", font=font_title)
        draw.text((pad_left, 42), sub_txt, fill="#94a3b8", font=font_sub)
        draw.rounded_rectangle([(pad_left, pad_top), (w - pad_right, h - pad_bottom)], radius=12, fill="#0f172a", outline="#1e293b", width=1)

        max_val = max([max(v) for v in series.values() if v] + [15.0])
        step_round = 50.0 if max_val > 100 else 15.0
        max_y = max(step_round, (int(max_val // step_round) + 1) * step_round)

        for step in range(5):
            val = (max_y / 4.0) * step
            yp = pad_top + plot_h - int((val / max_y) * plot_h)
            draw.line([(pad_left + 1, yp), (w - pad_right - 1, yp)], fill="#1e293b", width=1)
            draw.text((pad_left - 52, yp - 7), f"{int(val)}", fill="#64748b", font=font_axis)

        n_pts = len(labels)
        xs = [pad_left + 14 + int(i * (plot_w - 28) / max(1, n_pts - 1)) for i in range(n_pts)]

        def get_y(val: float) -> int:
            return pad_top + plot_h - int((val / max_y) * plot_h)

        per_row = 5
        dot_r = 4 if n_pts <= 24 else (3 if n_pts <= 48 else 2)
        for idx, (pid, vals) in enumerate(series.items()):
            p_info = players_by_id.get(pid, {})
            p_name = (p_info.get("nickname") or p_info.get("name") or f"P{pid}")[:13]
            color = p_info.get("color_hex") or vibrant_palette[idx % len(vibrant_palette)]

            row_i = idx // per_row
            col_i = idx % per_row
            lx = pad_left + col_i * 185
            ly = 62 + row_i * 22
            draw.rounded_rectangle([(lx, ly + 2), (lx + 12, ly + 14)], radius=3, fill=color)
            draw.text((lx + 18, ly), p_name, fill="#e2e8f0", font=font_leg)

            for i in range(n_pts - 1):
                draw.line([(xs[i], get_y(vals[i])), (xs[i + 1], get_y(vals[i + 1]))], fill=color, width=3)
            for i in range(n_pts):
                cx, cy = xs[i], get_y(vals[i])
                draw.ellipse([(cx - dot_r, cy - dot_r), (cx + dot_r, cy + dot_r)], fill=color, outline="#0f172a", width=1)

        step_x = max(1, n_pts // 12)
        tick_indices = list(range(0, n_pts, step_x))
        if (n_pts - 1) not in tick_indices:
            tick_indices.append(n_pts - 1)
        for i in tick_indices:
            draw.text((xs[i] - 10, h - pad_bottom + 12), labels[i], fill="#94a3b8", font=font_axis)

        out_path = DATA_DIR / f"cache_session_{session.get('id', 'latest')}_points.png"
        img.save(out_path, "PNG", optimize=True)
        return out_path
    except Exception as e:
        print(f"[EmailService] Could not generate session points chart: {e}")
        return None


def _format_delta_badge(delta: Optional[float], is_int: bool = False) -> str:
    if delta is None or delta == 0:
        return ""
    sign = "+" if delta > 0 else ""
    val_str = f"{sign}{int(delta)}" if is_int else f"{sign}{delta:.1f}"
    if delta > 0:
        return f'<span style="display:inline-block; margin-left:4px; padding:1px 5px; border-radius:4px; background-color:rgba(16,185,129,0.16); color:#34d399; font-size:10px; font-weight:700;">{val_str}</span>'
    return f'<span style="display:inline-block; margin-left:4px; padding:1px 5px; border-radius:4px; background-color:rgba(244,63,94,0.16); color:#fb7185; font-size:10px; font-weight:700;">{val_str}</span>'


def _render_player_card_html(
    player_id: int,
    session: Dict[str, Any],
    elo_ctx: Dict[str, Any],
) -> Tuple[str, Optional[Path]]:
    """Render a personalized HTML Player Card ('Tarjeta de Jugador') for the email recipient."""
    try:
        from routers.stats import get_player_profile_stats
        profile = get_player_profile_stats(player_id, game_id=session.get("game_id"), include_practice=False)
    except Exception as e:
        print(f"[EmailService] Could not load profile for player {player_id}: {e}")
        return "", None

    p = profile.get("player", {})
    breakdown = profile.get("rating_breakdown", {})
    best_tracks = profile.get("best_tracks") or []
    titles = profile.get("exclusive_titles") or []
    ach_summary = profile.get("achievements_summary") or {}

    accent = p.get("color_hex") or "#6366f1"
    name = p.get("name") or f"Jugador #{player_id}"
    nickname = p.get("nickname") or ""
    initials = (nickname or name)[:2].upper()

    # Check if player has local avatar image
    avatar_path: Optional[Path] = None
    avatar_url = p.get("avatar_url") or ""
    if avatar_url:
        candidate = AVATARS_DIR / Path(avatar_url).name
        if candidate.exists():
            avatar_path = candidate

    if avatar_path:
        avatar_html = f'<img src="cid:player_avatar" alt="{name}" width="56" height="56" style="width:56px; height:56px; border-radius:50%; object-fit:cover; border:2px solid {accent}; display:block;" />'
    else:
        avatar_html = f'<div style="width:56px; height:56px; border-radius:50%; background-color:{accent}; color:#ffffff; font-size:20px; font-weight:800; line-height:56px; text-align:center; border:2px solid rgba(255,255,255,0.2);">{initials}</div>'

    rank_val = p.get("rank")
    qualified = bool(p.get("qualified"))
    if qualified and rank_val:
        rank_badge = f'<span style="display:inline-block; padding:2px 8px; border-radius:9999px; background-color:rgba(251,191,36,0.16); border:1px solid rgba(251,191,36,0.35); color:#fbbf24; font-size:10px; font-weight:800;">🏆 #{rank_val} GLOBAL</span>'
    else:
        rank_badge = '<span style="display:inline-block; padding:2px 8px; border-radius:9999px; background-color:rgba(148,163,184,0.14); border:1px solid rgba(148,163,184,0.3); color:#cbd5e1; font-size:10px; font-weight:700;">⏳ EN CALIFICACIÓN</span>'

    fav_char = p.get("favorite_character")
    fav_char_badge = (
        f'<span style="display:inline-block; margin-left:6px; padding:2px 8px; border-radius:9999px; background-color:rgba(99,102,241,0.16); border:1px solid rgba(99,102,241,0.35); color:#a5b4fc; font-size:10px; font-weight:700;">🏎️ {fav_char}</span>'
        if fav_char
        else ""
    )

    deltas = (elo_ctx.get("deltas") or {}).get(int(player_id), {})
    elo_delta_html = _format_delta_badge(deltas.get("elo_delta"), is_int=True)
    rating_delta_html = _format_delta_badge(deltas.get("rating_delta"), is_int=False)

    # Player's performance in THIS session
    standings = session.get("standings", [])
    sess_pos = None
    sess_entry = None
    for idx, st in enumerate(standings, start=1):
        if int(st.get("player_id", -1)) == int(player_id):
            sess_pos = idx
            sess_entry = st
            break

    session_strip_html = ""
    if sess_entry and sess_pos:
        s_medal = "🥇" if sess_pos == 1 else ("🥈" if sess_pos == 2 else ("🥉" if sess_pos == 3 else f"#{sess_pos}"))
        s_pts = int(sess_entry["total_score"]) if sess_entry["total_score"] == int(sess_entry["total_score"]) else sess_entry["total_score"]
        s_races = sess_entry.get("races_played", sess_entry.get("matches_played", 0))
        session_strip_html = f"""
        <div style="background-color:#0f1b38; border:1px solid #1e3a5f; border-radius:10px; padding:8px 12px; margin-bottom:12px; font-size:11px; color:#cbd5e1;">
          <strong style="color:#38bdf8;">En esta sesión:</strong> {s_medal} {sess_pos}º lugar · <strong style="color:#fbbf24;">{s_pts} pts</strong> · {sess_entry.get('wins', 0)} vic · {s_races} carr.
        </div>
        """

    # 3 Rating Pillars bars
    sp_pts = float(breakdown.get("speed_pts", 0))
    sp_pct = max(0, min(100, int(round(float(breakdown.get("speed_pct", 0))))))
    sk_pts = float(breakdown.get("skill_pts", 0))
    sk_pct = max(0, min(100, int(round(float(breakdown.get("skill_pct", 0))))))
    wi_pts = float(breakdown.get("wins_pts", 0))
    wi_pct = max(0, min(100, int(round(float(breakdown.get("wins_pct", 0))))))

    def _bar_row(label: str, val_txt: str, pct: int, bar_color: str) -> str:
        return f"""
        <tr>
          <td style="padding:3px 0; font-size:11px; color:#cbd5e1; width:44%;">{label}</td>
          <td style="padding:3px 8px; width:38%;">
            <div style="background-color:#1e293b; border-radius:9999px; height:7px; overflow:hidden;">
              <div style="background-color:{bar_color}; width:{pct}%; height:7px; border-radius:9999px;"></div>
            </div>
          </td>
          <td style="padding:3px 0; font-size:11px; color:#f8fafc; font-weight:700; text-align:right; width:18%;">{val_txt}</td>
        </tr>
        """

    # Exclusive titles & achievements
    titles_html = ""
    if titles:
        t_chips = " ".join(
            f'<span style="display:inline-block; margin:2px 3px 2px 0; padding:2px 7px; border-radius:6px; background-color:rgba(251,191,36,0.15); border:1px solid rgba(251,191,36,0.35); color:#fde68a; font-size:10px; font-weight:700;">{t.get("icon", "👑")} {t.get("name", "")}</span>'
            for t in titles
        )
        titles_html = f'<div style="margin-top:8px;">{t_chips}</div>'

    unlocked_cnt = ach_summary.get("unlocked_count", 0)
    total_cnt = ach_summary.get("total_count", 19)
    top_badges = ach_summary.get("top_badges") or []
    badges_str = " ".join(f'{b.get("icon", "🏅")} {b.get("name", "")}' for b in top_badges[:3])

    tracks_html = ""
    if best_tracks:
        tr_chips = " ".join(
            f'<span style="display:inline-block; margin:2px 4px 2px 0; padding:3px 7px; border-radius:6px; background-color:#0f172a; border:1px solid #1e293b; font-size:10px; color:#cbd5e1;">🏁 <strong style="color:#ffffff;">{tr["track_name"]}</strong> ({tr.get("avg_points", 0)}p · #{tr.get("avg_position", 0)})</span>'
            for tr in best_tracks[:3]
        )
        tracks_html = f"""
        <div style="margin-top:10px; padding-top:8px; border-top:1px solid #1e293b;">
          <div style="color:#94a3b8; font-size:10px; font-weight:700; text-transform:uppercase; margin-bottom:4px;">⭐ Tus Mejores Pistas</div>
          <div>{tr_chips}</div>
        </div>
        """

    card_html = f"""
    <div style="background-color:#090d16; border:1px solid {accent}; border-radius:16px; padding:16px; margin-bottom:20px; box-shadow:0 6px 20px rgba(0,0,0,0.35);">
      <div style="color:#818cf8; font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:10px;">
        🪪 Tu Tarjeta de Jugador · {session.get('game_name', 'Mario Kart 8 Deluxe')}
      </div>

      <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:12px;">
        <tr>
          <td style="width:66px; vertical-align:middle;">
            {avatar_html}
          </td>
          <td style="vertical-align:middle; padding-left:8px;">
            <div style="color:#ffffff; font-size:17px; font-weight:800; line-height:1.2;">
              {name} {f'<span style="color:#818cf8; font-size:12px; font-weight:600;">@{nickname}</span>' if nickname else ''}
            </div>
            <div style="margin-top:5px;">
              {rank_badge}{fav_char_badge}
            </div>
          </td>
        </tr>
      </table>

      {session_strip_html}

      <table border="0" cellpadding="0" cellspacing="6" width="100%" style="margin-bottom:10px;">
        <tr>
          <td style="width:25%; background-color:#0f172a; border:1px solid #1e293b; border-radius:10px; padding:8px; text-align:center;">
            <div style="color:#64748b; font-size:9px; text-transform:uppercase; font-weight:700;">Rating</div>
            <div style="color:#818cf8; font-size:16px; font-weight:800; margin-top:2px;">{float(p.get('rating', 0)):.1f}{rating_delta_html}</div>
          </td>
          <td style="width:25%; background-color:#0f172a; border:1px solid #1e293b; border-radius:10px; padding:8px; text-align:center;">
            <div style="color:#64748b; font-size:9px; text-transform:uppercase; font-weight:700;">Skill Elo</div>
            <div style="color:#c084fc; font-size:16px; font-weight:800; margin-top:2px;">{int(round(float(p.get('skill_elo', 1500))))}{elo_delta_html}</div>
          </td>
          <td style="width:25%; background-color:#0f172a; border:1px solid #1e293b; border-radius:10px; padding:8px; text-align:center;">
            <div style="color:#64748b; font-size:9px; text-transform:uppercase; font-weight:700;">Pts/Carr.</div>
            <div style="color:#38bdf8; font-size:16px; font-weight:800; margin-top:2px;">{float(p.get('ppr', 0)):.2f}</div>
          </td>
          <td style="width:25%; background-color:#0f172a; border:1px solid #1e293b; border-radius:10px; padding:8px; text-align:center;">
            <div style="color:#64748b; font-size:9px; text-transform:uppercase; font-weight:700;">Global</div>
            <div style="color:#34d399; font-size:13px; font-weight:800; margin-top:4px;">{p.get('wins', 0)}v · {p.get('races_played', 0)}c</div>
          </td>
        </tr>
      </table>

      <div style="background-color:#0f172a; border:1px solid #1e293b; border-radius:10px; padding:10px 12px;">
        <table border="0" cellpadding="0" cellspacing="0" width="100%">
          {_bar_row("🏎️ Velocidad (PPR)", f"{sp_pts:.1f}/55", sp_pct, "#38bdf8")}
          {_bar_row("⚔️ Skill Elo", f"{sk_pts:.1f}/35", sk_pct, "#a855f7")}
          {_bar_row("🏆 Victorias Pond.", f"{wi_pts:.1f}/10", wi_pct, "#10b981")}
        </table>
      </div>

      <div style="margin-top:10px; font-size:11px; color:#94a3b8;">
        🏅 <strong style="color:#e2e8f0;">Logros:</strong> {unlocked_cnt}/{total_cnt} desbloqueados{f' · <span style="color:#cbd5e1;">{badges_str}</span>' if badges_str else ''}
      </div>
      {titles_html}
      {tracks_html}
    </div>
    """

    return card_html, avatar_path


def send_session_summary_emails(
    session: Dict[str, Any],
    template: Dict[str, Any],
    recipients: List[str],
    trigger_type: str = "session_finished",
    banner_file: Optional[Path] = None,
) -> Dict[str, Any]:
    """
    Send personalized session summary emails to each recipient.
    Pre-generates shared session charts (Lugares vs Carreras & Puntos Acumulados) and Elo context once,
    and embeds each player's personalized 'Tarjeta de Jugador' when the email matches a player.
    """
    unique_recipients = []
    seen_emails = set()
    for raw_email in recipients:
        em = (raw_email or "").strip()
        if em and "@" in em and em.lower() not in seen_emails:
            seen_emails.add(em.lower())
            unique_recipients.append(em)

    if not unique_recipients:
        return {"status": "skipped", "message": "No recipients found", "sent_count": 0, "recipients": []}

    # Map lowercase email -> player_id (session players first, then all DB players)
    email_to_pid: Dict[str, int] = {}
    for p in session.get("players", []):
        em = (p.get("email") or "").strip().lower()
        if em and p.get("id") is not None:
            email_to_pid[em] = int(p["id"])

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT id, email FROM players WHERE email IS NOT NULL AND TRIM(email) != ''")
        for r in cursor.fetchall():
            em = (r["email"] or "").strip().lower()
            if em and em not in email_to_pid:
                email_to_pid[em] = int(r["id"])
        conn.close()
    except Exception:
        pass

    # Pre-compute shared Elo context & session/match chart images once
    elo_ctx = _compute_session_elo_context(session)
    points_chart = generate_session_points_chart_image(session)

    shared_images: Dict[str, Path] = {}
    match_position_cids: Dict[int, str] = {}

    if template.get("include_matches", 1):
        for m in session.get("matches", []):
            if m.get("races"):
                m_key = int(m.get("id") or m.get("match_number") or 0)
                m_chart = generate_match_positions_chart_image(m, session)
                if m_chart and m_chart.exists():
                    cid_key = f"match_{m_key}_positions_chart"
                    shared_images[cid_key] = m_chart
                    match_position_cids[m_key] = cid_key

    # Fallback session-wide positions chart only if matches section is disabled
    if not match_position_cids:
        positions_chart = generate_session_positions_chart_image(session)
        if positions_chart and positions_chart.exists():
            shared_images["session_positions_chart"] = positions_chart

    if points_chart and points_chart.exists():
        shared_images["session_points_chart"] = points_chart

    month_name = datetime.now().strftime("%B %Y")
    subject = template.get("subject_template") or "Reporte de Torneo: {{session_title}}"
    subject = subject.replace("{{session_title}}", session.get("title", "Sesión de Juego"))
    subject = subject.replace("{{game_name}}", session.get("game_name", "Videojuego"))
    subject = subject.replace("{{month}}", month_name)

    resolved_banner = banner_file or _resolve_template_banner(template)

    sent_recipients: List[str] = []
    personalized_count = 0

    for recipient in unique_recipients:
        pid = email_to_pid.get(recipient.lower())
        player_card_html = ""
        per_recipient_images = dict(shared_images)

        if pid is not None:
            player_card_html, avatar_path = _render_player_card_html(pid, session, elo_ctx)
            if player_card_html:
                personalized_count += 1
            if avatar_path and avatar_path.exists():
                per_recipient_images["player_avatar"] = avatar_path

        html_body, plain_body = render_session_email(
            session,
            template,
            recipient_player_id=pid,
            elo_ctx=elo_ctx,
            player_card_html=player_card_html,
            has_positions_chart="session_positions_chart" in per_recipient_images,
            has_points_chart="session_points_chart" in per_recipient_images,
            match_position_cids=match_position_cids,
        )

        send_mime_message(
            recipients=[recipient],
            subject=subject,
            html_body=html_body,
            plain_body=plain_body,
            trigger_type=trigger_type,
            banner_file=resolved_banner,
            extra_inline_images=per_recipient_images,
        )
        sent_recipients.append(recipient)

    return {
        "status": "ok",
        "sent_count": len(sent_recipients),
        "personalized_count": personalized_count,
        "recipients": sent_recipients,
    }


def resend_session_email(session_id: int) -> Dict[str, Any]:
    """Manually resend the personalized session summary email for a specific session."""
    from routers.sessions import get_session

    session = get_session(session_id)

    # Pick configured session_finished automation (active first, otherwise any), or fallback defaults
    automations = list_automations()
    sf_autos = [a for a in automations if a.get("trigger_type") == "session_finished"]
    chosen_auto = next((a for a in sf_autos if a.get("is_active")), sf_autos[0] if sf_autos else None)

    template_id = chosen_auto.get("template_id") if chosen_auto else "session_mario_kart"
    template = get_email_template(template_id) or get_email_template("session_mario_kart") or {
        "id": "session_mario_kart",
        "name": "Resumen de Sesión",
        "subject_template": "🏁 Resultados de Sesión: {{session_title}}",
        "banner_url": "static/img/banner_mario_kart.jpg",
        "intro_text": "Resultados oficiales, actualización de Skill Elo y gráficas de la sesión:",
        "include_podium": 1,
        "include_standings": 1,
        "include_matches": 1,
        "include_metrics": 1,
        "footer_text": "Game Scoreboard · Home Assistant Add-on",
    }

    target_recipients = chosen_auto.get("target_recipients", "session_participants") if chosen_auto else "session_participants"
    recipients: List[str] = []
    if target_recipients == "session_participants":
        recipients = [(p.get("email") or "").strip() for p in session.get("players", []) if (p.get("email") or "").strip()]
    elif target_recipients == "all_players":
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT email FROM players WHERE email IS NOT NULL AND TRIM(email) != ''")
        recipients = [(r["email"] or "").strip() for r in cursor.fetchall() if (r["email"] or "").strip()]
        conn.close()
    elif target_recipients == "custom" and chosen_auto:
        raw = chosen_auto.get("custom_emails") or ""
        recipients = [e.strip() for e in raw.split(",") if "@" in e]

    # Fallback to session participants if custom/other list ended up empty
    if not recipients:
        recipients = [(p.get("email") or "").strip() for p in session.get("players", []) if (p.get("email") or "").strip()]

    if not recipients:
        raise ValueError("Ningún jugador de esta sesión tiene correo electrónico configurado.")

    res = send_session_summary_emails(
        session=session,
        template=template,
        recipients=recipients,
        trigger_type="manual_resend",
    )
    res["message"] = f"Correo reenviado a {res['sent_count']} destinatario(s) ({res['personalized_count']} con tarjeta de jugador)."
    return res


def trigger_session_finished_automations(session_id: int):
    """
    Trigger all active automations configured for 'session_finished'.
    """
    from routers.sessions import get_session
    try:
        session = get_session(session_id)
    except Exception as e:
        print(f"[EmailService] Could not load session {session_id}: {e}")
        return

    automations = list_automations()
    session_finished_autos = [a for a in automations if a.get("trigger_type") == "session_finished" and a.get("is_active")]

    for auto in session_finished_autos:
        try:
            execute_automation(auto, context={"session": session})
        except Exception as e:
            print(f"[EmailService] Error executing automation '{auto.get('name')}': {e}")


def format_rule_chip(k: str, v: Any) -> str:
    """Format game settings/rules into styled visual chips with relevant gaming icons."""
    k_lower = str(k).lower()
    v_str = str(v)
    accent = False
    icon = "⚙️"
    if "clase" in k_lower or "cc" in v_str.lower():
        icon = "⚡"
        accent = True
    elif "carrera" in k_lower or "vuelta" in k_lower:
        icon = "🏁"
        accent = True
    elif "vehiculo" in k_lower or "kart" in k_lower or "auto" in k_lower:
        icon = "🏎️"
    elif "cpu" in k_lower or "bot" in k_lower or "ia" in k_lower:
        icon = "🤖"
    elif "objeto" in k_lower or "item" in k_lower:
        icon = "🍌"
    elif "pista" in k_lower or "circuito" in k_lower or "map" in k_lower:
        icon = "🗺️"
    elif "equipo" in k_lower or "team" in k_lower:
        icon = "👥"

    bg = "rgba(99, 102, 241, 0.15)" if accent else "#131f3b"
    border = "rgba(99, 102, 241, 0.35)" if accent else "#1e293b"
    text_color = "#a5b4fc" if accent else "#94a3b8"

    return f'<span style="display: inline-block; background-color: {bg}; border: 1px solid {border}; border-radius: 6px; padding: 2px 7px; margin: 2px 3px; font-size: 10px; font-weight: 500; color: {text_color}; white-space: nowrap;">{icon} {v_str}</span>'


def render_session_email(
    session: Dict[str, Any],
    template: Dict[str, Any],
    recipient_player_id: Optional[int] = None,
    elo_ctx: Optional[Dict[str, Any]] = None,
    player_card_html: Optional[str] = None,
    has_positions_chart: bool = False,
    has_points_chart: bool = False,
    match_position_cids: Optional[Dict[int, str]] = None,
) -> tuple:
    """Render HTML and plain text for session summary with Elo ratings, session charts, and optional Player Card."""
    standings_rows = ""
    podium_html = ""

    standings = session.get("standings", [])
    total_session_races = session.get("total_races") or sum(m.get("race_count", 1) for m in session.get("matches", []))

    if elo_ctx is None:
        elo_ctx = _compute_session_elo_context(session)
    elo_after = elo_ctx.get("after") or {}
    elo_deltas = elo_ctx.get("deltas") or {}

    # Personalized Player Card for the recipient if requested
    if player_card_html is None:
        if recipient_player_id is not None:
            player_card_html, _ = _render_player_card_html(recipient_player_id, session, elo_ctx)
        else:
            player_card_html = ""

    if template.get("include_podium") and len(standings) > 0:
        first = standings[0] if len(standings) > 0 else None
        second = standings[1] if len(standings) > 1 else None
        third = standings[2] if len(standings) > 2 else None

        p1_score = int(first["total_score"]) if first and first["total_score"] == int(first["total_score"]) else (first["total_score"] if first else 0)
        p2_score = int(second["total_score"]) if second and second["total_score"] == int(second["total_score"]) else (second["total_score"] if second else 0)
        p3_score = int(third["total_score"]) if third and third["total_score"] == int(third["total_score"]) else (third["total_score"] if third else 0)

        def _podium_elo_tag(entry: Optional[Dict[str, Any]]) -> str:
            if not entry:
                return ""
            pid = int(entry.get("player_id", -1))
            r_info = elo_after.get(pid)
            if not r_info:
                return ""
            d_info = elo_deltas.get(pid, {})
            d_badge = _format_delta_badge(d_info.get("elo_delta"), is_int=True)
            return f'<div style="margin-top:4px; color:#c084fc; font-size:10px; font-weight:700;">Elo {int(round(r_info["skill_elo"]))}{d_badge}</div>'

        def _podium_medal(entry: Optional[Dict[str, Any]], default_rank: int) -> str:
            r = entry.get("rank", default_rank) if entry else default_rank
            return "🥇" if r == 1 else ("🥈" if r == 2 else ("🥉" if r == 3 else f"{r}º"))

        p1_medal = _podium_medal(first, 1)
        p2_medal = _podium_medal(second, 2)
        p3_medal = _podium_medal(third, 3)

        podium_html = f"""
        <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 16px; margin-bottom: 20px; text-align: center;">
          <h4 style="color: #fbbf24; font-size: 13px; text-transform: uppercase; margin: 0 0 12px 0;">👑 Podio de Honor 👑</h4>
          <table border="0" cellpadding="0" cellspacing="0" width="100%">
            <tr>
              <td style="width: 33%; text-align: center; vertical-align: bottom; padding: 8px;">
                {f'<div style="font-size: 20px;">{p2_medal}</div><strong style="color: #cbd5e1; font-size: 13px; display: block;">{second["name"]}</strong><span style="color: #94a3b8; font-size: 11px;">{p2_score} pts ({second.get("races_played", second["matches_played"])} carr.)</span>{_podium_elo_tag(second)}' if second else ''}
              </td>
              <td style="width: 34%; text-align: center; vertical-align: bottom; padding: 8px; border-left: 1px solid #1e293b; border-right: 1px solid #1e293b;">
                {f'<div style="font-size: 28px;">{p1_medal}</div><strong style="color: #fbbf24; font-size: 15px; display: block;">{first["name"]}</strong><span style="color: #fde68a; font-size: 12px; font-weight: bold;">{p1_score} pts ({first["wins"]} vic · {first.get("races_played", first["matches_played"])} carr.)</span>{_podium_elo_tag(first)}' if first else ''}
              </td>
              <td style="width: 33%; text-align: center; vertical-align: bottom; padding: 8px;">
                {f'<div style="font-size: 20px;">{p3_medal}</div><strong style="color: #d97706; font-size: 13px; display: block;">{third["name"]}</strong><span style="color: #94a3b8; font-size: 11px;">{p3_score} pts ({third.get("races_played", third["matches_played"])} carr.)</span>{_podium_elo_tag(third)}' if third else ''}
              </td>
            </tr>
          </table>
        </div>
        """

    if template.get("include_standings"):
        for idx, st in enumerate(standings, start=1):
            rank = st.get("rank", idx)
            medal = "🥇" if rank == 1 else ("🥈" if rank == 2 else ("🥉" if rank == 3 else f"{rank}º"))
            st_score = int(st["total_score"]) if st["total_score"] == int(st["total_score"]) else st["total_score"]
            races_val = st.get("races_played", st.get("matches_played", 0))
            pid = int(st.get("player_id", -1))
            r_info = elo_after.get(pid)
            d_info = elo_deltas.get(pid, {})

            if r_info:
                rating_cell = f'<strong style="color:#818cf8; font-size:12px;">{float(r_info["rating"]):.1f}</strong>{_format_delta_badge(d_info.get("rating_delta"), is_int=False)}'
                elo_cell = f'<strong style="color:#c084fc; font-size:12px;">{int(round(r_info["skill_elo"]))}</strong>{_format_delta_badge(d_info.get("elo_delta"), is_int=True)}'
            else:
                rating_cell = '<span style="color:#64748b; font-size:11px;">—</span>'
                elo_cell = '<span style="color:#64748b; font-size:11px;">1500</span>'

            highlight_row = "background-color: rgba(99, 102, 241, 0.08);" if (recipient_player_id is not None and pid == int(recipient_player_id)) else ""
            standings_rows += f"""
            <tr style="border-bottom: 1px solid #1e293b; {highlight_row}">
              <td style="padding: 9px 6px; font-weight: bold; font-size: 13px; text-align: center; color: #fbbf24;">{medal}</td>
              <td style="padding: 9px 6px;">
                <strong style="color: #ffffff; font-size: 12px;">{st['name']}</strong>
                <span style="color: #818cf8; font-size: 10px; display: block;">@{st.get('nickname') or ''} · {st['wins']} vic · {races_val}c</span>
              </td>
              <td style="padding: 9px 6px; text-align: center;">{rating_cell}</td>
              <td style="padding: 9px 6px; text-align: center;">{elo_cell}</td>
              <td style="padding: 9px 8px; text-align: right; color: #fbbf24; font-weight: 800; font-size: 14px;">{st_score} pts</td>
            </tr>
            """

    # Session Charts Section (Lugares vs Carreras & Puntos Acumulados)
    charts_html = ""
    if has_positions_chart or has_points_chart:
        pos_img_html = (
            """
            <div style="margin-bottom: 14px;">
              <div style="color: #38bdf8; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-bottom: 6px;">🏁 Lugares vs Carreras</div>
              <img src="cid:session_positions_chart" alt="Gráfica de Lugares vs Carreras" width="552" style="width: 100%; max-width: 552px; height: auto; border-radius: 12px; border: 1px solid #1e293b; display: block; margin: 0 auto;" />
            </div>
            """
            if has_positions_chart
            else ""
        )
        pts_img_html = (
            """
            <div>
              <div style="color: #a5b4fc; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-bottom: 6px;">📈 Evolución de Puntos Acumulados</div>
              <img src="cid:session_points_chart" alt="Gráfica de Puntos Acumulados" width="552" style="width: 100%; max-width: 552px; height: auto; border-radius: 12px; border: 1px solid #1e293b; display: block; margin: 0 auto;" />
            </div>
            """
            if has_points_chart
            else ""
        )
        charts_html = f"""
        <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 14px; margin-bottom: 20px;">
          <h3 style="color: #e2e8f0; font-size: 12px; text-transform: uppercase; margin: 0 0 10px 0;">📉 Gráficas de la Sesión</h3>
          {pos_img_html}
          {pts_img_html}
        </div>
        """

    matches_html = ""
    if template.get("include_matches"):
        for m in session.get("matches", []):
            is_practice = bool(m.get("is_practice"))
            type_badge = "Práctica" if is_practice else "Oficial"
            badge_style = "background-color: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.35); color: #fbbf24;" if is_practice else "background-color: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.35); color: #34d399;"
            m_races = m.get("race_count") or (int(re.search(r'\d+', str(m.get("rule_values", {}).get("carreras", "1"))).group(0)) if re.search(r'\d+', str(m.get("rule_values", {}).get("carreras", "1"))) else 1)

            # Visual chips for rules
            rule_chips = []
            for k, v in m.get("rule_values", {}).items():
                if v:
                    rule_chips.append(format_rule_chip(k, v))
            rules_html = f'<div style="padding: 8px 12px 10px 12px; background-color: #0b1329;">{" ".join(rule_chips)}</div>' if rule_chips else ""

            # Player scores mini-table
            scores_rows_html = ""
            for sc in m.get("scores", []):
                rank = sc.get("rank_position", 1)
                medal = "🥇" if rank == 1 else ("🥈" if rank == 2 else ("🥉" if rank == 3 else f"{rank}º"))

                sc_val = sc.get("score", 0)
                formatted_score = int(sc_val) if sc_val == int(sc_val) else sc_val

                # Character / Kart badge
                char_badge = ""
                if template.get("include_metrics") and sc.get("metrics"):
                    char_name = sc["metrics"].get("character")
                    kart_name = sc["metrics"].get("kart")
                    if char_name:
                        char_text = f"🏎️ {char_name}" + (f" · {kart_name}" if kart_name else "")
                        char_badge = f'<span style="display: inline-block; margin-left: 8px; background-color: rgba(99, 102, 241, 0.15); border: 1px solid rgba(99, 102, 241, 0.3); border-radius: 6px; padding: 2px 7px; font-size: 11px; font-weight: 600; color: #a5b4fc;">{char_text}</span>'

                nick_str = f'<span style="color: #64748b; font-size: 11px; margin-left: 4px;">@{sc["player_nickname"]}</span>' if sc.get("player_nickname") else ""
                rank_color = "#fbbf24" if rank == 1 else ("#cbd5e1" if rank == 2 else ("#d97706" if rank == 3 else "#94a3b8"))
                score_color = "#fbbf24" if rank == 1 else "#f8fafc"
                row_bg = "background-color: rgba(251, 191, 36, 0.04);" if rank == 1 else ""

                scores_rows_html += f"""
                <tr style="border-top: 1px solid #14203d; {row_bg}">
                  <td style="padding: 9px 12px; width: 44px; text-align: center; font-weight: bold; font-size: {'15px' if rank <= 3 else '12px'}; color: {rank_color};">
                    {medal}
                  </td>
                  <td style="padding: 9px 8px; text-align: left;">
                    <strong style="color: #ffffff; font-size: 13px;">{sc['player_name']}</strong>
                    {nick_str}
                    {char_badge}
                  </td>
                  <td style="padding: 9px 14px; text-align: right; width: 90px;">
                    <strong style="color: {score_color}; font-size: 13px; font-weight: 800;">{formatted_score}</strong>
                    <span style="color: #64748b; font-size: 10px;">pts</span>
                  </td>
                </tr>
                """

            races_summary_html = ""
            if m.get("races"):
                m_key = int(m.get("id") or m.get("match_number") or 0)
                cid_key = (match_position_cids or {}).get(m_key)
                if cid_key:
                    races_summary_html = f"""
                    <div style="padding: 10px 12px 12px 12px; border-top: 1px solid #14203d; background-color: #080e1f;">
                      <div style="color: #38bdf8; font-size: 10px; font-weight: 700; text-transform: uppercase; margin-bottom: 6px;">🏁 Lugares vs Carreras ({len(m['races'])} carreras)</div>
                      <img src="cid:{cid_key}" alt="Gráfica de Lugares vs Carreras - Partida #{m['match_number']}" width="526" style="width: 100%; max-width: 526px; height: auto; border-radius: 10px; border: 1px solid #1e293b; display: block; margin: 0 auto;" />
                    </div>
                    """

            matches_html += f"""
            <div style="background-color: #0b1329; border: 1px solid #1e293b; border-radius: 14px; margin-bottom: 14px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.25);">
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #0f1b38; border-bottom: 1px solid #1e293b;">
                <tr>
                  <td style="padding: 10px 14px;">
                    <span style="color: #ffffff; font-weight: 800; font-size: 13px;">🏁 Partida #{m['match_number']}</span>
                    <span style="color: #818cf8; font-size: 11px; margin-left: 6px;">({m.get('match_type', 'Partida')})</span>
                    <span style="color: #38bdf8; font-size: 11px; margin-left: 6px; font-weight: 600;">· {m_races} carreras</span>
                  </td>
                  <td style="padding: 10px 14px; text-align: right;">
                    <span style="display: inline-block; padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700; text-transform: uppercase; {badge_style}">
                      {type_badge}
                    </span>
                  </td>
                </tr>
              </table>
              {rules_html}
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tbody>
                  {scores_rows_html}
                </tbody>
              </table>
              {races_summary_html}
            </div>
            """

    html = f"""
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>{session['title']}</title>
    </head>
    <body style="margin: 0; padding: 20px; background-color: #020617; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f8fafc;">
      <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #0f172a; border: 1px solid #1e293b; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
        <tr>
          <td style="padding: 0; text-align: center; background-color: #090d16;">
            <img src="cid:tournament_banner" alt="Game Scoreboard" width="600" style="width: 100%; max-width: 600px; height: auto; display: block; border-top-left-radius: 20px; border-top-right-radius: 20px; margin: 0 auto;" />
          </td>
        </tr>
        <tr>
          <td style="padding: 24px;">
            <div style="color: #818cf8; font-size: 12px; font-weight: bold; text-transform: uppercase; margin-bottom: 4px;">
              {session.get('game_icon', '🎮')} {session.get('game_name', 'Videojuego')}
            </div>
            <h1 style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 0 0 6px 0;">
              {session['title']}
            </h1>
            <div style="display: inline-block; background-color: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 8px; padding: 4px 10px; margin-bottom: 14px; font-size: 11px; color: #38bdf8; font-weight: 600;">
              🏁 {total_session_races} carreras disputadas en la sesión
            </div>
            <p style="color: #94a3b8; font-size: 13px; line-height: 1.5; margin: 0 0 18px 0;">
              {template.get('intro_text', 'Resultados oficiales de la sesión:')}
            </p>

            {player_card_html}

            {podium_html}

            {f'''
            <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 14px; margin-bottom: 20px;">
              <h3 style="color: #e2e8f0; font-size: 12px; text-transform: uppercase; margin: 0 0 10px 0;">📊 Tabla de Puntuaciones & Skill Elo</h3>
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <thead>
                  <tr style="border-bottom: 1px solid #1e293b; color: #64748b; font-size: 10px; text-transform: uppercase;">
                    <th style="padding: 6px 6px; text-align: center; width: 32px;">Pos</th>
                    <th style="padding: 6px 6px; text-align: left;">Jugador</th>
                    <th style="padding: 6px 6px; text-align: center; color: #818cf8;">Rating</th>
                    <th style="padding: 6px 6px; text-align: center; color: #c084fc;">Skill Elo</th>
                    <th style="padding: 6px 8px; text-align: right;">Puntos</th>
                  </tr>
                </thead>
                <tbody>
                  {standings_rows}
                </tbody>
              </table>
            </div>
            ''' if template.get("include_standings") else ''}

            {charts_html}

            {f'''
            <h3 style="color: #e2e8f0; font-size: 12px; text-transform: uppercase; margin: 0 0 10px 0;">📜 Historial de Partidas</h3>
            {matches_html}
            ''' if template.get("include_matches") and matches_html else ''}

            <p style="color: #64748b; font-size: 11px; text-align: center; margin: 24px 0 0 0; border-top: 1px solid #1e293b; padding-top: 14px;">
              {template.get('footer_text', 'Game Scoreboard · Home Assistant Add-on')}
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
    """

    plain_lines = [f"Resultados de Sesión: {session['title']} ({total_session_races} carreras disputadas)"]
    for st in standings:
        pid = int(st.get("player_id", -1))
        r_info = elo_after.get(pid)
        elo_txt = f" | Rating {float(r_info['rating']):.1f} | Elo {int(round(r_info['skill_elo']))}" if r_info else ""
        plain_lines.append(
            f"{st['name']}: {st['total_score']} pts ({st['wins']} vic · {st.get('races_played', st['matches_played'])} carreras){elo_txt}"
        )
    plain = "\n".join(plain_lines)
    return html, plain


def render_global_digest_email(template: Dict[str, Any], content_type: str) -> tuple:
    """Render global leaderboard or monthly digest."""
    from routers.stats import get_leaderboard
    lb = get_leaderboard(include_practice=False)

    rows_html = ""
    for idx, p in enumerate(lb, start=1):
        medal = "🥇" if idx == 1 else ("🥈" if idx == 2 else ("🥉" if idx == 3 else f"{idx}º"))
        rows_html += f"""
        <tr style="border-bottom: 1px solid #1e293b;">
          <td style="padding: 8px 12px; text-align: center; font-weight: bold; color: #fbbf24;">{medal}</td>
          <td style="padding: 8px 12px; color: #ffffff; font-size: 13px;"><strong>{p['name']}</strong> (@{p.get('nickname') or ''})</td>
          <td style="padding: 8px 12px; text-align: center; color: #10b981; font-weight: bold;">{p['wins']}</td>
          <td style="padding: 8px 12px; text-align: center; color: #94a3b8;">{p['matches_played']}</td>
          <td style="padding: 8px 12px; text-align: center; color: #f59e0b;">{p['win_rate']}%</td>
          <td style="padding: 8px 12px; text-align: right; color: #fbbf24; font-weight: bold;">{p['total_score']} pts</td>
        </tr>
        """

    title = "Resumen Mensual de Campeonatos" if content_type == "monthly_summary" else "Leaderboard Global"
    html = f"""
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>{title}</title>
    </head>
    <body style="margin: 0; padding: 20px; background-color: #020617; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f8fafc;">
      <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #0f172a; border: 1px solid #1e293b; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
        <tr>
          <td style="padding: 0; text-align: center; background-color: #090d16;">
            <img src="cid:tournament_banner" alt="Game Scoreboard" width="600" style="width: 100%; max-width: 600px; height: auto; display: block; border-top-left-radius: 20px; border-top-right-radius: 20px; margin: 0 auto;" />
          </td>
        </tr>
        <tr>
          <td style="padding: 24px;">
            <h1 style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 0 0 8px 0;">{title}</h1>
            <p style="color: #94a3b8; font-size: 13px; margin: 0 0 18px 0;">{template.get('intro_text', 'Estado del campeonato global:')}</p>

            <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 14px; margin-bottom: 20px;">
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <thead>
                  <tr style="border-bottom: 1px solid #1e293b; color: #64748b; font-size: 11px; text-transform: uppercase;">
                    <th style="padding: 6px 12px; text-align: center;">Pos</th>
                    <th style="padding: 6px 12px; text-align: left;">Jugador</th>
                    <th style="padding: 6px 12px; text-align: center;">Vic</th>
                    <th style="padding: 6px 12px; text-align: center;">Partidas</th>
                    <th style="padding: 6px 12px; text-align: center;">Win%</th>
                    <th style="padding: 6px 12px; text-align: right;">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {rows_html}
                </tbody>
              </table>
            </div>

            <p style="color: #64748b; font-size: 11px; text-align: center; margin: 24px 0 0 0; border-top: 1px solid #1e293b; padding-top: 14px;">
              {template.get('footer_text', 'Game Scoreboard · Home Assistant Add-on')}
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
    """

    plain = f"{title}\n" + "\n".join([f"{p['name']}: {p['wins']} vic, {p['total_score']} pts" for p in lb])
    return html, plain


def generate_evolution_chart_image(timeline: List[Dict[str, Any]], players_map: Dict[int, Dict[str, Any]], title: str = "Evolución de Puntos por Partida") -> Optional[Path]:
    """Generate high-contrast dark-mode evolution line chart for emails using Pillow."""
    if not timeline:
        return None

    try:
        from PIL import Image, ImageDraw

        w, h = 1000, 440
        img = Image.new("RGB", (w, h), color="#0b1329")
        draw = ImageDraw.Draw(img)

        pad_left, pad_right, pad_top, pad_bottom = 65, 45, 65, 55
        plot_w = w - pad_left - pad_right
        plot_h = h - pad_top - pad_bottom

        # Background plot area
        draw.rounded_rectangle([(pad_left, pad_top), (w - pad_right, h - pad_bottom)], radius=12, fill="#0f172a", outline="#1e293b", width=1)

        # Title
        draw.text((pad_left, 22), f"📈 {title}", fill="#ffffff")

        vibrant_palette = ["#6366f1", "#ec4899", "#10b981", "#f59e0b", "#38bdf8", "#a855f7", "#ef4444"]

        participating_ids = set()
        for t in timeline:
            for p_str in t.get("scores", {}).keys():
                participating_ids.add(int(p_str))

        if not participating_ids:
            return None

        player_lines = {}
        for idx, p_id in enumerate(participating_ids):
            p_info = players_map.get(p_id, {})
            p_name = p_info.get("nickname") or p_info.get("name") or f"P{p_id}"
            color = p_info.get("color_hex") or vibrant_palette[idx % len(vibrant_palette)]

            pts = []
            for t in timeline:
                sc_info = t.get("scores", {}).get(str(p_id))
                pts.append(float(sc_info["score"]) if sc_info else 0.0)
            player_lines[p_id] = {
                "name": p_name,
                "color": color,
                "points": pts,
                "max": max(pts) if pts else 0
            }

        max_score = max([max(pl["points"]) for pl in player_lines.values()] + [10.0])
        max_y_val = max(100.0, ((int(max_score) // 50) + 1) * 50.0)

        # Horizontal grid lines
        for step in range(5):
            val = (max_y_val / 4) * step
            y_pos = pad_top + plot_h - int((val / max_y_val) * plot_h)
            draw.line([(pad_left, y_pos), (w - pad_right, y_pos)], fill="#1e293b", width=1)
            draw.text((pad_left - 45, y_pos - 7), f"{int(val)}", fill="#64748b")

        n_pts = len(timeline)
        xs = [pad_left + int(i * plot_w / max(1, n_pts - 1)) for i in range(n_pts)] if n_pts > 1 else [pad_left + plot_w // 2]

        def get_y(val):
            return pad_top + plot_h - int((val / max_y_val) * plot_h)

        leg_idx = 0
        for p_id, pl in player_lines.items():
            pts = pl["points"]
            c = pl["color"]

            if n_pts > 1:
                for i in range(n_pts - 1):
                    draw.line([(xs[i], get_y(pts[i])), (xs[i+1], get_y(pts[i+1]))], fill=c, width=3)

            for i in range(n_pts):
                cx, cy = xs[i], get_y(pts[i])
                draw.ellipse([(cx - 4, cy - 4), (cx + 4, cy + 4)], fill=c, outline="#ffffff", width=1)

            lx = 380 + (leg_idx * 140)
            if lx + 110 < w:
                draw.rounded_rectangle([(lx, 24), (lx + 10, 34)], radius=3, fill=c)
                draw.text((lx + 15, 22), pl["name"][:11], fill="#cbd5e1")
                leg_idx += 1

        step_x = max(1, n_pts // 6)
        for i in range(0, n_pts, step_x):
            lbl = timeline[i].get("label", f"#{i+1}")
            draw.text((xs[i] - 12, h - pad_bottom + 10), lbl, fill="#64748b")

        out_path = BASE_DIR / "static" / "img" / "cache_monthly_chart.png"
        img.save(out_path, "PNG", optimize=True)
        return out_path
    except Exception as e:
        print(f"[EmailService] Could not generate chart image: {e}")
        return None


def render_monthly_mario_kart_email(template: Dict[str, Any], month: Optional[str] = None) -> tuple:
    """Render Mario Kart Monthly Digest with KPIs, podium, inline evolution chart, standings and character meta."""
    from routers.stats import get_timeline, get_leaderboard

    current_month_str = month or datetime.now().strftime("%Y-%m")
    try:
        month_display = datetime.strptime(current_month_str, "%Y-%m").strftime("%B %Y")
    except Exception:
        month_display = current_month_str

    timeline_data = get_timeline(game_id="mario_kart", include_practice=False, month=current_month_str)
    timeline = timeline_data.get("timeline", [])
    players_map = timeline_data.get("players", {})
    record_score = timeline_data.get("record_score")
    char_stats = timeline_data.get("character_stats", [])
    total_matches = timeline_data.get("total_matches", 0)

    # Leaderboard for the month / game
    lb = get_leaderboard(game_id="mario_kart_8", include_practice=False)

    # Generate Chart
    chart_file = generate_evolution_chart_image(
        timeline=timeline,
        players_map=players_map,
        title=f"Evolución de Puntos - Mario Kart 8 ({month_display})"
    )

    # 1. KPIs
    top_winner = lb[0] if lb else None
    top_char = char_stats[0] if char_stats else None
    monthly_races = timeline_data.get("total_races", 0)
    all_time_races = sum(p.get("races_played", 0) for p in lb)

    kpis_html = f"""
    <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 14px; margin-bottom: 20px;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
          <td style="width: 25%; text-align: center; padding: 6px; border-right: 1px solid #1e293b;">
            <div style="color: #64748b; font-size: 10px; text-transform: uppercase; font-weight: bold;">🏁 Carreras Mes</div>
            <div style="color: #ffffff; font-size: 18px; font-weight: 800; margin-top: 2px;">{monthly_races}</div>
            <div style="color: #38bdf8; font-size: 10px; font-weight: 600;">{total_matches} partidas</div>
            <div style="color: #64748b; font-size: 9px; margin-top: 1px;">{all_time_races} carr. históricas</div>
          </td>
          <td style="width: 25%; text-align: center; padding: 6px; border-right: 1px solid #1e293b;">
            <div style="color: #64748b; font-size: 10px; text-transform: uppercase; font-weight: bold;">🏆 Líder</div>
            <div style="color: #fbbf24; font-size: 16px; font-weight: 800; margin-top: 2px;">{top_winner['name'] if top_winner else '-'}</div>
            <div style="color: #94a3b8; font-size: 10px;">{top_winner['wins'] if top_winner else 0} vic ({top_winner['win_rate'] if top_winner else 0}%)</div>
          </td>
          <td style="width: 25%; text-align: center; padding: 6px; border-right: 1px solid #1e293b;">
            <div style="color: #64748b; font-size: 10px; text-transform: uppercase; font-weight: bold;">⚡ Récord Partida</div>
            <div style="color: #38bdf8; font-size: 16px; font-weight: 800; margin-top: 2px;">{int(record_score['score']) if record_score else 0} pts</div>
            <div style="color: #94a3b8; font-size: 10px;">{record_score['player_name'] if record_score else '-'}</div>
          </td>
          <td style="width: 25%; text-align: center; padding: 6px;">
            <div style="color: #64748b; font-size: 10px; text-transform: uppercase; font-weight: bold;">🏎️ Meta Personaje</div>
            <div style="color: #ec4899; font-size: 15px; font-weight: 800; margin-top: 2px;">{top_char['character'] if top_char else '-'}</div>
            <div style="color: #94a3b8; font-size: 10px;">{top_char['wins'] if top_char else 0} vic ({top_char['win_rate'] if top_char else 0}%)</div>
          </td>
        </tr>
      </table>
    </div>
    """

    # 2. Podium
    podium_html = ""
    if template.get("include_podium") and len(lb) > 0:
        p1 = lb[0] if len(lb) > 0 else None
        p2 = lb[1] if len(lb) > 1 else None
        p3 = lb[2] if len(lb) > 2 else None
        podium_html = f"""
        <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 16px; margin-bottom: 20px; text-align: center;">
          <h4 style="color: #fbbf24; font-size: 13px; text-transform: uppercase; margin: 0 0 12px 0;">👑 Podio del Mes 👑</h4>
          <table border="0" cellpadding="0" cellspacing="0" width="100%">
            <tr>
              <td style="width: 33%; text-align: center; vertical-align: bottom; padding: 8px;">
                {f'<div style="font-size: 20px;">🥈</div><strong style="color: #cbd5e1; font-size: 13px; display: block;">{p2["name"]}</strong><span style="color: #94a3b8; font-size: 11px;">{int(p2["total_score"])} pts ({p2.get("monthly_races", p2["matches_played"])} carr.)</span>' if p2 else ''}
              </td>
              <td style="width: 34%; text-align: center; vertical-align: bottom; padding: 8px; border-left: 1px solid #1e293b; border-right: 1px solid #1e293b;">
                {f'<div style="font-size: 28px;">🥇</div><strong style="color: #fbbf24; font-size: 15px; display: block;">{p1["name"]}</strong><span style="color: #fde68a; font-size: 12px; font-weight: bold;">{int(p1["total_score"])} pts ({p1["wins"]} vic · {p1.get("monthly_races", p1["matches_played"])} carr.)</span>' if p1 else ''}
              </td>
              <td style="width: 33%; text-align: center; vertical-align: bottom; padding: 8px;">
                {f'<div style="font-size: 20px;">🥉</div><strong style="color: #d97706; font-size: 13px; display: block;">{p3["name"]}</strong><span style="color: #94a3b8; font-size: 11px;">{int(p3["total_score"])} pts ({p3.get("monthly_races", p3["matches_played"])} carr.)</span>' if p3 else ''}
              </td>
            </tr>
          </table>
        </div>
        """

    # 3. Evolution Chart HTML
    chart_html = ""
    if chart_file and chart_file.exists():
        chart_html = f"""
        <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 14px; margin-bottom: 20px; text-align: center;">
          <h3 style="color: #e2e8f0; font-size: 12px; text-transform: uppercase; margin: 0 0 10px 0; text-align: left;">📈 Evolución de Puntos vs Tiempo</h3>
          <img src="cid:monthly_chart" alt="Evolución vs Tiempo" width="550" style="width: 100%; max-width: 550px; height: auto; display: block; border-radius: 10px; margin: 0 auto;" />
        </div>
        """
    else:
        chart_html = """
        <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 16px; margin-bottom: 20px; text-align: center;">
          <h3 style="color: #e2e8f0; font-size: 12px; text-transform: uppercase; margin: 0 0 6px 0; text-align: left;">📈 Evolución de Puntos vs Tiempo</h3>
          <p style="color: #64748b; font-size: 12px; margin: 0;">Se registrará la gráfica de evolución a medida que jueguen partidas oficiales en el mes.</p>
        </div>
        """

    # 4. Standings rows
    standings_rows = ""
    if template.get("include_standings"):
        for idx, p in enumerate(lb, start=1):
            medal = "🥇" if idx == 1 else ("🥈" if idx == 2 else ("🥉" if idx == 3 else f"{idx}º"))
            m_races = p.get('monthly_races', p['matches_played'])
            t_races = p.get('races_played', p['matches_played'])
            standings_rows += f"""
            <tr style="border-bottom: 1px solid #1e293b;">
              <td style="padding: 8px 6px; text-align: center; font-weight: bold; color: #fbbf24;">{medal}</td>
              <td style="padding: 8px 8px; color: #ffffff; font-size: 13px;"><strong>{p['name']}</strong> <span style="color: #64748b; font-size: 11px;">@{p.get('nickname') or ''}</span></td>
              <td style="padding: 8px 6px; text-align: center; color: #10b981; font-weight: bold;">{p['wins']}</td>
              <td style="padding: 8px 6px; text-align: center; color: #94a3b8;">{p['matches_played']}</td>
              <td style="padding: 8px 6px; text-align: center; color: #38bdf8; font-weight: bold;">{m_races}</td>
              <td style="padding: 8px 6px; text-align: center; color: #818cf8; font-weight: bold;">{t_races}</td>
              <td style="padding: 8px 6px; text-align: center; color: #f59e0b;">{p['win_rate']}%</td>
              <td style="padding: 8px 10px; text-align: right; color: #fbbf24; font-weight: 800;">{int(p['total_score'])} pts</td>
            </tr>
            """

    # 5. Characters meta table
    meta_rows = ""
    if template.get("include_metrics") and char_stats:
        for idx, c in enumerate(char_stats[:6], start=1):
            meta_rows += f"""
            <tr style="border-bottom: 1px solid #14203d;">
              <td style="padding: 7px 10px; color: #ffffff; font-size: 12px;"><strong>🏎️ {c['character']}</strong></td>
              <td style="padding: 7px 10px; text-align: center; color: #cbd5e1; font-size: 12px;">{c['picks']}</td>
              <td style="padding: 7px 10px; text-align: center; color: #10b981; font-weight: bold; font-size: 12px;">{c['wins']}</td>
              <td style="padding: 7px 10px; text-align: right; color: #a5b4fc; font-weight: bold; font-size: 12px;">{c['win_rate']}%</td>
            </tr>
            """

    meta_section = f"""
    <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 14px; margin-bottom: 20px;">
      <h3 style="color: #e2e8f0; font-size: 12px; text-transform: uppercase; margin: 0 0 10px 0;">🏎️ Meta del Mes: Personajes Más Efectivos</h3>
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <thead>
          <tr style="border-bottom: 1px solid #1e293b; color: #64748b; font-size: 10px; text-transform: uppercase;">
            <th style="padding: 6px 10px; text-align: left;">Personaje</th>
            <th style="padding: 6px 10px; text-align: center;">Carreras</th>
            <th style="padding: 6px 10px; text-align: center;">Victorias</th>
            <th style="padding: 6px 10px; text-align: right;">Efectividad (Win%)</th>
          </tr>
        </thead>
        <tbody>
          {meta_rows}
        </tbody>
      </table>
    </div>
    """ if meta_rows else ""

    # Assemble HTML
    html = f"""
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Resumen Mensual Mario Kart 8</title>
    </head>
    <body style="margin: 0; padding: 20px; background-color: #020617; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f8fafc;">
      <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #0f172a; border: 1px solid #1e293b; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
        <tr>
          <td style="padding: 0; text-align: center; background-color: #090d16;">
            <img src="cid:tournament_banner" alt="Mario Kart 8 Deluxe" width="600" style="width: 100%; max-width: 600px; height: auto; display: block; border-top-left-radius: 20px; border-top-right-radius: 20px; margin: 0 auto;" />
          </td>
        </tr>
        <tr>
          <td style="padding: 24px;">
            <div style="color: #818cf8; font-size: 12px; font-weight: bold; text-transform: uppercase; margin-bottom: 4px;">
              🏁 Resumen Mensual · {month_display}
            </div>
            <h1 style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 0 0 6px 0;">
              Mario Kart 8 Deluxe Championship
            </h1>
            <p style="color: #94a3b8; font-size: 13px; line-height: 1.5; margin: 0 0 18px 0;">
              {template.get('intro_text', 'Resumen mensual con estadísticas, podio, evolución y análisis meta:')}
            </p>

            {kpis_html}

            {podium_html}

            {chart_html}

            {f'''
            <div style="background-color: #090d16; border: 1px solid #1e293b; border-radius: 14px; padding: 14px; margin-bottom: 20px;">
              <h3 style="color: #e2e8f0; font-size: 12px; text-transform: uppercase; margin: 0 0 10px 0;">📊 Tabla Acumulada del Mes</h3>
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <thead>
                  <tr style="border-bottom: 1px solid #1e293b; color: #64748b; font-size: 10px; text-transform: uppercase;">
                    <th style="padding: 6px 6px; text-align: center; width: 32px;">Pos</th>
                    <th style="padding: 6px 8px; text-align: left;">Jugador</th>
                    <th style="padding: 6px 6px; text-align: center;">Vic</th>
                    <th style="padding: 6px 6px; text-align: center;">Partidas</th>
                    <th style="padding: 6px 6px; text-align: center; color: #38bdf8;">Carreras (Mes)</th>
                    <th style="padding: 6px 6px; text-align: center; color: #818cf8;">Carreras (Total)</th>
                    <th style="padding: 6px 6px; text-align: center;">Win%</th>
                    <th style="padding: 6px 10px; text-align: right;">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {standings_rows}
                </tbody>
              </table>
            </div>
            ''' if standings_rows else ''}

            {meta_section}

            <p style="color: #64748b; font-size: 11px; text-align: center; margin: 24px 0 0 0; border-top: 1px solid #1e293b; padding-top: 14px;">
              {template.get('footer_text', 'Game Scoreboard · Torneo de Amigos')}
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
    """

    plain = f"Resumen Mensual Mario Kart 8 ({month_display}) - {monthly_races} carreras este mes ({all_time_races} históricas)\n" + "\n".join([f"{p['name']}: {p['wins']} vic, {p.get('monthly_races', p['matches_played'])} carreras este mes ({p.get('races_played', p['matches_played'])} tot.), {int(p['total_score'])} pts" for p in lb])
    return html, plain, chart_file
