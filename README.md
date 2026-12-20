# FOG MODE 2.0 — Predict. Inform. Protect. Recover.

Repository: https://github.com/AthistaK/FOG_MODE

FOG MODE 2.0 upgrades the single-passenger train connection prototype into a complete, light, multilingual, privacy-first railway connection protection platform.

---

## Key Capabilities

- **Mobile Number (+91) OTP Authentication**: Salted HMAC-SHA256 OTP hashing, 5-minute expiration, resend cooldown, request rate limiting, attempt lockout, opaque bearer sessions. Honest `dev_mode` when SMS credentials are absent.
- **Ticket Capture, In-Memory OCR & Confirmation**: Mobile camera capture + image upload (JPG/PNG/WebP/BMP, max 8 MB) processed **purely in memory** (never saved to disk), deterministic SMS/text ticket parser, multi-ticket queue, missing-field highlighting, editable confirmation screen.
- **Intelligent Multi-Stop Monitoring**: Evaluates every consecutive pair of legs independently considering incoming delays, connecting train delays, minimum transfer time, boarding cutoff, verified platform changes, and cancellations. Includes an **Explainable Connection Safety Score (0–100)**.
- **Regional Language Support + Voice Alerts**: Full UI, alert templates, FOG AI replies, and browser Text-to-Speech in **English, Tamil (தமிழ்), Hindi (हिन्दी), and Telugu (తెలుగు)**.
- **FOG AI Chatbot**: Context-aware assistant grounded in the selected journey with zero PII/PNR exposure.
- **Smart Notifications**: SMS-first, In-App, and consent-gated WhatsApp notification centre with deduplication, category toggles, history, and honest delivery status tracking.
- **Smart Recovery Planner**: Alternative comparison table and cards (clearly marked simulated/non-bookable).
- **Additional Features**: What-If Simulator, Offline Journey Card (`localStorage` cached with last-updated timestamp), Consent-Based Family Journey Sharing (privacy-safe read-only link + trusted contacts), Accessibility Mode (large text, high contrast, voice alerts), and optional collapsible 3D route preview.

---

## Local Setup

### Backend (FastAPI + SQLite)
```powershell
cd backend
python -m pip install -r requirements.txt
copy .env.example .env   # optional; defaults cleanly to dev/demo mode
uvicorn app.main:app --reload --port 8000
```

Run backend test suite:
```powershell
python test_v2.py
```

### Frontend (React + TypeScript + Vite + Tailwind)
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Production build: `npm run build`.
