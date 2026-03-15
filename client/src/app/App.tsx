import React, { useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, useParams, useNavigate, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { BoardProvider, useBoardContext } from "./context/BoardContext";
import { AuthProvider, useAuthContext } from "./context/AuthContext";
import { Navbar } from "./components/Navbar";
import { AppSidebar } from "./components/AppSidebar";
import { BoardView } from "./components/BoardView";
import { BoardList } from "./components/BoardList";
import { AuthModal } from "./components/AuthModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { VerifyEmailPage } from "./components/VerifyEmailPage";
import { ResetPasswordPage } from "./components/ResetPasswordPage";
import { EmailVerificationBanner } from "./components/EmailVerificationBanner";
import { ForgotPasswordModal } from "./components/ForgotPasswordModal";
import type { AuthUser } from "./services/api";

// ── Board route — loads board by URL param ────────────────────────
function BoardRoute() {
  const { boardId } = useParams<{ boardId: string }>();
  const { cardId }  = useParams<{ cardId?: string }>();
  const { loadBoard, activeBoard, isLoadingBoard, setPendingOpenCardId } = useBoardContext();

  useEffect(() => {
    if (!boardId) return;
    if (activeBoard?.id === boardId) return;
    loadBoard(boardId).catch(console.error);
  }, [boardId, loadBoard, activeBoard?.id]);

  useEffect(() => {
    if (cardId) setPendingOpenCardId(cardId);
  }, [cardId, setPendingOpenCardId]);

  if (!boardId) return <Navigate to="/" replace />;
  if (isLoadingBoard) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-white/40 text-sm">Loading board…</div>
      </div>
    );
  }
  return <BoardView />;
}

// ── Shell wrapping all authenticated content ──────────────────────
function AppShell({ onLogout }: { onLogout: () => void }) {
  const { activeBoard, setActiveBoard } = useBoardContext();
  const { user } = useAuthContext();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1024px)");
    if (mq.matches) setSidebarOpen(false);
    const handler = (e: MediaQueryListEvent) => { if (e.matches) setSidebarOpen(false); };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const handleNavigateHome = () => { setActiveBoard(null); navigate("/"); };

  return (
    <div className="h-screen flex flex-col bg-[#0f0f23] overflow-hidden">
      {/* Show banner until user verifies their email (emailVerified === false means
          they've registered but not yet clicked the link; undefined means we don't
          know yet — don't show the banner until we do) */}
      {user && user.emailVerified === false && (
        <EmailVerificationBanner email={user.email} />
      )}
      <Navbar onToggleSidebar={() => setSidebarOpen((p) => !p)} onLogout={onLogout} />
      <div className="flex flex-1 overflow-hidden">
        <AppSidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onNavigateHome={handleNavigateHome}
          onLogout={onLogout}
        />
        <Routes>
          <Route path="/"                                element={<BoardList />} />
          <Route path="/board/:boardId"                  element={<BoardRoute />} />
          <Route path="/board/:boardId/card/:cardId"     element={<BoardRoute />} />
          <Route path="*"                                element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
}

// ── Main app content (auth-gated) ─────────────────────────────────
function AppContent() {
  const { user, isLoading, login, logout } = useAuthContext();
  const navigate = useNavigate();
  const [authOpen, setAuthOpen]       = useState(false);
  const [authMode, setAuthMode]       = useState<"login" | "signup">("login");
  const [forgotOpen, setForgotOpen]   = useState(false);

  useEffect(() => {
    if (!isLoading && !user) setAuthOpen(true);
  }, [user, isLoading]);

  const handleLogout = async () => { await logout(); navigate("/"); };

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#0f0f23]">
        <div className="text-white/60">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <Toaster position="top-right" richColors theme="dark" />
        <AuthModal
          open={authOpen}
          mode={authMode}
          onClose={() => {}}
          onSuccess={(accessToken: string, userData: AuthUser) => {
            login(accessToken, userData);
            setAuthOpen(false);
          }}
          onSwitchMode={() => setAuthMode(authMode === "login" ? "signup" : "login")}
          onForgotPassword={() => { setAuthOpen(false); setForgotOpen(true); }}
        />
        <ForgotPasswordModal open={forgotOpen} onClose={() => { setForgotOpen(false); setAuthOpen(true); }} />
      </>
    );
  }

  return (
    <>
      <Toaster position="top-right" richColors theme="dark" />
      <AppShell onLogout={() => void handleLogout()} />
    </>
  );
}

// ── Root ──────────────────────────────────────────────────────────
export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          {/* Public routes — accessible without login */}
          <Routes>
            <Route path="/verify-email"  element={<VerifyEmailPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/*"
              element={
                <BoardProvider>
                  <AppContent />
                </BoardProvider>
              }
            />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
