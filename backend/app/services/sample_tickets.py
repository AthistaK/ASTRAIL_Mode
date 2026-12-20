"""Built-in clearly watermarked DEMO sample ticket generator (PNG & PDF).

IMPORTANT: These are fictional, OCR-compatible sample documents watermarked
'DEMO / NOT VALID FOR TRAVEL'. They do NOT imitate issued railway tickets,
genuine PNRs, or real QR codes.
"""

from datetime import date
import io
from typing import Dict, Any, Literal
from PIL import Image, ImageDraw, ImageFont


def get_sample_date_str() -> str:
    return date.today().strftime("%d-%m-%Y")


def get_sample_tickets_metadata() -> list[Dict[str, Any]]:
    today = get_sample_date_str()
    return [
        {
            "id": "ticket-1",
            "role": "source",
            "reference": "FM1001",
            "train_number": "FM101",
            "train_name": "Southern Horizon Express",
            "origin": "Chennai",
            "destination": "Mumbai",
            "boarding_station": "Chennai",
            "journey_date": today,
            "scheduled_departure": "9:00 AM",
            "scheduled_arrival": "5:30 PM",
            "departure_min": 9 * 60,        # 540
            "arrival_min": 17 * 60 + 30,    # 1050
            "platform": "Platform 2",
            "platform_simulated": True,
            "watermark": "DEMO / NOT VALID FOR TRAVEL",
        },
        {
            "id": "ticket-2",
            "role": "connecting",
            "reference": "FM1002",
            "train_number": "FM202",
            "train_name": "Western Capital Express",
            "origin": "Mumbai",
            "destination": "Delhi",
            "boarding_station": "Mumbai",
            "journey_date": today,
            "scheduled_departure": "5:45 PM",
            "scheduled_arrival": "9:30 PM",
            "departure_min": 17 * 60 + 45,  # 1065
            "arrival_min": 21 * 60 + 30,    # 1290
            "platform": "Platform 4",
            "platform_simulated": True,
            "watermark": "DEMO / NOT VALID FOR TRAVEL",
        },
    ]


def _load_font(size: int):
    for candidate in (
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ):
        try:
            return ImageFont.truetype(candidate, size=size)
        except Exception:
            continue
    return ImageFont.load_default()


def render_sample_ticket_image(ticket_id: str) -> bytes:
    """Generate a crisp, clean, OCR-friendly PNG sample ticket with DEMO watermark."""
    meta = next((t for t in get_sample_tickets_metadata() if t["id"] == ticket_id), None)
    if meta is None:
        raise ValueError("Sample ticket not found.")

    w, h = 1120, 620
    img = Image.new("RGB", (w, h), "#FFFFFF")
    draw = ImageDraw.Draw(img)

    font_title = _load_font(34)
    font_sub = _load_font(22)
    font_body = _load_font(26)
    font_label = _load_font(18)
    font_wm = _load_font(44)

    # Subtle header band (Indigo + Royal Violet ASTRAIL style)
    draw.rectangle([(0, 0), (w, 108)], fill="#25234A")
    draw.rectangle([(0, 104), (w, 112)], fill="#7053D6")
    draw.text((44, 24), "ASTRAIL — SAMPLE JOURNEY TICKET", fill="#FFFFFF", font=font_title)
    draw.text((44, 68), "DEMO / NOT VALID FOR TRAVEL", fill="#EAE8FA", font=font_sub)

    # Right role badge
    role_text = "SOURCE TRAIN" if meta["role"] == "source" else "CONNECTING TRAIN"
    draw.rounded_rectangle([(w - 310, 30), (w - 40, 82)], radius=12, fill="#7053D6")
    draw.text((w - 284, 42), role_text, fill="#FFFFFF", font=font_sub)

    # Outer border
    draw.rounded_rectangle([(28, 134), (w - 28, h - 28)], radius=20, outline="#D8D2EE", width=3, fill="#FAF9FD")

    # Structured OCR-friendly key-value lines
    lines = [
        ("REFERENCE:", meta["reference"], 48, 168),
        ("TRAIN:", f"{meta['train_number']} - {meta['train_name']}", 48, 232),
        ("FROM:", f"{meta['origin']}   TO: {meta['destination']}", 48, 296),
        ("DATE:", meta["journey_date"], 48, 360),
        ("DEP:", f"{meta['scheduled_departure']}   ARR: {meta['scheduled_arrival']}", 48, 424),
        ("PLATFORM:", f"{meta['platform']} (SIMULATED)", 48, 488),
    ]
    for lbl, val, x, y in lines:
        draw.text((x, y + 6), lbl, fill="#5740B5", font=font_label)
        draw.text((x + 170, y), val, fill="#25234A", font=font_body)

    # Diagonal faint watermark text
    wm_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    wm_draw = ImageDraw.Draw(wm_layer)
    wm_draw.text((220, 260), "DEMO / NOT VALID FOR TRAVEL", fill=(112, 83, 214, 42), font=font_wm)
    wm_rotated = wm_layer.rotate(18, resample=Image.BICUBIC)
    combined = Image.alpha_composite(img.convert("RGBA"), wm_rotated).convert("RGB")

    # Footer disclaimer
    fdraw = ImageDraw.Draw(combined)
    fdraw.text(
        (48, h - 66),
        "SIMULATED PROTOTYPE TICKET — FOR ASTRAIL DEMO TESTING ONLY. NO REAL PNR OR QR.",
        fill="#77758A",
        font=font_label,
    )

    buf = io.BytesIO()
    combined.save(buf, format="PNG")
    return buf.getvalue()


def _escape_pdf_text(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def render_sample_ticket_pdf(ticket_id: str) -> bytes:
    """Generate a clean, searchable PDF 1.4 sample ticket compatible with pypdf."""
    meta = next((t for t in get_sample_tickets_metadata() if t["id"] == ticket_id), None)
    if meta is None:
        raise ValueError("Sample ticket not found.")

    role_label = "SOURCE TRAIN" if meta["role"] == "source" else "CONNECTING TRAIN"
    rows = [
        ("ASTRAIL - SAMPLE RAILWAY TICKET", 18, 740),
        ("DEMO / NOT VALID FOR TRAVEL", 13, 714),
        (f"Role: {role_label}", 12, 680),
        (f"PNR: {meta['reference']}", 13, 646),
        (f"Train: {meta['train_number']} - {meta['train_name']}", 13, 616),
        (f"From: {meta['origin']} To: {meta['destination']}", 13, 586),
        (f"Date: {meta['journey_date']}", 13, 556),
        (f"Dep: {meta['scheduled_departure']}  Arr: {meta['scheduled_arrival']}", 13, 526),
        (f"Platform: {meta['platform']} (SIMULATED)", 12, 496),
        ("Simulated prototype ticket for ASTRAIL demonstration only.", 10, 440),
    ]

    stream_lines = ["BT"]
    for text, size, y in rows:
        stream_lines.append(f"/F1 {size} Tf")
        stream_lines.append(f"1 0 0 1 54 {y} Tm")
        stream_lines.append(f"({_escape_pdf_text(text)}) Tj")
    stream_lines.append("ET")
    stream_bytes = "\n".join(stream_lines).encode("latin-1", errors="replace")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
        f"4 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
        + stream_bytes
        + b"\nendstream\nendobj\n",
        b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)

    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(offsets)}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    pdf.extend(
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(pdf)


def render_sample_ticket(ticket_id: str, fmt: Literal["pdf", "png"] = "pdf") -> tuple[bytes, str, str]:
    if fmt == "png":
        return render_sample_ticket_image(ticket_id), "image/png", f"fog_mode_{ticket_id}.png"
    return render_sample_ticket_pdf(ticket_id), "application/pdf", f"fog_mode_{ticket_id}.pdf"
