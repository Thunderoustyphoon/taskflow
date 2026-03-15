# TaskFlow — Full-Stack Kanban Board

A production-grade Trello-style project management app built with the MERN stack and Socket.io real-time collaboration.

![Tech Stack](https://img.shields.io/badge/stack-MERN-blue) ![Socket.io](https://img.shields.io/badge/realtime-Socket.io-black) ![TypeScript](https://img.shields.io/badge/language-TypeScript-blue) ![License](https://img.shields.io/badge/license-MIT-green)

---

## Features

- **Kanban boards** — drag-and-drop cards across columns with fractional indexing and optimistic concurrency control
- **Real-time collaboration** — all card moves, edits, and comments sync instantly via Socket.io across all connected clients
- **Workspaces** — organize boards into workspaces; invite team members with role-based access (viewer / editor / admin)
- **Card detail** — rich cards with labels, assignees, due dates, priority levels, checklists, file attachments, and threaded comments
- **Authentication** — JWT access + refresh token rotation with silent refresh, account lockout, and token reuse detection
- **Search** — full-text search across boards and cards (MongoDB text indexes)
- **Recently viewed** — server-tracked board visit history per user
- **Cloudinary** — image uploads for board covers and card attachments
- **Production-hardened** — Helmet.js, CORS, rate limiting, global error boundary, graceful shutdown

---

## Project Structure

```
taskflow/
├── client/                    # React 18 + TypeScript + Vite
│   ├── src/
│   │   └── app/
│   │       ├── components/    # UI components (BoardView, KanbanCard, Sidebar…)
│   │       ├── context/       # AuthContext, BoardContext
│   │       ├── hooks/         # useSocket, useSidebarData
│   │       ├── services/      # API client, Socket.io client
│   │       └── data/          # Static data (labels, etc.)
│   ├── public/
│   ├── index.html
│   ├── vite.config.ts         # Dev proxy for API + WebSocket
│   └── package.json
│
├── server/                    # Node.js + Express + MongoDB
│   ├── config/                # DB, Cloudinary, logger, env validation
│   ├── controllers/           # Auth, Board, Card, Column, Workspace…
│   ├── middleware/            # Auth, rate limiter, error handler, validate
│   ├── models/                # Mongoose schemas (User, Board, Card…)
│   ├── routes/                # Express routers
│   ├── seeds/                 # seed.js — 5 workspaces, 6 boards, 5 users
│   ├── socket/                # Socket.io server (board rooms, presence)
│   ├── utils/                 # asyncHandler, ApiError, ApiResponse
│   ├── index.js               # Express app entry point
│   └── package.json
│
├── package.json               # Root — concurrently dev scripts
├── .gitignore
└── README.md
```

---

## Quick Start

### Prerequisites

| Tool | Minimum version |
|------|----------------|
| Node.js | 18.x |
| npm | 9.x |
| MongoDB | 6.x (local) or MongoDB Atlas |
| Cloudinary account | Free tier is sufficient |

### 1 — Clone and install

```bash
git clone https://github.com/yourname/taskflow.git
cd taskflow

# Install all dependencies in one command
npm run install:all
```

### 2 — Configure environment variables

```bash
# Server
cp server/.env.example server/.env
# Fill in: MONGO_URI, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET,
#          CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET

# Client
cp client/.env.example client/.env
# Fill in: VITE_CLOUDINARY_CLOUD_NAME, VITE_CLOUDINARY_UPLOAD_PRESET
```

**Generate secure JWT secrets:**
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 3 — Seed the database

```bash
npm run seed
```

This creates **5 workspaces**, **6 boards**, **5 users**, and realistic cards with checklists and comments.

**Seed credentials (all use the same password):**

| Name | Email | Password |
|------|-------|----------|
| Aryan Mehta | aryan@taskflow.dev | Password1! |
| Priya Sharma | priya@taskflow.dev | Password1! |
| Rohan Gupta | rohan@taskflow.dev | Password1! |
| Ananya Singh | ananya@taskflow.dev | Password1! |
| Vikram Reddy | vikram@taskflow.dev | Password1! |

### 4 — Start development servers

```bash
npm run dev
```

This starts both servers concurrently:
- **Client** → http://localhost:5173
- **Server** → http://localhost:5000
- **API health** → http://localhost:5000/api/health

---

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start client + server concurrently |
| `npm run dev:client` | Start Vite dev server only |
| `npm run dev:server` | Start Express with nodemon only |
| `npm run build` | Production build of the React client |
| `npm run seed` | Clear DB and seed with demo data |
| `npm run start:server` | Start Express in production mode |

---

## API Overview

All endpoints are prefixed with `/api`. All protected routes require `Authorization: Bearer <token>`.

### Auth
| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/register` | Register new user |
| POST | `/auth/login` | Login, returns access + refresh tokens |
| POST | `/auth/refresh` | Silent token refresh via httpOnly cookie |
| POST | `/auth/logout` | Invalidate refresh token |
| GET | `/auth/me` | Get current user |

### Boards
| Method | Path | Description |
|--------|------|-------------|
| GET | `/boards` | Get all user's boards |
| POST | `/boards` | Create board |
| GET | `/boards/recent` | Last 8 viewed boards |
| GET | `/boards/:id` | Get board with columns + cards |
| PATCH | `/boards/:id` | Update board (title, starred, background) |
| DELETE | `/boards/:id` | Delete board |
| POST | `/boards/:id/view` | Track board visit (for Recent list) |
| POST | `/boards/:id/members` | Add member to board |

### Cards
| Method | Path | Description |
|--------|------|-------------|
| POST | `/cards` | Create card |
| PATCH | `/cards/:id` | Update card fields |
| DELETE | `/cards/:id` | Delete card |
| POST | `/cards/move` | Move card (HTTP fallback when socket unavailable) |
| PATCH | `/cards/:id/archive` | Archive card |

### Workspaces
| Method | Path | Description |
|--------|------|-------------|
| GET | `/workspaces` | Get all workspaces (with boards populated) |
| POST | `/workspaces` | Create workspace |
| PATCH | `/workspaces/:id` | Update workspace |
| DELETE | `/workspaces/:id` | Delete workspace (cascades to all boards/cards) |
| POST | `/workspaces/:id/members` | Add member |

---

## Real-Time Events (Socket.io)

Clients join board-specific rooms (`board:<boardId>`). All events are scoped to the room.

### Server → Client
| Event | Payload |
|-------|---------|
| `card:created` | `{ card, columnId, boardId, createdBy }` |
| `card:updated` | `{ cardId, updates, updatedBy }` |
| `card:moved` | `{ cardId, sourceColumnId, destColumnId, destIndex, newVersion, newFractionalIndex }` |
| `card:move:conflict` | `{ cardId, currentVersion, message }` |
| `card:deleted` | `{ cardId, columnId }` |
| `card:archived` | `{ cardId, columnId }` |
| `column:created` | `{ column, boardId }` |
| `column:updated` | `{ column, boardId }` |
| `column:deleted` | `{ columnId, boardId }` |
| `user:joined` | `{ userId, name, initials, color }` |
| `user:left` | `{ userId }` |

### Client → Server
| Event | Description |
|-------|-------------|
| `board:join` | Join a board's socket room |
| `board:leave` | Leave a board's socket room |
| `card:move` | Move a card (with optimistic concurrency version) |

---

## Architecture Decisions

### Fractional Indexing
Cards use `fractionalIndex` (float64) for O(1) re-ordering without rewriting the entire column. An automatic rebalance fires when float64 precision is near-exhausted (bisection midpoint equals one endpoint).

### Optimistic Concurrency Control
Every `card:move` carries an `expectedVersion`. If the server's current version doesn't match, a `card:move:conflict` is emitted and the board state is automatically reloaded on the conflicting client.

### Silent Token Refresh
The API client coalesces all concurrent 401 responses into a single refresh call via a `refreshPromise` singleton. After a successful refresh, all queued requests retry automatically. If the refresh also fails, a `taskflow:session-expired` event is dispatched and the user is redirected to login.

### Rate Limiting
- Auth routes (`/api/auth/login`, `/api/auth/register`): 20 requests per 15 minutes
- General API: 200 requests per 15 minutes
- Upload routes: 30 requests per 15 minutes
- Search: 60 requests per minute

---

## Production Deployment

### Environment
Set `NODE_ENV=production` and update `CLIENT_URL` to your actual domain.

### Build and serve
```bash
# Build the React client
npm run build

# The built files are in client/dist/
# Serve them via Nginx or configure Express to serve them:
# app.use(express.static(path.join(__dirname, '../client/dist')));
```

### MongoDB
Use MongoDB Atlas for production. Enable connection pooling (`MONGO_POOL_SIZE=10` is the default).

### Cloudinary
Create an **unsigned upload preset** named `taskflow_unsigned` (or set `CLOUDINARY_UPLOAD_PRESET` to your preset name) for client-side direct image uploads.

---

## Security Checklist

- [x] Helmet.js security headers (CSP, HSTS, X-Frame-Options…)
- [x] CORS locked to `CLIENT_URL`
- [x] Rate limiting on auth and API routes
- [x] JWT refresh tokens stored as SHA-256 hashes in MongoDB
- [x] Refresh token rotation with reuse detection (all sessions revoked on reuse)
- [x] Account lockout after 10 failed login attempts (30-minute lockout)
- [x] HttpOnly cookie for refresh token
- [x] Input validation via Joi on all mutation endpoints
- [x] MongoDB ObjectId validation (CastError → 400)
- [x] Board membership check on every board operation (`requireBoardAccess`)
- [x] Socket.io board-join guard (must join room before emitting card events)
- [x] Passwords never logged or returned in API responses

---

## License

MIT
