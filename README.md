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
- `ADMIN_USERNAME` / `ADMIN_PASSWORD` — Admin portal credentials
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — Optional SMTP settings for email notifications
- `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` — Optional Meta WhatsApp Cloud API settings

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
