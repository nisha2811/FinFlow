"""Outbound email: HTML templates, direct delivery, and a durable outbox."""
import html
import logging
import uuid
import base64
import httpx
# from email.message import EmailMessage
# from email.utils import formataddr

import aiosmtplib
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.time import utcnow

logger = logging.getLogger("expense_management")

PREF_BY_KIND = {
    "decision": "email_on_decision",
    "approval": "email_on_approval_needed",
    "comment": "email_on_comment",
    "digest": "email_digest",
    "monthly": "email_monthly_report",
}


def render(heading: str, paragraphs: list[str], button_label: str | None = None, button_link: str | None = None, rows: list[tuple[str, str]] | None = None) -> str:
    body = "".join(f'<p style="color:#475569;line-height:1.7;margin:0 0 14px">{p}</p>' for p in paragraphs)
    table = ""
    if rows:
        cells = "".join(
            f'<tr><td style="padding:8px 0;color:#64748b;font-size:13px">{html.escape(k)}</td>'
            f'<td style="padding:8px 0;text-align:right;font-weight:600;color:#0f172a;font-size:13px">{html.escape(v)}</td></tr>'
            for k, v in rows
        )
        table = f'<table width="100%" style="border-top:1px solid #e2e8f0;border-collapse:collapse;margin:8px 0 18px">{cells}</table>'
    button = ""
    if button_label and button_link:
        button = (
            f'<div style="text-align:center;margin:26px 0"><a href="{html.escape(button_link)}" '
            'style="background:linear-gradient(135deg,#4f46e5,#2563eb);color:#fff;text-decoration:none;font-weight:600;'
            f'font-size:14px;display:inline-block;padding:13px 28px;border-radius:12px">{html.escape(button_label)}</a></div>'
        )
    return f"""
    <html><body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
      <div style="max-width:560px;margin:auto;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 10px 30px rgba(15,23,42,.08)">
        <div style="background:linear-gradient(135deg,#312e81,#4f46e5,#2563eb);padding:26px;text-align:center;color:#fff">
          <div style="font-size:26px;font-weight:700">FinFlow</div>
          <div style="font-size:12px;opacity:.85;margin-top:4px">Expense Management Suite</div>
        </div>
        <div style="padding:28px">
          <h2 style="margin:0 0 14px;color:#0f172a;font-size:20px">{html.escape(heading)}</h2>
          {body}{table}{button}
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">
          <p style="color:#94a3b8;font-size:12px;text-align:center;margin:0">You can change email preferences in your FinFlow profile.</p>
        </div>
      </div>
    </body></html>"""


# async def deliver(to: str, subject: str, html_body: str, attachment: tuple[str, bytes] | None = None) -> bool:
#     if not settings.mail_enabled:
#         logger.warning("Mail is not configured; skipped email '%s'.", subject)
#         return False
#     message = EmailMessage()
#     message["From"] = formataddr((settings.MAIL_FROM_NAME, settings.MAIL_FROM))
#     message["To"] = to
#     message["Subject"] = subject
#     message.set_content("Open this message in an HTML-capable email client.")
#     message.add_alternative(html_body, subtype="html")
#     if attachment:
#         name, data = attachment
#         message.add_attachment(data, maintype="application", subtype="vnd.openxmlformats-officedocument.spreadsheetml.sheet", filename=name)
#     try:
#         await aiosmtplib.send(
#             message,
#             hostname=settings.MAIL_SERVER,
#             port=settings.MAIL_PORT,
#             username=settings.MAIL_USERNAME,
#             password=settings.MAIL_PASSWORD,
#             start_tls=settings.MAIL_STARTTLS and not settings.MAIL_SSL_TLS,
#             use_tls=settings.MAIL_SSL_TLS,
#             timeout=20,
#         )
#         return True
#     except Exception:  # noqa: BLE001 - mail problems must never break a request
#         logger.exception("Failed to send email '%s'", subject)
#         return False

async def deliver(
    to: str,
    subject: str,
    html_body: str,
    attachment: tuple[str, bytes] | None = None,
) -> bool:
    """
    Send transactional emails through Brevo HTTPS API.
    Works on Render without outbound SMTP access.
    """
    if not settings.mail_enabled:
        logger.error(
            "Brevo email is not configured. Email skipped: %s",
            subject,
        )
        return False

    payload = {
        "sender": {
            "name": settings.MAIL_FROM_NAME,
            "email": settings.MAIL_FROM,
        },
        "to": [{"email": to}],
        "subject": subject,
        "htmlContent": html_body,
        "textContent": "Please open this email in an HTML-compatible email client.",
    }

    if attachment:
        filename, file_data = attachment
        payload["attachment"] = [{
            "name": filename,
            "content": base64.b64encode(file_data).decode("ascii"),
        }]

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "accept": "application/json",
                    "api-key": settings.BREVO_API_KEY,
                    "content-type": "application/json",
                },
                json=payload,
            )

            response.raise_for_status()

            result = response.json()
            logger.info(
                "Brevo accepted email '%s' for %s. Message ID: %s",
                subject,
                to,
                result.get("messageId"),
            )
            return True

    except httpx.HTTPStatusError as exc:
        logger.error(
            "Brevo rejected email '%s'. HTTP %s: %s",
            subject,
            exc.response.status_code,
            exc.response.text[:1000],
        )
        return False

    except Exception:
        logger.exception(
            "Brevo email delivery failed for '%s'",
            subject,
        )
        return False



async def send_reset_email(email: str, reset_link: str) -> bool:
    body = render(
        "Reset your password",
        [
            "We received a request to reset the password for your FinFlow account.",
            f"This link expires in <strong>{settings.RESET_TOKEN_EXPIRE_MINUTES} minutes</strong> and can be used once.",
            "If you did not request this, you can safely ignore this email.",
        ],
        "Reset password",
        reset_link,
    )
    return await deliver(email, "FinFlow password reset", body)


def enqueue_verification_email(db: Session, user, token: str) -> bool:
    return enqueue(
        db,
        user,
        "verification",
        "Verify your FinFlow email",
        "Verify your email address",
        [
            "Thanks for creating a FinFlow account. Verify your email address to activate sign-in.",
            f"This link expires in <strong>{settings.EMAIL_VERIFICATION_TOKEN_EXPIRE_HOURS} hours</strong>.",
        ],
        link_path=f"/verify-email/{token}",
        button_label="Verify email",
        force=True,
    )


def enqueue(db: Session, user, kind: str, subject: str, heading: str, paragraphs: list[str], link_path: str | None = None,
            button_label: str = "Open in FinFlow", rows=None, attachment: tuple[str, bytes] | None = None, force: bool = False) -> bool:
    """Queue an email in the outbox (sent by the background worker)."""
    from app.models.misc import EmailOutbox

    if not settings.mail_enabled or user is None or not user.is_active or not user.email:
        return False
    if not force and not getattr(user, PREF_BY_KIND[kind], True):
        return False
    link = f"{settings.FRONTEND_URL.rstrip('/')}{link_path}" if link_path else None
    db.add(EmailOutbox(
        id=str(uuid.uuid4()), to_email=user.email, subject=subject,
        html=render(heading, paragraphs, button_label if link else None, link, rows),
        attachment_name=attachment[0] if attachment else None,
        attachment_data=attachment[1] if attachment else None,
        created_at=utcnow(), attempts=0,
    ))
    return True


async def process_outbox(db: Session, batch: int = 20) -> int:
    from app.models.misc import EmailOutbox

    rows = db.query(EmailOutbox).filter(EmailOutbox.status == "PENDING").order_by(EmailOutbox.created_at).limit(batch).all()
    sent = 0
    for row in rows:
        attachment = (row.attachment_name, row.attachment_data) if row.attachment_data else None
        ok = await deliver(row.to_email, row.subject, row.html, attachment)
        row.attempts = (row.attempts or 0) + 1
        if ok:
            row.status, row.sent_at, row.attachment_data = "SENT", utcnow(), None
            sent += 1
        elif row.attempts >= 3:
            row.status, row.last_error = "FAILED", "delivery failed after 3 attempts"
        db.commit()
    return sent
