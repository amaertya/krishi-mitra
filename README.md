# Krishi Mitra — AI-Powered Hyper-Local Crop & Micro-Market Price Advisor

**Tagline:** *Better Farming. Smarter Decisions. Higher Returns.*

Krishi Mitra is a full-stack, voice-first agricultural intelligence platform tailored for Indian farmers. It integrates hyper-local Open-Meteo weather forecasts, Agmarknet / `data.gov.in` mandi price intelligence, Google Gemini (`gemini-4-hydrogen`) multilingual advisory with deterministic rule-based fallback, crop & harvest planning, a peer-to-peer equipment and storage rental marketplace, interactive OpenStreetMap views, and a protected administration console.

---

## Key Architecture & Features

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Chart.js (`react-chartjs-2`), Leaflet & OpenStreetMap, Web Speech API (`kn-IN`, `hi-IN`, `en-IN`), and PWA support (`vite-plugin-pwa`).
- **Backend:** Express + Vite (`server.ts`), REST APIs with input validation, `scrypt` password hashing, server-verified sessions, rate limiting, and safe image upload validation.
- **Database:** SQLite (`better-sqlite3`, stored in `data/krishi_mitra.db`) with foreign keys enabled and 17 relational tables (`users`, `sessions`, `password_resets`, `crops`, `farmer_crops`, `markets`, `mandi_prices`, `weather_records`, `equipment_listings`, `storage_listings`, `bookings`, `advisor_history`, `alerts`, `harvest_reminders`, `saved_markets`, `notifications`, `api_logs`, `app_settings`).
- **AI & External Services:**
  - **Open-Meteo + Nominatim:** Geocoding (village, district, Indian PIN code) and 7-day weather forecasts with SQLite caching and rule-based spoilage risk scoring.
  - **Agmarknet / data.gov.in:** Live market sync when `DATA_GOV_API_KEY` is configured; transparently labeled reference snapshot records when offline or unconfigured.
  - **Google Gemini (`gemini-4-hydrogen`):** Structured JSON agricultural advice grounded in user crops, local weather, and mandi prices, with multilingual (`English`, `Kannada`, `Hindi`) rule-based fallback.

---

## Setup & Environment Variables

Copy `.env.example` or configure secrets in your environment:

- `GEMINI_API_KEY`: Server-side Google Gemini API key for AI Krishi Advisor.
- `DATA_GOV_API_KEY` *(optional)*: `data.gov.in` API key for live Agmarknet daily mandi prices.
- `ADMIN_PASSCODE` *(optional)*: Passcode for protected Admin Dashboard elevation. If omitted, the first authenticated user can claim admin setup inline via the **Admin Panel** screen.
- `APP_URL`: Public service URL.

---

## Local Development & Production Deployment

```bash
# Install dependencies
npm install

# Run full-stack development server (Express + Vite middleware on port 3000)
npm run dev

# Type-check
npm run lint

# Build frontend production bundle
npm run build

# Start production server (Node 22+ native TypeScript execution on port 3000)
NODE_ENV=production npm start
```
