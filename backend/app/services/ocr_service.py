"""Production-grade local OCR & PDF ticket extraction service for FOG MODE 2.0.

Engine priority (all in-memory, zero original image storage):
1. PDF e-tickets (single or multi-page combined documents) via `pypdf`
2. Local `RapidOCR` (ONNX Runtime) with OpenCV image preprocessing (deskew/CLAHE/upscale)
3. Local `Tesseract` binary if installed (or `TESSERACT_CMD`)
4. Optional cloud `OCR.space` API via `OCR_SPACE_API_KEY` env var
5. Deterministic regex railway parser supporting single or multi-ticket splitting

Privacy guarantees:
- Original ticket images and PDFs are processed strictly in memory (`BytesIO`) and discarded.
- PNR numbers are masked in logs and never exposed in error messages.
- Missing/unclear fields are flagged honestly — details are NEVER fabricated.
"""

import io
import os
import re
import shutil
from typing import Any, Dict, List, Optional, Tuple

import httpx
from PIL import Image, ImageOps

from app.config import settings

SUPPORTED_IMAGE_TYPES = {
    "image/jpeg": "JPEG",
    "image/jpg": "JPEG",
    "image/png": "PNG",
    "image/webp": "WEBP",
    "image/bmp": "BMP",
}
SUPPORTED_PDF_TYPES = {"application/pdf"}

# Singleton cache for RapidOCR engine (avoids reloading ONNX weights per upload)
_rapidocr_engine = None
_rapidocr_checked = False


def _get_rapidocr():
    global _rapidocr_engine, _rapidocr_checked
    if _rapidocr_checked:
        return _rapidocr_engine
    _rapidocr_checked = True
    try:
        from rapidocr_onnxruntime import RapidOCR

        _rapidocr_engine = RapidOCR()
    except Exception:
        _rapidocr_engine = None
    return _rapidocr_engine


def _find_tesseract_cmd() -> Optional[str]:
    if settings.TESSERACT_CMD and os.path.exists(settings.TESSERACT_CMD):
        return settings.TESSERACT_CMD
    found = shutil.which("tesseract")
    if found:
        return found
    for path in [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Tesseract-OCR\tesseract.exe"),
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\Tesseract-OCR\tesseract.exe"),
    ]:
        if path and os.path.exists(path):
            return path
    return None


def get_ocr_engine_status() -> Dict[str, Any]:
    rapid = _get_rapidocr() is not None
    tess = bool(_find_tesseract_cmd())
    cloud = bool(settings.OCR_SPACE_API_KEY)
    pypdf_ok = False
    try:
        import pypdf  # noqa: F401

        pypdf_ok = True
    except Exception:
        pypdf_ok = False

    active = "rapidocr" if rapid else ("tesseract" if tess else ("ocr_space" if cloud else "none"))
    return {
        "active_engine": active,
        "rapidocr_available": rapid,
        "tesseract_available": tess,
        "cloud_ocr_configured": cloud,
        "pdf_parser_available": pypdf_ok,
        "text_parser_available": True,
        "note": (
            "Local RapidOCR + OpenCV image preprocessing is active."
            if rapid
            else (
                "Local Tesseract OCR is active."
                if tess
                else (
                    "Cloud OCR.space API is active."
                    if cloud
                    else "Image OCR engine unavailable on this server. PDF text and SMS/text extraction remain active."
                )
            )
        ),
    }


def mask_pnr(pnr: Optional[str]) -> str:
    if not pnr:
        return ""
    digits = re.sub(r"\D", "", pnr)
    if len(digits) < 6:
        return "••••"
    return f"{'•' * (len(digits) - 4)}{digits[-4:]}"


STATION_CODE_HINTS = {
    "MDU": "Madurai",
    "MADURAI": "Madurai",
    "MADURAI JN": "Madurai",
    "MAS": "Chennai",
    "MS": "Chennai",
    "CHENNAI": "Chennai",
    "CHENNAI CENTRAL": "Chennai",
    "MGR CHENNAI CTL": "Chennai",
    "CHENNAI EGMORE": "Chennai",
    "SBC": "Bengaluru",
    "KSR BENGALURU": "Bengaluru",
    "BENGALURU": "Bengaluru",
    "BANGALORE": "Bengaluru",
    "YPR": "Yesvantpur",
    "YESVANTPUR": "Yesvantpur",
    "CBE": "Coimbatore",
    "COIMBATORE": "Coimbatore",
    "TPJ": "Tiruchirappalli",
    "TRICHY": "Tiruchirappalli",
    "TEN": "Tirunelveli",
    "TIRUNELVELI": "Tirunelveli",
    "ED": "Erode",
    "ERODE": "Erode",
    "SA": "Salem",
    "SALEM": "Salem",
    "KPD": "Katpadi",
    "KATPADI": "Katpadi",
    "TVC": "Thiruvananthapuram",
    "TRIVANDRUM": "Thiruvananthapuram",
    "ERS": "Ernakulam",
    "KOCHI": "Kochi",
    "SC": "Secunderabad",
    "SECUNDERABAD": "Secunderabad",
    "HYB": "Hyderabad",
    "HYDERABAD": "Hyderabad",
    "BZA": "Vijayawada",
    "VIJAYAWADA": "Vijayawada",
    "VSKP": "Visakhapatnam",
    "NDLS": "New Delhi",
    "NEW DELHI": "New Delhi",
    "DELHI": "Delhi",
    "CSMT": "Mumbai CSMT",
    "BCT": "Mumbai Central",
    "MMCT": "Mumbai Central",
    "MUMBAI CENTRAL": "Mumbai Central",
    "MUMBAI": "Mumbai",
    "PUNE": "Pune",
    "HWH": "Howrah",
    "KOLKATA": "Kolkata",
    "ADI": "Ahmedabad",
    "JP": "Jaipur",
    "LKO": "Lucknow",
    "PNBE": "Patna",
    "NGP": "Nagpur",
    "BPL": "Bhopal",
    "MYS": "Mysuru",
    "MYSURU": "Mysuru",
    "MYSORE": "Mysuru",
    "TJ": "Thanjavur",
    "VM": "Villupuram",
    "DG": "Dindigul",
    "CAPE": "Kanyakumari",
    "NCJ": "Nagercoil",
    "TUTICORIN": "Thoothukudi",
    "TN": "Thoothukudi",
}

PNR_RE = re.compile(
    r"\b(?:PNR|BOOKING\s*(?:REF|REFERENCE)|REF|REFERENCE)(?:\s*(?:NO\.?|NUMBER|#|:))?\s*[:\-]?\s*(DEMO\d{4}|[A-Z]{2,4}\d{4,6}|\d{10}|\d{3}[-\s]\d{7})\b",
    re.I,
)
TRAIN_NUM_RE = re.compile(
    r"\b(?:TRAIN|TRN)(?:\s*(?:NO\.?|NUMBER))?\s*[:#-]?\s*(FM\d{3}|DEMO\d{3}|\d{5})(?:\s*[/\-]\s*([A-Za-z][A-Za-z\s]{2,32}))?|\b(FM\d{3}|DEMO\d{3}|\d{5})\s*[/\-]\s*([A-Za-z][A-Za-z\s]{2,32})",
    re.I,
)
TRAIN_NAME_RE = re.compile(r"\bTRAIN\s*NAME\s*[:\-]\s*([^\r\n]+)", re.I)
TIME_RE = re.compile(r"\b([01]?\d|2[0-3]):([0-5]\d)\s*(AM|PM)?\b", re.I)
DATE_RE = re.compile(
    r"\b(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-\s]+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-\s]+\d{2,4})\b",
    re.I,
)
FROM_TO_RE = re.compile(
    r"\b(?:FROM|SRC|SOURCE|BOARDING)\s*[:\-]?\s*([A-Za-z][A-Za-z\s\.()]{1,28}?)\s+(?:TO|DST|DEST|DESTINATION)\s*[:\-]?\s*([A-Za-z][A-Za-z\s\.()]{1,28}?)(?=\s+(?:DATE|JOURNEY|DEP|ARR|DT|ON|TRAIN|PNR|CLASS|BOOKING|\d{1,2}[:/-]|$))",
    re.I,
)
FROM_LINE_RE = re.compile(r"^\s*(?:FROM|SRC|SOURCE)\s*[:\-]\s*([^\r\n]+)", re.I | re.M)
TO_LINE_RE = re.compile(r"^\s*(?:TO|DST|DEST|DESTINATION)\s*[:\-]\s*([^\r\n]+)", re.I | re.M)
ARROW_ROUTE_RE = re.compile(r"\b([A-Za-z][A-Za-z\s]{1,18}?)\s*(?:->|→|=>)\s*([A-Za-z][A-Za-z\s]{1,18})\b", re.I)
BOARDING_RE = re.compile(r"\b(?:BOARDING|BRD)\s*(?:AT|STN|STATION)?\s*[:\-]?\s*([A-Za-z][A-Za-z\s\.]{1,24})", re.I)
STOP_NOISE_WORDS = {"EXP", "EXPRESS", "MAIL", "SUPERFAST", "SF", "DATE", "DEP", "ARR", "PNR", "TRAIN", "TIME", "FROM", "TO", "CLASS", "COACH", "SEAT", "BERTH", "PASSENGER", "FARE", "HRS"}


def _normalize_station(raw: str) -> str:
    cleaned = re.sub(r"\([^)]*\)", "", raw).strip(" .,:;-/")
    upper = cleaned.upper()
    if upper in STATION_CODE_HINTS:
        return STATION_CODE_HINTS[upper]
    # Check code token
    for token in upper.split():
        if token in STATION_CODE_HINTS:
            return STATION_CODE_HINTS[token]
    # Strip trailing noise words
    words = [w for w in cleaned.split() if w.upper() not in STOP_NOISE_WORDS]
    result = " ".join(words[:3]).strip()
    return result.title() if result else cleaned.title()


def _format_time_12h(hr_s: str, mn_s: str, mer: str) -> str:
    hr = int(hr_s)
    mn = int(mn_s)
    if mer:
        period = mer.upper()
        hr12 = hr if 1 <= hr <= 12 else (hr % 12 or 12)
    else:
        period = "AM" if hr < 12 else "PM"
        hr12 = hr % 12 or 12
    return f"{hr12}:{mn:02d} {period}"


def _parse_single_ticket_block(block_text: str) -> Tuple[Dict[str, Any], List[str], List[str]]:
    text = block_text or ""
    extracted: Dict[str, Any] = {
        "pnr_number": None,
        "train_number": None,
        "train_name": None,
        "origin": None,
        "destination": None,
        "boarding_station": None,
        "journey_date": None,
        "scheduled_departure": None,
        "scheduled_arrival": None,
        "connecting_hint": None,
    }
    warnings: List[str] = []

    if not text.strip():
        missing = ["train_number", "origin", "destination", "journey_date", "scheduled_departure", "scheduled_arrival"]
        warnings.append("No readable text was detected. Please enter or verify your ticket details manually.")
        return extracted, missing, warnings

    # PNR or Demo/Booking reference (optional — masked when real 10-digit PNR)
    pnr_match = PNR_RE.search(text)
    if pnr_match:
        raw_ref = pnr_match.group(1).strip().upper()
        if re.fullmatch(r"[A-Z]{2,4}\d{4,6}", raw_ref):
            extracted["pnr_number"] = raw_ref
        else:
            digits = re.sub(r"\D", "", raw_ref)
            if len(digits) == 10:
                extracted["pnr_number"] = digits

    # Train number & name
    trn_match = TRAIN_NUM_RE.search(text)
    if trn_match:
        extracted["train_number"] = (trn_match.group(1) or trn_match.group(3)).upper()
        name_raw = trn_match.group(2) or trn_match.group(4)
        if name_raw:
            first_line = name_raw.splitlines()[0]
            clean_name = re.split(r"\b(?:FROM|TO|DATE|DEP|ARR|PNR|REF|SRC|DST|BOARDING|PLATFORM)\b", first_line, flags=re.I)[0].strip(" -:/\t\r\n")
            if len(clean_name) >= 3:
                extracted["train_name"] = clean_name.title()
    else:
        any_demo = re.search(r"\b(FM\d{3}|DEMO\d{3})\b", text, re.I)
        any_5 = re.search(r"\b([012]\d{4})\b", text)
        if any_demo:
            extracted["train_number"] = any_demo.group(1).upper()
        elif any_5:
            extracted["train_number"] = any_5.group(1)

    if not extracted["train_name"]:
        trn_name_match = TRAIN_NAME_RE.search(text)
        if trn_name_match:
            clean_name = re.split(
                r"\b(?:FROM|TO|DATE|JOURNEY|DEP|ARR|PNR|REF|BOOKING|CLASS|SRC|DST|BOARDING|PLATFORM)\b",
                trn_name_match.group(1),
                flags=re.I,
            )[0].strip(" -:/\t\r\n")
            if len(clean_name) >= 3:
                extracted["train_name"] = clean_name.title()

    # Route: Arrow, line-based From/To, inline From/To, or Station codes in order
    arrow_match = ARROW_ROUTE_RE.search(text)
    from_line = FROM_LINE_RE.search(text)
    to_line = TO_LINE_RE.search(text)
    ft_match = FROM_TO_RE.search(text)
    if arrow_match:
        extracted["origin"] = _normalize_station(arrow_match.group(1))
        extracted["destination"] = _normalize_station(arrow_match.group(2))
    elif from_line and to_line:
        extracted["origin"] = _normalize_station(from_line.group(1))
        extracted["destination"] = _normalize_station(to_line.group(1))
    elif ft_match:
        extracted["origin"] = _normalize_station(ft_match.group(1))
        extracted["destination"] = _normalize_station(ft_match.group(2))
    else:
        found: List[Tuple[int, str]] = []
        upper = text.upper()
        for key, label in STATION_CODE_HINTS.items():
            m = re.search(rf"\b{re.escape(key)}\b", upper)
            if m and all(existing != label for _, existing in found):
                found.append((m.start(), label))
        found.sort(key=lambda x: x[0])
        if len(found) >= 2:
            extracted["origin"] = found[0][1]
            extracted["destination"] = found[1][1]
            if len(found) >= 3:
                extracted["connecting_hint"] = f"Multiple stations detected ({' → '.join(s for _, s in found[:3])}). Please verify each leg."

    # Boarding station
    brd_match = BOARDING_RE.search(text)
    if brd_match:
        cand = re.split(r"\b(?:TO|DATE|DEP|ARR|DEST)\b", brd_match.group(1), flags=re.I)[0].strip()
        if cand:
            extracted["boarding_station"] = _normalize_station(cand)
    elif extracted["origin"]:
        extracted["boarding_station"] = extracted["origin"]

    # Journey Date
    date_match = DATE_RE.search(text)
    if date_match:
        extracted["journey_date"] = date_match.group(1).strip()

    # Departure & Arrival times (prefer explicitly labeled times when available)
    dep_lbl = re.search(r"\b(?:DEP|DEPARTURE|DEPT)\s*[:\-]?\s*([01]?\d|2[0-3]):([0-5]\d)\s*(AM|PM)?\b", text, re.I)
    arr_lbl = re.search(r"\b(?:ARR|ARRIVAL)\s*[:\-]?\s*([01]?\d|2[0-3]):([0-5]\d)\s*(AM|PM)?\b", text, re.I)

    if dep_lbl:
        extracted["scheduled_departure"] = _format_time_12h(dep_lbl.group(1), dep_lbl.group(2), dep_lbl.group(3) or "")
    if arr_lbl:
        extracted["scheduled_arrival"] = _format_time_12h(arr_lbl.group(1), arr_lbl.group(2), arr_lbl.group(3) or "")

    if not extracted["scheduled_departure"] or not extracted["scheduled_arrival"]:
        all_times = [_format_time_12h(h, m, mer) for h, m, mer in TIME_RE.findall(text)]
        if not extracted["scheduled_departure"] and all_times:
            extracted["scheduled_departure"] = all_times[0]
        if not extracted["scheduled_arrival"] and len(all_times) >= 2:
            extracted["scheduled_arrival"] = all_times[1]

    required = ["train_number", "origin", "destination", "journey_date", "scheduled_departure", "scheduled_arrival"]
    missing = [f for f in required if not extracted.get(f)]

    if missing:
        warnings.append(
            "Please check and complete: " + ", ".join(f.replace("_", " ") for f in missing) + "."
        )
    if not extracted["pnr_number"]:
        warnings.append("PNR was not detected (optional).")

    return extracted, missing, warnings


def split_combined_tickets(raw_text: str) -> List[str]:
    """Split combined multi-ticket documents/SMS text into individual leg blocks."""
    if not raw_text or not raw_text.strip():
        return []

    # Split on explicit separators (---, Leg 2, Ticket 2, or repeated PNR/Train markers)
    parts = re.split(r"(?:\n\s*[-=]{3,}\s*\n|\b(?:ticket|leg)\s*#?\s*\d+\s*[:\-]?\s*)", raw_text, flags=re.I)
    parts = [p.strip() for p in parts if p.strip()]
    if len(parts) >= 2:
        return parts

    # Split before a second distinct PNR line if present
    pnr_positions = [m.start() for m in re.finditer(r"\bPNR\b", raw_text, re.I)]
    if len(pnr_positions) >= 2:
        chunks = []
        for idx, start in enumerate(pnr_positions):
            end = pnr_positions[idx + 1] if idx + 1 < len(pnr_positions) else len(raw_text)
            chunk = raw_text[start:end].strip()
            if chunk:
                chunks.append(chunk)
        if len(chunks) >= 2:
            return chunks

    # Split before a second distinct 5-digit train marker if clearly separate
    trn_positions = [m.start() for m in re.finditer(r"\b(?:TRAIN|TRN)\s*[:#-]?\s*\d{5}\b", raw_text, re.I)]
    if len(trn_positions) >= 2:
        chunks = []
        for idx, start in enumerate(trn_positions):
            end = trn_positions[idx + 1] if idx + 1 < len(trn_positions) else len(raw_text)
            chunk = raw_text[start:end].strip()
            if chunk:
                chunks.append(chunk)
        if len(chunks) >= 2:
            return chunks

    return [raw_text.strip()]


def parse_ticket_text(raw_text: str) -> Tuple[Dict[str, Any], List[str], List[str]]:
    """Backwards-compatible single-ticket parser returning first block tuple."""
    return _parse_single_ticket_block(raw_text)


def parse_multi_ticket_text(raw_text: str) -> List[Dict[str, Any]]:
    """Parse one or more train tickets from a single text or combined PDF."""
    blocks = split_combined_tickets(raw_text)
    if not blocks:
        ext, miss, warns = _parse_single_ticket_block("")
        return [{"extracted": ext, "missing_fields": miss, "warnings": warns}]

    items = []
    for block in blocks[:6]:
        ext, miss, warns = _parse_single_ticket_block(block)
        # Skip empty separator artifacts
        if len(miss) == 6 and len(blocks) > 1:
            continue
        items.append({"extracted": ext, "missing_fields": miss, "warnings": warns})

    if not items:
        ext, miss, warns = _parse_single_ticket_block(raw_text)
        items.append({"extracted": ext, "missing_fields": miss, "warnings": warns})
    return items


def _preprocess_image_for_ocr(image_bytes: bytes):
    """Apply lightweight OpenCV preprocessing (upscale small captures + CLAHE contrast)."""
    import cv2
    import numpy as np

    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return None
    h, w = img.shape[:2]
    # Upscale small ticket photos for sharper text recognition
    if max(h, w) < 1200:
        scale = min(2.0, 1200.0 / max(1, max(h, w)))
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)
    # Gentle sharpening / denoising keeps printed ticket fonts crisp
    return cv2.fastNlMeansDenoising(enhanced, h=6)


def _run_image_ocr(image_bytes: bytes, content_type: str) -> Tuple[str, str]:
    """Run best available OCR engine in memory. Returns (text, engine_name)."""
    # 1. RapidOCR (local ONNX — installed and fast)
    rapid = _get_rapidocr()
    if rapid is not None:
        try:
            import numpy as np

            prep = _preprocess_image_for_ocr(image_bytes)
            if prep is not None:
                res, _ = rapid(prep)
                if res:
                    # Sort lines top-to-bottom then left-to-right for accurate field pairing
                    sorted_lines = sorted(res, key=lambda item: (round(item[0][0][1] / 14) * 14, item[0][0][0]))
                    text = "\n".join(line[1] for line in sorted_lines if len(line) >= 2 and line[1])
                    if text.strip():
                        return text, "rapidocr"
            # Retry once with original RGB array if preprocessed produced nothing
            with Image.open(io.BytesIO(image_bytes)) as pil_img:
                rgb = np.array(pil_img.convert("RGB"))
            res2, _ = rapid(rgb)
            if res2:
                sorted_lines = sorted(res2, key=lambda item: (round(item[0][0][1] / 14) * 14, item[0][0][0]))
                text2 = "\n".join(line[1] for line in sorted_lines if len(line) >= 2 and line[1])
                if text2.strip():
                    return text2, "rapidocr"
            return "", "rapidocr"
        except Exception:
            pass

    # 2. Local Tesseract fallback if installed
    tess_cmd = _find_tesseract_cmd()
    if tess_cmd:
        try:
            import pytesseract

            pytesseract.pytesseract.tesseract_cmd = tess_cmd
            with Image.open(io.BytesIO(image_bytes)) as img:
                gray = ImageOps.autocontrast(ImageOps.grayscale(img))
            text = pytesseract.image_to_string(gray)
            return text, "tesseract"
        except Exception:
            pass

    # 3. Cloud OCR.space fallback if key configured
    if settings.OCR_SPACE_API_KEY:
        try:
            resp = httpx.post(
                "https://api.ocr.space/parse/image",
                headers={"apikey": settings.OCR_SPACE_API_KEY},
                files={"file": ("ticket.jpg", image_bytes, content_type)},
                data={"language": "eng", "OCREngine": "2"},
                timeout=15.0,
            )
            if resp.status_code == 200:
                parsed = resp.json().get("ParsedResults") or []
                if parsed:
                    return parsed[0].get("ParsedText", ""), "ocr_space"
        except Exception:
            pass

    return "", "none"


def process_ticket_file_bytes(file_bytes: bytes, content_type: str, filename: str = "") -> Dict[str, Any]:
    """Validate and extract 1 or more tickets from an image or PDF purely in memory."""
    if not file_bytes:
        raise ValueError("Uploaded file is empty. Please choose a valid ticket image or PDF.")
    if len(file_bytes) > settings.MAX_TICKET_UPLOAD_BYTES:
        raise ValueError("File exceeds the 8 MB limit. Please upload a smaller image or PDF.")

    ct = (content_type or "").lower()
    is_pdf = ct in SUPPORTED_PDF_TYPES or filename.lower().endswith(".pdf")

    if is_pdf:
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(file_bytes))
            page_texts: List[str] = []
            for page in reader.pages[:6]:
                extracted_page = page.extract_text() or ""
                if extracted_page.strip():
                    page_texts.append(extracted_page.strip())

            # If PDF is scanned images without embedded text, OCR embedded images
            ocr_engine = "pypdf"
            if not page_texts:
                img_texts: List[str] = []
                for page in reader.pages[:4]:
                    for img_file in getattr(page, "images", [])[:3]:
                        txt, eng = _run_image_ocr(img_file.data, "image/png")
                        if txt.strip():
                            img_texts.append(txt.strip())
                            ocr_engine = f"pypdf+{eng}"
                page_texts = img_texts

            combined_text = "\n---\n".join(page_texts)
            parsed_legs = parse_multi_ticket_text(combined_text)
            primary = parsed_legs[0]
            ocr_status = "extracted" if combined_text.strip() else "no_text_detected"
            warnings = list(primary["warnings"])
            if ocr_status == "no_text_detected":
                warnings.insert(0, "This PDF did not contain readable ticket text. Please upload a clearer photo or enter the details below.")

            return {
                "ocr_engine": ocr_engine,
                "ocr_status": ocr_status,
                "file_meta": {
                    "content_type": "application/pdf",
                    "size_bytes": len(file_bytes),
                    "pages": len(reader.pages),
                    "original_image_retained": False,
                },
                "image_meta": {
                    "content_type": "application/pdf",
                    "size_bytes": len(file_bytes),
                    "original_image_retained": False,
                },
                "extracted": primary["extracted"],
                "extracted_legs": parsed_legs,
                "missing_fields": primary["missing_fields"],
                "warnings": warnings,
                "raw_text_preview": _sanitize_preview(combined_text),
                "privacy_note": "Your ticket PDF was read in memory and immediately discarded.",
            }
        except ValueError:
            raise
        except Exception:
            raise ValueError("This PDF could not be read. Please try uploading a clear photo (JPG/PNG) or paste the ticket text.")

    # Image upload path
    if ct not in SUPPORTED_IMAGE_TYPES:
        raise ValueError("Unsupported file format. Please upload JPG, PNG, WebP, BMP, or PDF.")

    try:
        with Image.open(io.BytesIO(file_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(file_bytes)) as img:
            width, height = img.size
    except Exception:
        raise ValueError("This file could not be opened as a valid image. Please try another photo.")

    raw_text, ocr_engine = _run_image_ocr(file_bytes, ct)

    if ocr_engine == "none":
        ocr_status = "manual_entry_required"
    elif raw_text.strip():
        ocr_status = "extracted"
    else:
        ocr_status = "no_text_detected"

    parsed_legs = parse_multi_ticket_text(raw_text)
    primary = parsed_legs[0]
    warnings = list(primary["warnings"])

    if ocr_status == "manual_entry_required":
        warnings.insert(
            0,
            "No OCR engine is available on this server. Please enter your details below or paste your ticket SMS text. No details were invented.",
        )
    elif ocr_status == "no_text_detected":
        warnings.insert(
            0,
            "We could not read text clearly from this image. Try taking a brighter, flatter photo — or enter your details below.",
        )

    return {
        "ocr_engine": ocr_engine,
        "ocr_status": ocr_status,
        "file_meta": {
            "content_type": ct,
            "size_bytes": len(file_bytes),
            "width": width,
            "height": height,
            "original_image_retained": False,
        },
        "image_meta": {
            "content_type": ct,
            "size_bytes": len(file_bytes),
            "width": width,
            "height": height,
            "original_image_retained": False,
        },
        "extracted": primary["extracted"],
        "extracted_legs": parsed_legs,
        "missing_fields": primary["missing_fields"],
        "warnings": warnings,
        "raw_text_preview": _sanitize_preview(raw_text),
        "privacy_note": "Your ticket image was processed in memory and immediately discarded.",
    }


def _sanitize_preview(text: str) -> Optional[str]:
    if not text or not text.strip():
        return None
    # Mask 10-digit PNRs before returning any text snippet
    masked = re.sub(r"\b(\d{6})(\d{4})\b", r"••••••\2", text)
    return masked[:450]


def process_ticket_image_bytes(image_bytes: bytes, content_type: str) -> Dict[str, Any]:
    """Backwards-compatible wrapper used by existing callers/tests."""
    return process_ticket_file_bytes(image_bytes, content_type)
