# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live is a real-time, AI-powered cricket match centre developed for the AccioJob India Open AI Hackathon — Round 2.

The application combines a React frontend, Express backend, PostgreSQL database, WebSocket communication, and Google Gemini AI.

Its main responsibilities are:

- Display live cricket scores and ball-by-ball updates.
- Authenticate fans and administrators.
- Allow users to predict runs and view leaderboards.
- Support real-time fan chat with message moderation.
- Provide AI-powered cricket commentary and match insights.
- Recover missed match events when users reconnect.

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript |
| Frontend tooling | Vite |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Real-time communication | WebSockets (`ws`) |
| AI integration | Google Gemini API |
| Authentication | JWT |
| Password hashing | Argon2 |
| Request validation | Zod |
| PWA | vite-plugin-pwa |
| Frontend hosting | Vercel |
| Backend hosting | Render |

## 3. High-Level Architecture

The system follows a three-layer architecture.

### Layer 1: Frontend

The React application provides the user interface.

Responsibilities:
- User registration and login.
- Live scoreboard display.
- Ball-by-ball event feed.
- Prediction submission.
- Leaderboard display.
- Fan chat.
- Ask the Match assistant.
- Match summary display.

The frontend communicates with the backend through REST API requests and WebSocket connections.

### Layer 2: Backend

The Express application handles business logic and communication.

Responsibilities:
- Authentication and authorization.
- API request processing.
- Database operations.
- Match simulation.
- Prediction validation.
- Chat moderation.
- AI integration.
- WebSocket event broadcasting.

### Layer 3: Database

PostgreSQL stores persistent application data.

Prisma provides database access and handles model relationships, queries, and migrations.

## 4. Database Architecture

The application contains five primary database models and one role enum.

### 4.1 User

Stores registered users.

Fields:
- `id`
- `name`
- `email`
- `password`
- `role`
- `createdAt`

The role enum supports:

- `FAN`
- `ADMIN`

Email addresses are unique.

Passwords are stored as Argon2 hashes rather than plain text.

### 4.2 Match

Stores cricket match information.

Fields:
- `id`
- `name`
- `status`
- `createdAt`

A match has relationships with:
- Ball records.
- Predictions.
- Chat messages.

### 4.3 Ball

Stores individual ball-by-ball events.

Fields:
- `id`
- `matchId`
- `seq`
- `innings`
- `over`
- `ballInOver`
- `runs`
- `extras`
- `extraType`
- `wicket`
- `legalDelivery`
- `batter`
- `bowler`
- `commentary`
- `createdAt`

Important constraints:

- Unique combination of `matchId` and `seq`.
- Index on `matchId` and `seq`.

The sequence number helps maintain the correct order of match events.

### 4.4 Prediction

Stores user predictions for an over.

Fields:
- `id`
- `userId`
- `matchId`
- `innings`
- `over`
- `bucket`
- `points`
- `createdAt`

Prediction buckets:

- `0-5`
- `6-10`
- `11+`

A unique constraint prevents the same user from submitting multiple predictions for the same match, innings, and over.

### 4.5 ChatMessage

Stores fan chat messages.

Fields:
- `id`
- `userId`
- `matchId`
- `text`
- `createdAt`

Messages are associated with a user and a match.

An index on `matchId` and `createdAt` supports chat history retrieval.

### 4.6 Database Relationships

- One User can have multiple Predictions.
- One User can send multiple ChatMessages.
- One Match can contain multiple Balls.
- One Match can have multiple Predictions.
- One Match can contain multiple ChatMessages.

## 5. Backend API Architecture

The backend exposes REST API endpoints through Express routers.

The match router handles match-related functionality.

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/matches` | GET | Retrieve available matches |
| `/api/matches/:id/balls` | GET | Retrieve ball history |
| `/api/matches/:id/scoreboard` | GET | Calculate scoreboard |
| `/api/matches/:id/predictions` | POST | Submit a prediction |
| `/api/matches/:id/leaderboard` | GET | Retrieve leaderboard |
| `/api/matches/:id/simulate` | POST | Start match simulation |
| `/api/matches/:id/chat` | GET | Retrieve chat history |
| `/api/matches/:id/chat` | POST | Send a chat message |
| `/api/matches/:id/summary` | GET | Generate match summary |
| `/api/matches/:id/ask` | POST | Ask the Match assistant |

### Request validation

Zod validates incoming prediction, chat, and AI question data.

Examples:
- Chat messages must contain between 1 and 500 characters.
- AI questions must contain between 3 and 500 characters.
- Prediction buckets must match the supported values.

Invalid requests receive appropriate HTTP error responses.

### Authentication and authorization

JWT authentication protects user-specific operations.

The authorization middleware distinguishes between regular fans and administrators.

Protected operations include:
- Prediction submission.
- Chat history retrieval.
- Sending chat messages.
- Starting the match simulator.

The simulator additionally requires the ADMIN role.

## 6. Authentication Flow

1. A user registers or logs in through the frontend.
2. The backend validates the credentials.
3. Password verification uses Argon2.
4. A JWT is issued after successful authentication.
5. The frontend stores the authentication information.
6. Protected API requests include the JWT.
7. Authentication middleware verifies the token and identifies the user.
8. Administrative operations additionally check the user's role.

The frontend persists the login session using browser local storage.

## 7. Real-Time WebSocket Architecture

WebSockets provide real-time communication between the backend and connected fans.

The WebSocket server uses the `/ws` endpoint.

A connection includes:
- `matchId`: identifies the match.
- `since`: the last ball sequence number received by the client.

### 7.1 Connection and Replay Flow

When a fan connects:

1. The backend validates the match ID and sequence number.
2. The client is registered under the corresponding match.
3. The backend retrieves the latest saved ball sequence.
4. It fetches missed balls after the client's last received sequence.
5. Historical balls are retrieved in ascending sequence order.
6. New events arriving during replay are temporarily buffered.
7. Buffered events are sorted by sequence number.
8. Historical and buffered events are delivered in order.
9. Duplicate or outdated sequence numbers are ignored.

This mechanism supports ordered event replay and recovery after temporary disconnections.

### 7.2 WebSocket Event Types

| Event | Purpose |
|---|---|
| `ball` | Broadcast a new ball event |
| `chat` | Broadcast a fan chat message |
| `commentary` | Broadcast AI-generated commentary |

### 7.3 Event Broadcasting

The backend maintains connected clients grouped by match ID.

When a new ball is generated:
- The ball is saved to PostgreSQL.
- The backend broadcasts the event to connected clients.
- Clients receive the update through WebSockets.

Chat and commentary events are broadcast to fans watching the relevant match.

## 8. Match Simulation Architecture

The match simulator generates demo cricket deliveries automatically.

The simulator is started through an administrator-protected API endpoint.

Process:

1. An administrator requests simulation.
2. The backend verifies the match.
3. It checks whether a simulation is already running for that match.
4. The simulation starts in the background.
5. A ball event is generated.
6. The event is persisted in PostgreSQL.
7. Connected clients receive the event through WebSockets.
8. The simulator waits approximately three seconds before generating the next event.

Simulation stops when the simulator logic determines that the innings is complete or an error occurs.

## 9. Prediction and Leaderboard Architecture

Users submit predictions for the expected runs in an over.

The prediction system:

1. Authenticates the user.
2. Validates the innings, over, and prediction bucket.
3. Checks whether the match exists.
4. Checks whether the selected over has already started.
5. Rejects predictions for an over that has started.
6. Stores the prediction in PostgreSQL.

The database unique constraint prevents duplicate predictions for the same user and over.

The leaderboard groups predictions by user and calculates the accumulated points using the stored `points` field.

## 10. Fan Chat Architecture

Fan chat supports match-specific communication.

### Sending messages

1. The user submits a message.
2. The backend authenticates the user.
3. Zod validates the message.
4. A rate limiter restricts excessive messages.
5. AI moderation evaluates the message.
6. If approved, the message is saved in PostgreSQL.
7. The backend broadcasts the message to connected fans.
8. The sender receives the saved message response.

### Chat history

The authenticated chat history endpoint retrieves the latest 100 messages for a match.

Messages are returned in chronological order.

The frontend loads the stored messages when the chat panel opens, allowing chat history to remain available after a page refresh.

## 11. AI Integration Architecture

Krikbuzz Live integrates Google Gemini using the `@google/genai` SDK.

The configured model is `gemini-2.5-flash`.

A reusable Gemini client avoids creating a new client for every request.

### 11.1 Chat Moderation

Gemini evaluates fan messages for:
- Targeted harassment.
- Hate speech.
- Discriminatory attacks.
- Threats and encouragement of violence.
- Severe abusive language.

Ordinary cricket banter, disagreement, and harmless jokes are intended to be allowed.

If Gemini is unavailable, the application uses a local moderation fallback.

The fallback normalizes text and checks a limited set of abusive words, phrases, and threat patterns.

This fallback is a basic safety measure, not a complete replacement for an advanced moderation classifier.

### 11.2 Ball Commentary

Gemini can generate short cricket commentary using the recorded delivery information.

The prompt restricts the model to supplied facts.

To control API usage, Gemini commentary requests are limited to approximately one every 15 seconds.

A deterministic fallback generates commentary from the recorded delivery when Gemini is unavailable or a request is skipped.

### 11.3 Ask the Match

The Ask the Match assistant receives:
- Match name.
- Score information for recorded innings.
- Recent ball events.
- The user's question.

Gemini is instructed to answer using only the supplied match information.

If Gemini is unavailable, a local data-based fallback handles supported questions about scores, wickets, recent deliveries, boundaries, and match progress.

Unsupported questions receive a response indicating insufficient match data.

### 11.4 Match Summary

The summary endpoint retrieves stored ball records and calculates:
- Runs.
- Wickets.
- Overs.
- Run rate.
- Boundaries.
- Extras.
- Important wickets and boundaries.

The calculated statistics and key moments are sent to Gemini for a concise match summary.

If AI generation fails, the backend generates a data-based fallback summary.

The response includes an `aiGenerated` field to indicate whether the summary was generated by Gemini or the fallback.

## 12. Progressive Web App

The frontend uses `vite-plugin-pwa`.

PWA functionality includes:
- Web application manifest.
- Service worker registration.
- Frontend asset caching.
- Installable application support.
- Offline-friendly frontend experience.

The application also uses client-side cached match information and WebSocket reconnection support.

Offline caching does not guarantee that every live feature or backend operation works without an internet connection.

## 13. Deployment Architecture

The application uses separate frontend and backend deployments.

### Frontend — Vercel

Live URL:

https://krikbuzz-live-fawn-pi.vercel.app/

The React application is built using Vite and served through Vercel.

### Backend — Render

Backend URL:

https://krikbuzz-live-api-pytd.onrender.com

The Express server handles REST API requests and WebSocket connections.

### Database — Render PostgreSQL

PostgreSQL stores users, matches, balls, predictions, and chat messages.

Prisma migrations manage database schema changes.

### Communication Flow

1. The browser loads the React frontend from Vercel.
2. The frontend sends REST requests to the Render backend.
3. The frontend establishes a WebSocket connection to the backend.
4. The backend reads and writes persistent data through Prisma.
5. Gemini is called for AI-powered functionality when available.
6. Real-time events are broadcast to connected clients.

## 14. Important Design Decisions

### Persistent event storage

Ball events and chat messages are stored in PostgreSQL so that important application data survives page refreshes and reconnections.

### Sequence-based event recovery

Every ball has a sequence number within its match.

The WebSocket replay mechanism uses this sequence to recover missed events and preserve their order.

### Role-based access control

Separating FAN and ADMIN roles protects administrative functionality from ordinary users.

### AI fallback mechanisms

Fallback logic helps maintain basic application functionality when the external AI service is unavailable or rate-limited.

### Database constraints

Unique constraints prevent duplicate user emails, duplicate ball sequences, and duplicate predictions for the same user and over.

## 15. Current Limitations and Future Improvements

The current implementation is designed as a hackathon-scale application.

Potential improvements include:

- Redis Pub/Sub for multi-instance WebSocket broadcasting.
- Persistent distributed simulator coordination.
- Distributed rate limiting.
- More advanced chat moderation and abuse detection.
- Automated integration and end-to-end testing.
- Push notifications for important match events.
- Integration with external live cricket data providers.
- Improved monitoring, logging, and operational alerting.

Some coordination data, including connected WebSocket clients, running simulations, and chat rate-limit counters, is maintained in backend process memory. A distributed deployment would require shared coordination infrastructure.

## 16. Conclusion

Krikbuzz Live demonstrates how modern full-stack technologies can be combined to build a real-time, AI-powered cricket application.

The project brings together:

- React-based user interfaces.
- REST API development.
- PostgreSQL data persistence.
- Real-time WebSocket communication.
- JWT-based authentication.
- Role-based authorization.
- AI-powered moderation and match insights.
- Progressive Web App capabilities.
- Cloud deployment.

The architecture prioritizes real-time updates, persistent match data, recovery from temporary disconnections, and graceful handling of AI service failures.

---

**Project:** Krikbuzz Live  
**Competition:** AccioJob India Open AI — Round 2  
**GitHub:** https://github.com/tanuja-waghmare/krikbuzz-live  
**Live Application:** https://krikbuzz-live-fawn-pi.vercel.app/