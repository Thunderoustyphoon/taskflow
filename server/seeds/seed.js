// ------------------------------------------------------------------
// Seed Script — server/seeds/seed.js
// Clears the database and populates it with realistic mock data.
//
// Usage:
//   node server/seeds/seed.js
//   # or from inside the server/ directory:
//   node seeds/seed.js
//
// Prerequisites: .env must have a valid MONGO_URI
// ------------------------------------------------------------------
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";

// Load .env from server/ directory
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

// Models
import User from "../models/User.js";
import Workspace from "../models/Workspace.js";
import Board from "../models/Board.js";
import Column from "../models/Column.js";
import Card from "../models/Card.js";
import Comment from "../models/Comment.js";
import Activity from "../models/Activity.js";
import Attachment from "../models/Attachment.js";

// ── Helpers ────────────────────────────────────────────────────────
const pick  = (arr) => arr[Math.floor(Math.random() * arr.length)];
const range = (n) => Array.from({ length: n }, (_, i) => i);
const rand  = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const COLORS   = ["#6366f1","#ec4899","#f59e0b","#10b981","#8b5cf6","#ef4444","#3b82f6","#14b8a6"];
const AVATARS  = ["", "", "", "", ""];   // empty = initials-only avatar
const BG_URLS  = [
  "https://images.unsplash.com/photo-1640963269654-3fe248c5fba6?w=1080",
  "https://images.unsplash.com/photo-1617634667039-8e4cb277ab46?w=1080",
  "https://images.unsplash.com/photo-1569169507605-f91e088ce91a?w=1080",
  "https://images.unsplash.com/photo-1530176928500-2372a88e00b5?w=1080",
  "https://images.unsplash.com/photo-1600257729950-13a634d32697?w=1080",
];

// ── Seed data ──────────────────────────────────────────────────────
const USERS_DATA = [
  { name: "Aryan Mehta",    email: "aryan@taskflow.dev",  bio: "Full-stack engineer, coffee aficionado ☕" },
  { name: "Priya Sharma",   email: "priya@taskflow.dev",  bio: "Product designer. Loves Figma & dark mode." },
  { name: "Rohan Gupta",    email: "rohan@taskflow.dev",  bio: "Backend wizard 🧙 | MongoDB expert" },
  { name: "Ananya Singh",   email: "ananya@taskflow.dev", bio: "DevOps & cloud ☁️ | kubectl life" },
  { name: "Vikram Reddy",   email: "vikram@taskflow.dev", bio: "QA lead — breaking things so users don't" },
];

const WORKSPACE_NAMES = [
  { name: "Engineering",      icon: "🛠️" },
  { name: "Product Design",   icon: "🎨" },
  { name: "Marketing",        icon: "📢" },
  { name: "Data & Analytics", icon: "📊" },
  { name: "Customer Success", icon: "🤝" },
];

const BOARD_TEMPLATES = [
  {
    title: "Sprint 24 — TaskFlow v2",
    labels: [
      { name: "Bug",         color: "#ef4444" },
      { name: "Feature",     color: "#3b82f6" },
      { name: "Enhancement", color: "#8b5cf6" },
      { name: "Urgent",      color: "#f97316" },
      { name: "Backend",     color: "#10b981" },
      { name: "Frontend",    color: "#ec4899" },
      { name: "DevOps",      color: "#6366f1" },
    ],
    columns: [
      {
        title: "📋 Backlog",
        cards: [
          { title: "Implement password reset flow",          description: "Add /auth/forgot-password and /auth/reset-password endpoints. Send time-limited token via email.", priority: "high",   labels: ["Backend","Feature"],  checklistItems: ["Create DB schema for reset tokens","Build email template","Write controller logic","Add route + middleware","Frontend modal"] },
          { title: "Global rate limiter improvements",       description: "Per-user rate limiting using Redis instead of in-memory store.", priority: "medium", labels: ["Backend","DevOps"],   checklistItems: ["Research redis-rate-limit","Docker compose Redis","Implement per-user keys"] },
          { title: "Dark mode toggle persistence",           description: "Save theme preference to localStorage and sync to user profile.", priority: "low",    labels: ["Frontend"],          checklistItems: ["Add toggle to UserProfileModal","Persist to localStorage","Sync on login"] },
          { title: "Mobile responsive board view",           description: "The board view breaks on screens <768px. Cards need to stack vertically.", priority: "high",   labels: ["Frontend","Bug"],    checklistItems: ["Audit breakpoints","Fix column overflow","Test on real devices"] },
          { title: "Workspace invitation via email",         description: "Allow workspace owners to invite members by email even if they don't have an account yet.", priority: "medium", labels: ["Feature","Backend"], checklistItems: ["Design invite token schema","Build invite API","Create invite email","Frontend form"] },
        ],
      },
      {
        title: "🔄 In Progress",
        cards: [
          { title: "Seed script for development",             description: "Create server/seeds/seed.js to populate DB with mock data for e2e testing.", priority: "urgent",  labels: ["Backend"],           checklistItems: ["Clear existing data","Create 5 users","Create workspaces","Create boards+columns+cards","Create comments+activities","Verify with Compass"] },
          { title: "Real-time member presence indicator",    description: "Show which users are currently viewing the same board. Use socket user:joined/user:left events.", priority: "high",   labels: ["Frontend","Feature"],checklistItems: ["Create MemberPresence component","Wire user:joined/user:left in useSocket","Display avatars with green pulse in Navbar","Track activeMemberIds in BoardContext"] },
          { title: "Card duplicate endpoint",                description: "POST /cards/:id/duplicate — deep copy a card into the same column, reset checklist.", priority: "medium", labels: ["Backend","Feature"],  checklistItems: ["Write duplicateCard controller","Add route","Test cascade-copy","Wire to frontend CardActions"] },
        ],
      },
      {
        title: "👀 Review",
        cards: [
          { title: "asyncHandler + ApiError refactor",       description: "Introduce Chai-aur-Code utility pattern across all controllers.", priority: "high",   labels: ["Backend"],           checklistItems: ["Create utils/asyncHandler.js","Create utils/ApiError.js","Create utils/ApiResponse.js","Rewrite all 11 controllers","Update errorHandler to recognise ApiError"] },
          { title: "Socket event audit",                     description: "Map every server emit to a frontend listener. Fill gaps. Create useSocket hook.", priority: "urgent",  labels: ["Frontend","Backend"], checklistItems: ["List all server emits","List all frontend socket.on calls","Identify mismatches","Create centralised useSocket hook","Wire handlers in BoardContext"] },
        ],
      },
      {
        title: "✅ Done",
        cards: [
          { title: "JWT refresh token rotation",             description: "Store token hashes (SHA-256), rotate on each /auth/refresh call, cap at 5 per user.", priority: "high",   labels: ["Backend"],           checklistItems: ["Add User.hashToken() static","Update authController","Cap at MAX_REFRESH_TOKENS","Test reuse detection"] },
          { title: "Cascade delete with transactions",       description: "All destructive operations (deleteBoard, deleteColumn, deleteCard) use MongoDB sessions.", priority: "urgent",  labels: ["Backend"],           checklistItems: ["deleteCard cascade","deleteColumn cascade","deleteBoard cascade","deleteWorkspace cascade","All cloudinary cleanup"] },
          { title: "Global error boundary (React)",          description: "Wrap the entire app in an ErrorBoundary to prevent blank-screen crashes.", priority: "medium", labels: ["Frontend"],          checklistItems: ["Create ErrorBoundary class component","Add to main.tsx","Test with thrown render error"] },
          { title: "Input validation with Joi",              description: "Add Joi schemas to all routes: auth, board, card, column, comment, workspace, user.", priority: "high",   labels: ["Backend"],           checklistItems: ["validate() middleware","authSchemas","boardSchemas","cardSchemas","columnSchemas","commentSchemas","workspaceSchemas","userSchemas"] },
        ],
      },
    ],
  },
  {
    title: "Product Design — Q2 2025",
    labels: [
      { name: "Research",   color: "#8b5cf6" },
      { name: "Design",     color: "#ec4899" },
      { name: "Review",     color: "#f59e0b" },
      { name: "Approved",   color: "#10b981" },
    ],
    columns: [
      {
        title: "📌 Discovery",
        cards: [
          { title: "User interview synthesis",              description: "Analyse 12 user interviews from last sprint. Extract pain points and opportunities.", priority: "high",   labels: ["Research"],  checklistItems: ["Transcribe recordings","Affinity mapping","Write synthesis doc","Share with team"] },
          { title: "Competitive analysis — Trello vs Notion",description: "Side-by-side feature matrix for our top 5 competitors. Focus on real-time collaboration.", priority: "medium", labels: ["Research"],  checklistItems: ["List competitors","Feature matrix","UX scoring","Executive summary"] },
        ],
      },
      {
        title: "🎨 Designing",
        cards: [
          { title: "Card detail modal redesign",             description: "Current modal feels cramped. Explore wider layout with 2-column design.", priority: "high",   labels: ["Design"],    checklistItems: ["Wireframe v1","Prototype in Figma","Team critique session","Iterate to v2","Handoff to eng"] },
          { title: "Onboarding flow — new user",             description: "3-step onboarding: create workspace → create board → invite first member.", priority: "urgent",  labels: ["Design"],    checklistItems: ["Map user journey","Design each step","Micro-copy review","Prototype","A/B test plan"] },
        ],
      },
      {
        title: "✔️ Approved",
        cards: [
          { title: "Color system update",                    description: "Migrate from hard-coded hex values to CSS variables across all components.", priority: "medium", labels: ["Approved"],   checklistItems: ["Define token names","Update Tailwind config","Search and replace in components","Visual QA"] },
        ],
      },
    ],
  },
  {
    title: "Infrastructure & DevOps",
    labels: [
      { name: "P0 — Critical", color: "#ef4444" },
      { name: "P1 — High",     color: "#f97316" },
      { name: "P2 — Medium",   color: "#3b82f6" },
      { name: "On-call",       color: "#8b5cf6" },
    ],
    columns: [
      {
        title: "🔥 Incidents",
        cards: [
          { title: "DB connection pool exhaustion",          description: "Prod MongoDB hitting 100 connections. Add query-level logging and investigate slow queries.", priority: "urgent",  labels: ["P0 — Critical","On-call"], checklistItems: ["Add query profiling","Identify N+1 queries","Increase pool size","Add connection monitoring"] },
        ],
      },
      {
        title: "🏗 Infrastructure",
        cards: [
          { title: "Docker-compose for local dev",           description: "Single docker-compose.yml: mongodb, server, client with hot-reload volumes.", priority: "high",   labels: ["P1 — High"],   checklistItems: ["MongoDB service","Express service","Vite client service","Volume mounts",".env.docker file"] },
          { title: "GitHub Actions CI pipeline",             description: "On every PR: lint → type-check → test → build. Block merge on failure.", priority: "high",   labels: ["P1 — High"],   checklistItems: ["Lint job","Type-check job","Jest unit tests","Build job","PR status checks"] },
          { title: "Prometheus + Grafana monitoring",        description: "Expose /metrics from Express. Build dashboard: request latency, error rate, DB pool.", priority: "medium", labels: ["P2 — Medium"],  checklistItems: ["Install prom-client","Add metrics middleware","Docker compose Grafana","Build dashboard","Alert rules"] },
        ],
      },
      {
        title: "✅ Done",
        cards: [
          { title: "Helmet security headers",                description: "Added helmet() middleware with custom CSP allowing Cloudinary and Unsplash domains.", priority: "high",   labels: ["P1 — High"],   checklistItems: ["Install helmet","Configure CSP","Test with securityheaders.com","Document config"] },
          { title: "Rate limiters per endpoint type",        description: "apiLimiter (200/15min), authLimiter (20/15min), uploadLimiter (30/15min), searchLimiter (60/min).", priority: "high",   labels: ["P1 — High"],   checklistItems: ["Install express-rate-limit","Configure 4 limiters","Apply to routes","Test with artillery"] },
        ],
      },
    ],
  },
  // ── Board 4: Data & Analytics workspace ──────────────────────────
  {
    title: "Analytics — Q2 2026",
    labels: [
      { name: "Dashboard", color: "#3b82f6" },
      { name: "Pipeline",  color: "#8b5cf6" },
      { name: "Alert",     color: "#ef4444" },
      { name: "Report",    color: "#10b981" },
    ],
    columns: [
      {
        title: "📐 Planning",
        cards: [
          { title: "Define KPI tracking framework",     description: "Agree on key metrics: DAU, MAU, churn, MRR, ARPU, NPS.", priority: "high",   labels: ["Dashboard"], checklistItems: ["List KPIs with owners","Map to DB fields","Create Metabase dashboard"] },
          { title: "Set up event schema in Amplitude",  description: "Define track() calls for board_created, card_moved, comment_added.", priority: "medium", labels: ["Pipeline"],  checklistItems: ["Draft event taxonomy","Review with product","Implement SDK calls"] },
        ],
      },
      {
        title: "🔨 Building",
        cards: [
          { title: "Build weekly retention cohort report", description: "D7 and D30 retention by signup date cohort.", priority: "medium", labels: ["Report"],    checklistItems: ["Write SQL","Schedule in Metabase","Add to Notion weekly doc"] },
          { title: "Funnel drop-off analysis",             description: "Track signup → board_created → card_created path.", priority: "high",   labels: ["Dashboard"], checklistItems: ["Define funnel steps","Query Amplitude","Identify top drop-off"] },
        ],
      },
      {
        title: "✅ Done",
        cards: [
          { title: "Prometheus + Grafana setup",    description: "Server metrics exposed at /metrics. Grafana dashboard for p50/p95 latency.", priority: "high",   labels: ["Alert"],    checklistItems: ["Install prom-client","Expose /metrics","Create Grafana board","Add alerting rules"] },
        ],
      },
    ],
  },
  // ── Board 5: Customer Success workspace ──────────────────────────
  {
    title: "Customer Onboarding",
    labels: [
      { name: "Onboarding", color: "#f59e0b" },
      { name: "Support",    color: "#ec4899" },
      { name: "Churn Risk", color: "#ef4444" },
      { name: "Success",    color: "#10b981" },
    ],
    columns: [
      {
        title: "🆕 New Customers",
        cards: [
          { title: "Welcome email sequence",     description: "Day 0, 3, 7, 14 automated emails via Resend. Onboarding checklist in email.", priority: "high",   labels: ["Onboarding"], checklistItems: ["Write email copy","Set up Resend sequences","Test trigger logic","A/B test subject lines"] },
          { title: "In-app onboarding checklist", description: "Inline checklist: create workspace → create board → invite member → create card.", priority: "high",   labels: ["Onboarding"], checklistItems: ["Design checklist UI","Track completion in DB","Dismiss after 100%","Add confetti 🎉"] },
        ],
      },
      {
        title: "⚠️ At Risk",
        cards: [
          { title: "Churn prediction model v1",  description: "Identify users with 0 boards after 7 days and trigger save flow.", priority: "urgent", labels: ["Churn Risk"], checklistItems: ["Define at-risk criteria","Write detection query","Build notification trigger","Measure impact"] },
        ],
      },
      {
        title: "✅ Closed Won",
        cards: [
          { title: "NPS survey at day 30",      description: "Send NPS survey after 30 days active. Target score > 50.", priority: "medium", labels: ["Success"],    checklistItems: ["Choose survey tool","Integrate webhook","Build dashboard","Share results weekly"] },
        ],
      },
    ],
  },
  // ── Board 6: Marketing workspace ─────────────────────────────────
  {
    title: "Content Calendar — Q2",
    labels: [
      { name: "Blog",       color: "#3b82f6" },
      { name: "Social",     color: "#ec4899" },
      { name: "SEO",        color: "#10b981" },
      { name: "Campaign",   color: "#f59e0b" },
    ],
    columns: [
      {
        title: "💡 Ideas",
        cards: [
          { title: "\"How we built real-time collaboration\" blog post", description: "Technical deep-dive on Socket.io, optimistic locking, fractional indexing.", priority: "medium", labels: ["Blog","SEO"],   checklistItems: ["Outline draft","Write first draft","Technical review","Publish to blog"] },
          { title: "Twitter thread: 10 Kanban tips for engineers",       description: "Practical tips from our own usage. Link to product.", priority: "low",    labels: ["Social"],  checklistItems: ["Write 10 tweets","Design images","Schedule in Buffer"] },
        ],
      },
      {
        title: "✍️ In Progress",
        cards: [
          { title: "Product Hunt launch checklist",  description: "Coordinate launch: maker post, hunter, assets, response strategy.", priority: "urgent", labels: ["Campaign"], checklistItems: ["Find hunter","Prepare assets","Write tagline","Draft maker comment","Schedule 12:01am PST"] },
        ],
      },
      {
        title: "📅 Scheduled",
        cards: [
          { title: "Monthly newsletter — April",  description: "Product updates, new features, customer spotlight.", priority: "medium", labels: ["Campaign"], checklistItems: ["Draft content","Design header","Review with team","Send via Resend"] },
        ],
      },
    ],
  },
];

const COMMENT_TEXTS = [
  "This is blocked until we get the API design approved — tagging @priya for input.",
  "Just pushed a draft PR, ready for review 👀",
  "I ran into an edge case with fractional indexing when inserting between two adjacent cards. Will open a sub-issue.",
  "Confirmed this reproduces in staging. Stack trace attached in Slack #eng-alerts.",
  "Done! Merged to main. Deployed to staging at 14:32 UTC.",
  "Need design sign-off before I can start the frontend work here.",
  "The MongoDB transaction approach solved the data inconsistency. All e2e tests green ✅",
  "Can we bump priority? This is causing user-facing issues in production right now.",
  "Added error handling and wrote unit tests. Coverage at 87% for this controller.",
  "The Joi validation schema covers all edge cases now including nested checklist items.",
];

// ── Main ───────────────────────────────────────────────────────────
async function clearAll() {
  console.log("\n🗑   Clearing all TaskFlow data…\n");
  if (!process.env.MONGO_URI) { console.error("❌  MONGO_URI not found."); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI);
  console.log("📦  Connected to MongoDB:", mongoose.connection.host);
  await Promise.all([
    User.deleteMany({}), Workspace.deleteMany({}), Board.deleteMany({}),
    Column.deleteMany({}), Card.deleteMany({}), Comment.deleteMany({}),
    Activity.deleteMany({}), Attachment.deleteMany({}),
  ]);
  console.log("✅  All collections cleared.\n");
  await mongoose.connection.close();
  process.exit(0);
}

async function seed() {
  console.log("\n🌱  TaskFlow seed script starting…\n");

  if (!process.env.MONGO_URI) {
    console.error("❌  MONGO_URI not found. Set it in server/.env");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("📦  Connected to MongoDB:", mongoose.connection.host);

  // ── 1. Clear all collections ────────────────────────────────────
  console.log("\n🗑   Clearing existing data…");
  await Promise.all([
    User.deleteMany({}),
    Workspace.deleteMany({}),
    Board.deleteMany({}),
    Column.deleteMany({}),
    Card.deleteMany({}),
    Comment.deleteMany({}),
    Activity.deleteMany({}),
    Attachment.deleteMany({}),
  ]);
  console.log("    ✓ All collections cleared");

  // ── 2. Create users ─────────────────────────────────────────────
  console.log("\n👤  Creating users…");
  const PASSWORD_HASH = await bcrypt.hash("Password1!", 12);
  const users = await User.insertMany(
    USERS_DATA.map((u, i) => ({
      ...u,
      password: PASSWORD_HASH,
      color: COLORS[i % COLORS.length],
      initials: u.name.split(" ").map((p) => p[0]).join("").toUpperCase().slice(0, 2),
      online: i < 3, // first 3 users appear online
    }))
  );
  console.log(`    ✓ ${users.length} users created`);
  console.log("    📋 Login credentials (all use password: Password1!):");
  users.forEach((u) => console.log(`       ${u.email}  (${u.name})`));

  const [owner, ...rest] = users;

  // ── 3. Create workspaces ─────────────────────────────────────────
  console.log("\n🏢  Creating workspaces…");
  const workspaces = await Workspace.insertMany(
    WORKSPACE_NAMES.map(({ name, icon }, i) => ({
      name,
      icon,
      owner: owner._id,
      members: [owner._id, ...rest.slice(0, Math.min(i + 1, rest.length)).map((u) => u._id)],
    }))
  );
  console.log(`    ✓ ${workspaces.length} workspaces created`);

  // ── 4. Create boards, columns, cards ─────────────────────────────
  console.log("\n📋  Creating boards, columns, and cards…");

  let totalCards = 0;
  let totalComments = 0;
  let totalActivities = 0;

  // Board-to-workspace mapping: 0→Engineering, 1→Product Design, 2→Marketing, 3→Data, 4→Customer Success, 5→Marketing(2nd board)
  const wsIndexForBoard = [0, 1, 2, 3, 4, 2];

  for (let bi = 0; bi < BOARD_TEMPLATES.length; bi++) {
    const tmpl = BOARD_TEMPLATES[bi];
    const wsIdx = wsIndexForBoard[bi] ?? (bi % workspaces.length);
    const ws = workspaces[wsIdx];

    // Board members: owner + 2-3 random others
    const boardMembers = [owner._id, ...rest.slice(0, rand(2, 3)).map((u) => u._id)];
    const roleMap = {};
    boardMembers.forEach((id, idx) => { roleMap[id.toString()] = idx === 0 ? "admin" : "editor"; });

    const board = await Board.create({
      title: tmpl.title,
      background: BG_URLS[bi % BG_URLS.length],
      workspace: ws._id,
      owner: owner._id,
      members: boardMembers,
      roles: roleMap,
      labels: tmpl.labels,
      starred: bi === 0,
    });

    ws.boards.push(board._id);
    await ws.save();

    // Columns
    for (let ci = 0; ci < tmpl.columns.length; ci++) {
      const colTmpl = tmpl.columns[ci];

      const column = await Column.create({
        title: colTmpl.title,
        board: board._id,
        color: COLORS[(ci * 2) % COLORS.length],
        position: ci,
      });

      board.columns.push(column._id);

      // Cards
      for (let ki = 0; ki < colTmpl.cards.length; ki++) {
        const cardTmpl = colTmpl.cards[ki];
        const assignees = boardMembers.slice(0, rand(1, Math.min(3, boardMembers.length)));
        const labelObjects = (cardTmpl.labels ?? []).map((ln) => tmpl.labels.find((l) => l.name === ln)).filter(Boolean);
        const dueDate = Math.random() > 0.4
          ? new Date(Date.now() + rand(-7, 30) * 24 * 60 * 60 * 1000)
          : undefined;

        const checklist = (cardTmpl.checklistItems ?? []).map((text, idx) => ({
          text,
          completed: idx < Math.floor((cardTmpl.checklistItems?.length ?? 0) * 0.4),
        }));

        const card = await Card.create({
          title: cardTmpl.title,
          description: cardTmpl.description,
          column: column._id,
          board: board._id,
          fractionalIndex: (ki + 1) * 1000,
          priority: cardTmpl.priority,
          labels: labelObjects,
          assignees,
          dueDate,
          checklist,
          comments: 0,
          attachments: 0,
        });

        column.cards.push(card._id);
        totalCards++;

        // Comments (0-3 per card)
        const commentCount = rand(0, 3);
        for (let cmi = 0; cmi < commentCount; cmi++) {
          const commenter = pick(boardMembers);
          const comment = await Comment.create({
            card: card._id,
            board: board._id,
            user: commenter,
            content: pick(COMMENT_TEXTS),
          });
          await Card.updateOne({ _id: card._id }, { $inc: { comments: 1 } });
          totalComments++;

          await Activity.create({
            board: board._id,
            card: card._id,
            user: commenter,
            type: "comment",
            action: "commented on the card",
          });
          totalActivities++;
        }

        // Activity: card created
        await Activity.create({
          board: board._id,
          card: card._id,
          user: pick(boardMembers),
          type: "create",
          action: `created card "${card.title}"`,
        });
        totalActivities++;
      }

      await column.save();
    }

    await board.save();
    console.log(`    ✓ "${board.title}" — ${tmpl.columns.length} columns, ${tmpl.columns.reduce((s, c) => s + c.cards.length, 0)} cards`);
  }

  // ── 5. Summary ───────────────────────────────────────────────────
  console.log("\n╔══════════════════════════════════════╗");
  console.log("║          🌱 Seed complete!           ║");
  console.log("╠══════════════════════════════════════╣");
  console.log(`║  👤  Users:       ${String(users.length).padEnd(18)} ║`);
  console.log(`║  🏢  Workspaces:  ${String(workspaces.length).padEnd(18)} ║`);
  console.log(`║  📋  Boards:      ${String(BOARD_TEMPLATES.length).padEnd(18)} ║`);
  console.log(`║  📌  Cards:       ${String(totalCards).padEnd(18)} ║`);
  console.log(`║  💬  Comments:    ${String(totalComments).padEnd(18)} ║`);
  console.log(`║  📊  Activities:  ${String(totalActivities).padEnd(18)} ║`);
  console.log("╠══════════════════════════════════════╣");
  console.log("║  🔑  Password for all: Password1!    ║");
  console.log("╚══════════════════════════════════════╝\n");

  await mongoose.connection.close();
  process.exit(0);
}

if (process.argv.includes("--clear-only")) {
  clearAll().catch((err) => {
    console.error("\n❌  Clear failed:", err);
    mongoose.connection.close().finally(() => process.exit(1));
  });
} else {
  seed().catch((err) => {
    console.error("\n❌  Seed failed:", err);
    mongoose.connection.close().finally(() => process.exit(1));
  });
}
