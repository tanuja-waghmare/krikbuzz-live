
# Krikbuzz Live 🏏

**A real-time cricket match centre with AI-powered insights.**

Krikbuzz Live is a mobile-first full-stack web application that brings live cricket scores, ball-by-ball commentary, fan interaction, predictions, and AI-powered match insights together in one platform.

## Features

### Live Match Centre
- Live cricket scoreboard.
- Ball-by-ball updates.
- Real-time updates using WebSockets.
- Reconnection and missed-ball recovery.

### User Authentication
- User registration and login.
- JWT-based authentication.
- Password hashing with Argon2.
- Role-based access control for fans and administrators.

### Predictions and Leaderboard
- Predict runs scored in an over.
- Predictions lock when an over begins.
- Points awarded based on prediction accuracy.
- Live leaderboard.

### Fan Chat
- Real-time match-specific chat.
- AI-powered message moderation.
- Rate limiting to prevent spam.

### AI Features
- AI-generated ball commentary.
- Ask the Match AI assistant.
- AI-generated match summaries.
- Responses grounded in recorded match information.

### Progressive Web App
- Installable application.
- Service worker for caching frontend assets.
- Offline-friendly frontend experience.
- Cached match information and reconnection support.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Real-time communication | WebSockets (`ws`) |
| AI | Google Gemini API |
| Authentication | JWT, Argon2 |
| Validation | Zod |
| PWA | vite-plugin-pwa |
| Testing | Vitest, Supertest |
| Version control | Git, GitHub |

## Project Structure

```text
krikbuzz-live/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   └── ...
│   ├── .env.example
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── routes/
│   │   ├── ai.ts
│   │   ├── simulator.ts
│   │   ├── websocket.ts
│   │   └── index.ts
│   ├── prisma/
│   ├── .env.example
│   └── package.json
│
└── README.md
```

## Getting Started

### Prerequisites

- Node.js
- npm
- PostgreSQL
- Google Gemini API key

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd krikbuzz-live
```

### 2. Install backend dependencies

```bash
cd server
npm install
```

Create a `.env` file using `.env.example` and configure your database URL, JWT secret, and Gemini API key.

### 3. Set up the database

Ensure PostgreSQL is running and your database exists.

Run the appropriate Prisma migration and client-generation commands for the project configuration.

### 4. Start the backend

```bash
npm run dev
```

### 5. Install frontend dependencies

Open another terminal:

```bash
cd client
npm install
```

Create a `.env` file using `.env.example` if you want to override the default local API and WebSocket URLs.

### 6. Start the frontend

```bash
npm run dev
```

Open the local URL displayed by Vite in your browser.

## Environment Variables

### Client

```env
VITE_API_URL=http://localhost:3000/api
VITE_WS_URL=ws://localhost:3000/ws
```

### Server

```env
PORT=3000
CLIENT_URL=http://localhost:5173
DATABASE_URL=your_postgresql_connection_string
JWT_SECRET=your_secret
GEMINI_API_KEY=your_gemini_api_key
```

Never commit real credentials or `.env` files.

## Health Check

Once the backend is running, visit:

```text
http://localhost:3000/api/health
```

Expected response:

```json
{
  "status": "ok"
}
```

## Future Improvements

- Redis Pub/Sub for multi-instance real-time scaling.
- Push notifications for match events.
- Additional cricket data provider integrations.
- Expanded automated testing and monitoring.

## Project Purpose

Krikbuzz Live was developed as a full-stack project for the AccioJob India Open AI competition, exploring real-time application development, AI integration, backend engineering, and offline-capable web experiences.
