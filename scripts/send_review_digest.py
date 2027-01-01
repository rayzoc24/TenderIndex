"""Generate and optionally send a crisp TenderIndex Review Digest email.

Usage:
  python scripts/send_review_digest.py --dry-run
  python scripts/send_review_digest.py --to reviewer@example.com  (uses RESEND_API_KEY or SMTP env vars)
"""

from __future__ import annotations

import argparse
import html
import json
import os
import smtplib
import urllib.request
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
QUEUE_PATH = REPO_ROOT / "web" / "src" / "generated" / "review_queue.json"
PREVIEW_HTML = REPO_ROOT / "exports" / "review_digest_preview.html"
PREVIEW_TXT = REPO_ROOT / "exports" / "review_digest_preview.txt"
DEFAULT_REVIEW_URL = "https://tenderindex.vercel.app/admin/review"


def build_digest(queue: dict, review_url: str) -> tuple[str, str, str]:
    s = queue["summary"]
    items = queue["items"]
    date_str = datetime.now(timezone.utc).strftime("%d %b %Y")
    subject = f"TenderIndex Review Digest ({date_str}) — {s['needs_review']} records need eyes"

    # Plain-text version
    txt_lines = [
        f"TenderIndex Review Digest — {date_str}",
        "=" * 48,
        f"Published (PROD)     : {s['published_prod']}",
        f"Auto-Verified (Stg.) : {s['auto_verified_staging']}",
        f"Needs Review         : {s['needs_review']}",
        f"Quarantined          : {s['quarantined']}",
        "",
        "Flagged rows needing human review:",
    ]
    for it in items:
        txt_lines.append(
            f"- {it['project_id']} | {it['project_name']} ({it['city']}) "
            f"| {it['unit_rate_norm']:,.2f} {it['benchmark_unit']} | Grade {it['source_grade']}"
        )
        txt_lines.append(f"  Reason: {it['why_flagged']}")
    txt_lines.extend(["", f"Open review portal: {review_url}"])
    plain_body = "\n".join(txt_lines)

    # Crisp HTML version (dark-header / clean readable light email body for email clients)
    rows_html = []
    for it in items:
        rows_html.append(
            f"""
            <tr>
              <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-family:ui-monospace,Consolas,monospace;font-size:12px;font-weight:600;color:#0f172a;white-space:nowrap;">{html.escape(it['project_id'])}</td>
              <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">
                <strong>{html.escape(it['project_name'])}</strong><br/>
                <span style="color:#475569;font-size:11px;">{html.escape(it['city'])}, {html.escape(it['state'])} · Grade {html.escape(it['source_grade'])}</span>
              </td>
              <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-family:ui-monospace,Consolas,monospace;font-size:12px;color:#0f172a;text-align:right;white-space:nowrap;">
                ₹ {it['unit_rate_norm']:,.2f}<br/>
                <span style="color:#64748b;font-size:10px;">{html.escape(it['benchmark_unit'])}</span>
              </td>
              <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#92400e;background:#fffbeb;">
                {html.escape(it['why_flagged'])}
              </td>
            </tr>
            """
        )

    html_body = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{html.escape(subject)}</title>
</head>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:760px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;">
    <div style="background:#0b0f17;color:#f1f5f9;padding:20px 24px;">
      <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#38bdf8;font-weight:600;">TenderIndex · Internal Review Digest</div>
      <h1 style="margin:6px 0 0;font-size:20px;font-weight:600;">{s['needs_review']} flagged records need human eyes</h1>
      <p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Snapshot generated {html.escape(date_str)} · Anchor: April 2026 (Base 2011-12 WPI)</p>
    </div>

    <div style="padding:20px 24px;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
        <tr>
          <td style="padding:12px;background:#ecfdf5;border:1px solid #a7f3d0;width:33%;">
            <div style="font-size:10px;text-transform:uppercase;color:#065f46;font-weight:600;">Published (PROD)</div>
            <div style="font-size:22px;font-weight:700;font-family:ui-monospace,Consolas,monospace;color:#047857;">{s['published_prod']}</div>
          </td>
          <td style="padding:12px;background:#eff6ff;border:1px solid #bfdbfe;width:33%;">
            <div style="font-size:10px;text-transform:uppercase;color:#1e40af;font-weight:600;">Auto-Verified (Staging)</div>
            <div style="font-size:22px;font-weight:700;font-family:ui-monospace,Consolas,monospace;color:#1d4ed8;">{s['auto_verified_staging']}</div>
          </td>
          <td style="padding:12px;background:#fffbeb;border:1px solid #fde68a;width:33%;">
            <div style="font-size:10px;text-transform:uppercase;color:#92400e;font-weight:600;">Needs Review</div>
            <div style="font-size:22px;font-weight:700;font-family:ui-monospace,Consolas,monospace;color:#b45309;">{s['needs_review']}</div>
          </td>
        </tr>
      </table>

      <p style="font-size:13px;color:#334155;line-height:1.5;margin:0 0 14px;">
        All <strong>{s['auto_verified_staging']}</strong> Grade B records passed deterministic schema, reconciliation, and outlier checks. Only the <strong>{len(items)}</strong> flagged rows below are held in staging for reviewer sign-off:
      </p>

      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;margin-bottom:22px;">
        <thead>
          <tr style="background:#f8fafc;">
            <th style="padding:8px 12px;text-align:left;font-size:10px;text-transform:uppercase;color:#475569;border-bottom:1px solid #cbd5e1;">ID</th>
            <th style="padding:8px 12px;text-align:left;font-size:10px;text-transform:uppercase;color:#475569;border-bottom:1px solid #cbd5e1;">Project / City</th>
            <th style="padding:8px 12px;text-align:right;font-size:10px;text-transform:uppercase;color:#475569;border-bottom:1px solid #cbd5e1;">Rate</th>
            <th style="padding:8px 12px;text-align:left;font-size:10px;text-transform:uppercase;color:#475569;border-bottom:1px solid #cbd5e1;">Why Flagged</th>
          </tr>
        </thead>
        <tbody>
          {''.join(rows_html)}
        </tbody>
      </table>

      <div style="text-align:left;">
        <a href="{html.escape(review_url)}" style="display:inline-block;padding:10px 18px;background:#1d4ed8;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;border-radius:6px;">
          Open Hidden Review Portal →
        </a>
        <div style="margin-top:8px;font-size:11px;color:#64748b;font-family:ui-monospace,Consolas,monospace;">
          {html.escape(review_url)}
        </div>
      </div>
    </div>
  </div>
</body>
</html>
"""
    return subject, plain_body, html_body


def send_via_resend(to_addr: str, from_addr: str, subject: str, text_body: str, html_body: str) -> None:
    api_key = os.getenv("RESEND_API_KEY")
    if not api_key:
        raise RuntimeError("RESEND_API_KEY not set")
    payload = {
        "from": from_addr,
        "to": [to_addr],
        "subject": subject,
        "text": text_body,
        "html": html_body,
    }
    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20.0) as resp:
        print(f"Resend accepted ({resp.status}): {resp.read().decode('utf-8')}")


def send_via_smtp(to_addr: str, from_addr: str, subject: str, text_body: str, html_body: str) -> None:
    host = os.getenv("SMTP_HOST")
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER")
    password = os.getenv("SMTP_PASS")
    if not host or not user or not password:
        raise RuntimeError("SMTP_HOST, SMTP_USER, and SMTP_PASS must be set")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = to_addr
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(host, port, timeout=20) as smtp:
        smtp.starttls()
        smtp.login(user, password)
        smtp.send_message(msg)
    print(f"SMTP sent digest to {to_addr}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Send or preview TenderIndex review digest email.")
    parser.add_argument("--queue", type=Path, default=QUEUE_PATH)
    parser.add_argument("--review-url", default=os.getenv("REVIEW_PORTAL_URL", DEFAULT_REVIEW_URL))
    parser.add_argument("--to", default=os.getenv("DIGEST_TO", ""))
    parser.add_argument("--from-addr", default=os.getenv("DIGEST_FROM", "TenderIndex <onboarding@resend.dev>"))
    parser.add_argument("--dry-run", action="store_true", help="Write preview HTML/text locally without sending.")
    args = parser.parse_args()

    if not args.queue.exists():
        raise FileNotFoundError(
            f"Review queue JSON not found: {args.queue}. Run scripts/export_review_queue.py first."
        )

    queue = json.loads(args.queue.read_text(encoding="utf-8"))
    subject, text_body, html_body = build_digest(queue, args.review_url)

    PREVIEW_HTML.parent.mkdir(parents=True, exist_ok=True)
    PREVIEW_HTML.write_text(html_body, encoding="utf-8")
    PREVIEW_TXT.write_text(text_body, encoding="utf-8")

    if args.dry_run:
        print(f"Dry-run preview written: {PREVIEW_HTML}")
        print(f"Plain-text preview     : {PREVIEW_TXT}")
        print(f"Subject                : {subject}")
        return 0

    if not args.to:
        raise ValueError("Recipient required via --to or DIGEST_TO env var.")

    if os.getenv("RESEND_API_KEY"):
        send_via_resend(args.to, args.from_addr, subject, text_body, html_body)
    elif os.getenv("SMTP_HOST"):
        send_via_smtp(args.to, args.from_addr, subject, text_body, html_body)
    else:
        raise RuntimeError(
            "No mail transport configured. Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS, or use --dry-run."
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
