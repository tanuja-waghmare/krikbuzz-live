# Krikbuzz Live 🏏

**A real-time cricket match centre with AI-powered insights.**

Krikbuzz Live is a mobile-first, full-stack cricket application that brings live scores, ball-by-ball updates, fan interaction, predictions, leaderboards, and AI-powered match insights together in one platform.

Built for the **AccioJob India Open AI Hackathon – Round 2**.

## 🌐 Live Demo

- **Frontend:** https://krikbuzz-live-fawn-pi.vercel.app/
- **Backend API:** https://krikbuzz-live-api-pytd.onrender.com
- **GitHub Repository:** https://github.com/tanuja-waghmare/krikbuzz-live

## ✨ Features

### 1. Live Match Centre
- Live cricket scoreboard with runs, wickets, overs, and run rate.
- Ball-by-ball match feed.
- Real-time updates using WebSockets.
- Reconnection and missed-ball recovery.
- Automated demo match simulation.

### 2. Authentication and Authorization
- User registration and login.
- JWT-based authentication.
- Password hashing using Argon2.
- Role-based access control for FAN and ADMIN users.
- Protected administrative match simulation.

### 3. Predictions and Leaderboard
- Users can predict runs scored in an over.
- Predictions lock when the relevant over begins.
- Points are awarded based on prediction accuracy.
- Match leaderboard displays user scores.

### 4. Fan Chat
- Match-specific real-time fan chat.
- AI-powered message moderation.
- Rate limiting to reduce spam.
- Persistent chat history stored in PostgreSQL.
- Previous messages are restored after page refresh.

### 5. AI-Powered Features
- AI-generated ball commentary.
- Ask the Match assistant for match-related questions.
- AI-generated match summaries.
- Responses use recorded match information as context.
- Fallback handling when AI services are temporarily unavailable.

### 6. Progressive Web App
- Installable web application.
- Service worker for frontend asset caching.
- Offline-friendly frontend experience.
- Reconnection support for live match updates.

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Real-time communication | WebSockets (`ws`) |
| AI integration | Google Gemini API |
| Authentication | JWT, Argon2 |
| Validation | Zod |
| PWA | vite-plugin-pwa |
| Deployment | Vercel, Render |
| Version control | Git, GitHub |

## 📁 Project Structure

```text
krikbuzz-live/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── App.tsx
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

## 🚀 Getting Started

### Prerequisites

- Node.js
- npm
- PostgreSQL
- Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/tanuja-waghmare/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Configure the backend

```bash
cd server
npm install
```

Create a `.env` file using `.env.example` and configure:

```env
PORT=3000
CLIENT_URL=http://localhost:5173
DATABASE_URL=your_postgresql_connection_string
JWT_SECRET=your_secret
GEMINI_API_KEY=your_gemini_api_key
```

### 3. Set up the database

Make sure PostgreSQL is running and the database exists.

From the `server` directory, run:

```bash
npx prisma generate
npx prisma migrate dev
```

### 4. Start the backend

```bash
npm run dev
```

### 5. Configure and start the frontend

Open another terminal:

```bash
cd client
npm install
```

Create a `.env` file if you need to override the local API and WebSocket URLs:

```env
VITE_API_URL=http://localhost:3000/api
VITE_WS_URL=ws://localhost:3000/ws
```

Start the frontend:

```bash
npm run dev
```

Open the local URL displayed by Vite.

## 🔐 Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Backend server port |
| `CLIENT_URL` | Allowed frontend origin |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret used for JWT authentication |
| `GEMINI_API_KEY` | Google Gemini API key |
| `VITE_API_URL` | Frontend API endpoint |
| `VITE_WS_URL` | Frontend WebSocket endpoint |

**Security:** Never commit real credentials, API keys, database URLs, or `.env` files to GitHub.

## ☁️ Deployment

The application is deployed using:

- **Vercel:** React frontend hosting.
- **Render:** Express backend and PostgreSQL database.
- **WebSockets:** Real-time communication between the backend and connected clients.

The frontend communicates with the backend through HTTP API requests and WebSocket connections.

## 🩺 Backend Health Check

Visit:

```text
https://krikbuzz-live-api-pytd.onrender.com/
```

Expected response:

```json
{
  "status": "ok"
}
```

## 🔮 Future Improvements

- Redis Pub/Sub for multi-instance real-time scaling.
- Push notifications for important match events.
- Integration with external cricket data providers.
- Expanded automated testing and monitoring.
- More advanced cricket analytics and prediction models.

## 🎯 Project Purpose

Krikbuzz Live was developed for the AccioJob India Open AI competition to demonstrate full-stack development, real-time communication, database integration, authentication, AI integration, and deployment of a complete web application.

**Built with React, Node.js, PostgreSQL, WebSockets, and Google Gemini.**