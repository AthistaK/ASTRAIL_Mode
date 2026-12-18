# FOG MODE — Smart Train Connection Assistant

> **DEMO SIMULATION – NOT LIVE RAILWAY DATA**  
> All train names, numbers, running statuses, and timings in this prototype are fictional simulation data. No official live railway API is connected.

FOG MODE is a minimal, interactive web application prototype helping an individual passenger monitor a single connecting-train journey (**MADURAI → CHENNAI → BENGALURU**), calculate connection risk dynamically, and explore simulated recovery options.

Core flow: **PREDICT → INFORM → PROTECT → RECOVER**

---

## Project Structure

```text
fog-mode/
├── backend/                  # FastAPI + SQLite (structured for PostgreSQL migration)
│   ├── requirements.txt
│   └── app/
│       ├── main.py
│       ├── database.py
│       ├── models.py
│       ├── routes/
│       │   └── journey.py
│       └── services/
│           ├── demo_data.py
│           ├── journey_service.py
│           └── provider_base.py
└── frontend/                 # React + TypeScript + Vite + Tailwind + R3F + Drei
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── components/
        │   ├── Navigation.tsx
        │   ├── RailwayScene.tsx
        │   └── ToastContainer.tsx
        ├── i18n/
        │   └── translations.ts
        ├── pages/
        │   ├── OverviewPage.tsx
        │   ├── DetailsPage.tsx
        │   ├── RiskPage.tsx
        │   ├── RecoveryPage.tsx
        │   └── SettingsPage.tsx
        ├── services/
        │   ├── api.ts
        │   └── demoData.ts
        ├── types/
        │   └── journey.ts
        └── utils/
            └── riskStyles.ts
```

---

## Exact Demo Scenario Arithmetic

- **First Train:** `12636` Demo Pandian Express (`Madurai → Chennai`)
  - Scheduled departure: `5:00 PM`
  - Scheduled arrival: `8:00 PM`
  - Default demo delay: `+40 minutes`
  - Estimated arrival: `8:40 PM`
- **Connecting Train:** `12608` Demo Lalbagh Express (`Chennai → Bengaluru`)
  - Scheduled departure: `8:50 PM`
  - Scheduled arrival: `10:30 PM`
- **Original Transfer Buffer:** `50 minutes` (`8:50 PM − 8:00 PM`)
- **Formula:** `Remaining Buffer = 50 − Train Delay`
- **Default Scenario (`+40 min`):** `10 minutes` remaining → **MEDIUM RISK**
- **Prototype Risk Thresholds:**
  - `LOW`: `30 minutes` or more
  - `MEDIUM`: `10` to `29 minutes`
  - `HIGH`: Below `10 minutes` (marked *Likely Missed* below `0 minutes`)

---

## API Endpoints

- `GET /api/journey` — Full journey, risk calculation, alternatives, and settings
- `GET /api/journey/status` — Compact live simulation status
- `GET /api/journey/risk` — Current connection risk breakdown
- `GET /api/journey/alternatives` — Alternative demo trains with live waiting times
- `POST /api/journey/simulate` — Update delay (`{ "delay_minutes": 45 }` or `{ "increment": 15 }`)
- `POST /api/journey/reset` — Reset demo delay to `40 minutes`
- `GET /api/settings` & `PATCH /api/settings` — Read/update passenger preferences

*(If the backend isn't running, the frontend seamlessly falls back to its built-in local demo-data service.)*

---

## Running Locally

### 1. Start the Backend (Terminal 1)

```bash
cd backend
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Backend API will run at `http://127.0.0.1:8000` (interactive docs at `/docs`).

### 2. Start the Frontend (Terminal 2)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api` requests automatically to `http://127.0.0.1:8000`.
