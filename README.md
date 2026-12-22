# CARINN SERVICES

Premium car rental and mobility platform featuring a responsive website, modern vehicle fleet showcase, online booking enquiries, admin portal, and customer-focused travel services.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide Icons
- **Backend:** Node.js, Express, SQLite (`node:sqlite` via `server/db.mjs`), Nodemailer

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and update the values as needed:

```bash
cp .env.example .env
```

Available variables in `.env.example`:

- `PORT` — Backend server port (default: `5000`)
- `ADMIN_USERNAME` / `ADMIN_PASSWORD` — Admin portal credentials (always set a strong password in production)
- `CORS_ORIGIN` — Comma-separated allowed frontend origins (e.g. `https://infothreatitect.github.io`)
- `TRUST_PROXY` — Express `trust proxy` setting when behind a reverse proxy (e.g. `1` on Render/Railway/Nginx)
- `VITE_API_BASE_URL` — Backend API base URL for separate static frontend hosting (e.g. `https://api.example.com`)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — Gmail SMTP settings (use a Google Account **App Password** with 2FA enabled)
- `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `WHATSAPP_RECIPIENT_NUMBER`, `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANG` — Meta WhatsApp Cloud API settings

### Gmail SMTP & WhatsApp Cloud API Setup

- **Gmail SMTP:** Enable 2-Step Verification on the Google account, create an **App Password** (16 characters), and set `SMTP_USER=carinnservices@gmail.com` and `SMTP_PASS=<app-password>` in your backend `.env` or hosting secrets.
- **Meta WhatsApp Cloud API:** Create a Meta Business Portfolio & WhatsApp Business Account, register a dedicated API sender phone number (separate from personal WhatsApp), generate a System User permanent access token, and set `WHATSAPP_PHONE_NUMBER_ID` + `WHATSAPP_CLOUD_TOKEN`. Keep `WHATSAPP_RECIPIENT_NUMBER=919323811331` as the receiving number.
- **Backend Hosting:** GitHub Pages hosts only static frontend files. Deploy the Express + SQLite backend to a persistent Node host (Render, Railway, or VPS with persistent disk for `server/carinn.db`) and configure `VITE_API_BASE_URL` in your frontend build environment.

### 3. Run in development

Start both the Vite frontend and Express backend together:

```bash
npm run dev:all
```

Or run them separately:

```bash
npm run dev     # Frontend (Vite)
npm run server  # Backend (Express)
```

### 4. Build and run for production

```bash
npm run build
npm start
```

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run server` | Start Express backend (`server/index.mjs`) |
| `npm run dev:all` | Run frontend and backend together (`server/dev-runner.mjs`) |
| `npm run build` | Type-check and build production bundle (`dist/`) |
| `npm run preview` | Preview the production Vite build |
| `npm start` | Start the Express server (`server/index.mjs`) |

## Project Structure

```text
├── public/          # Static assets and vehicle/brand images
├── server/          # Express API, SQLite database, notifications, and dev runner
├── src/             # React + TypeScript frontend source
│   ├── components/  # UI sections, modals, mobile shell, and admin portal
│   ├── context/     # Application state context
│   ├── data/        # Brand and initial data
│   ├── services/    # API client
│   └── types/       # TypeScript definitions
├── .env.example     # Environment variable template
├── index.html       # App entry HTML
├── package.json     # Dependencies and scripts
└── vite.config.ts   # Vite configuration
```

## License

See [LICENSE](LICENSE) for details.
