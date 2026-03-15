// ------------------------------------------------------------------
// AppSidebar — Trello-style sidebar
//
// Layout: Fixed header | Scrollable content | Fixed user footer
// The previous version had overflow-hidden on the aside which blocked
// scrolling. This version uses a native overflow-y-auto flex column
// so content scrolls independently of the fixed header/footer.
//
// Trello logic followed:
//  • Starred boards at top (always visible)
//  • Recent boards (up to 5)
//  • Collapsible workspaces with board list + add board
//  • User avatar + name in fixed footer with settings + logout
// ------------------------------------------------------------------
import React, { useState } from "react";
import {
  LayoutDashboard, Star, Clock, Plus, ChevronDown, ChevronRight,
  Settings, Zap, X, Users, AlertCircle, RefreshCw, Building2,
  LogOut, User,
} from "lucide-react";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";
import { useNavigate } from "react-router-dom";
import { useBoardContext } from "../context/BoardContext";
import { useAuthContext } from "../context/AuthContext";
import { useSidebarData } from "../hooks/useSidebarData";
import { CreateBoardModal } from "./CreateBoardModal";
import { InviteMembersModal } from "./InviteMembersModal";
import { SettingsModal } from "./SettingsModal";

interface AppSidebarProps {
  open: boolean;
  onClose: () => void;
  onNavigateHome: () => void;
  onLogout: () => void;
}

export function AppSidebar({ open, onClose, onNavigateHome, onLogout }: AppSidebarProps) {
  const { boards, activeBoard, toggleStar } = useBoardContext();
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const { workspaces, recentBoards, isLoading, error, refresh } = useSidebarData();

  const [expandedWs, setExpandedWs]             = useState<string[]>([]);
  const [createBoardWsId, setCreateBoardWsId]   = useState<string | null>(null);
  const [inviteOpen, setInviteOpen]             = useState(false);
  const [inviteWsId, setInviteWsId]             = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen]         = useState(false);

  // Auto-expand all workspaces on first data load
  const initializedRef = React.useRef(false);
  React.useEffect(() => {
    if (!initializedRef.current && workspaces.length > 0) {
      initializedRef.current = true;
      setExpandedWs(workspaces.map((ws) => ws._id));
    }
  }, [workspaces]);

  const toggleExpand = (wsId: string) =>
    setExpandedWs((prev) => prev.includes(wsId) ? prev.filter((id) => id !== wsId) : [...prev, wsId]);

  const handleBoardClick = (boardId: string) => {
    navigate(`/board/${boardId}`);
    if (window.innerWidth < 1024) onClose();
  };

  const starredBoards = boards.filter((b) => b.starred);
  const activeMemberIds = activeBoard?.members.map((m) => m._id) ?? [];
  const inviteWs = workspaces.find((w) => w._id === inviteWsId);

  return (
    <TooltipProvider delayDuration={200}>
      <>
        {/* Mobile backdrop */}
        {open && (
          <div className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={onClose} />
        )}

        <aside
          className={`
            fixed lg:relative z-50 top-0 left-0 h-full
            flex flex-col bg-[#12122a] border-r border-white/8
            transition-[width] duration-200 ease-out
            ${open ? "w-[260px]" : "w-0 lg:w-0"}
            overflow-hidden
          `}
          role="navigation"
          aria-label="Sidebar navigation"
        >
          {/* ── Fixed header ── */}
          <div className="h-14 flex items-center justify-between px-4 border-b border-white/8 shrink-0 min-w-[260px]">
            <button
              onClick={() => { onNavigateHome(); if (window.innerWidth < 1024) onClose(); }}
              className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
            >
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4 text-white" />
              </div>
              <span className="text-white text-[15px] font-medium">TaskFlow</span>
            </button>
            <Button
              variant="ghost" size="sm"
              onClick={onClose}
              className="text-white/40 hover:text-white hover:bg-white/10 p-1.5"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* ── Scrollable content area (Trello pattern) ── */}
          <div className="flex-1 overflow-y-auto min-w-[260px] scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
            <div className="p-3 space-y-1">

              {/* Quick nav */}
              <NavItem icon={<LayoutDashboard className="w-4 h-4" />} label="Boards"
                active={!activeBoard} onClick={() => { onNavigateHome(); onClose(); }} />

              {/* Starred boards */}
              {starredBoards.length > 0 && (
                <>
                  <SectionLabel icon={<Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />} label="Starred" />
                  {starredBoards.map((board) => (
                    <BoardItem key={board.id} id={board.id} title={board.title} background={board.background}
                      active={activeBoard?.id === board.id} starred
                      onClick={() => handleBoardClick(board.id)}
                      onToggleStar={() => toggleStar(board.id).catch(console.error)} />
                  ))}
                </>
              )}

              {/* Recent boards */}
              {recentBoards.length > 0 && (
                <>
                  <SectionLabel icon={<Clock className="w-3 h-3 text-white/40" />} label="Recent" />
                  {recentBoards.slice(0, 5).map((board) => (
                    <BoardItem key={board._id} id={board._id} title={board.title} background={board.background}
                      active={activeBoard?.id === board._id} starred={board.starred}
                      onClick={() => handleBoardClick(board._id)} />
                  ))}
                </>
              )}

              {/* Divider */}
              {(starredBoards.length > 0 || recentBoards.length > 0) && (
                <div className="h-px bg-white/8 my-2" />
              )}

              {/* Loading */}
              {isLoading && (
                <div className="flex items-center gap-2 px-2 py-2 text-white/30 text-[12px]">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Loading workspaces…
                </div>
              )}

              {/* Error */}
              {error && !isLoading && (
                <div className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-red-500/10 text-red-400 text-[12px]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="flex-1 truncate">Failed to load</span>
                  <button onClick={refresh} className="text-red-300 hover:text-red-200 underline underline-offset-2">Retry</button>
                </div>
              )}

              {/* Empty workspaces */}
              {!isLoading && workspaces.length === 0 && !error && (
                <div className="px-2 py-6 text-center">
                  <Building2 className="w-8 h-8 text-white/10 mx-auto mb-2" />
                  <p className="text-white/30 text-[12px]">No workspaces yet</p>
                  <button onClick={() => setSettingsOpen(true)} className="text-indigo-400 hover:text-indigo-300 text-[12px] mt-1 underline underline-offset-2">
                    Create one in Settings
                  </button>
                </div>
              )}

              {/* Workspaces */}
              {workspaces.map((ws) => {
                const expanded = expandedWs.includes(ws._id);
                const wsBoards = ws.boards ?? [];
                return (
                  <div key={ws._id} className="mb-1">
                    {/* Workspace header row */}
                    <div className="flex items-center group/ws rounded-md hover:bg-white/5 transition-colors">
                      <button
                        onClick={() => toggleExpand(ws._id)}
                        className="flex-1 flex items-center gap-2 px-2 py-1.5 text-white/50 hover:text-white/80 transition-colors min-w-0"
                      >
                        {expanded
                          ? <ChevronDown className="w-3 h-3 shrink-0" />
                          : <ChevronRight className="w-3 h-3 shrink-0" />}
                        <span className="text-[12px] font-medium uppercase tracking-wider truncate">
                          {ws.icon ? `${ws.icon} ` : ""}{ws.name}
                        </span>
                      </button>
                      <div className="flex items-center pr-1 opacity-0 group-hover/ws:opacity-100 transition-opacity">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button onClick={() => setInviteWsId(ws._id)} className="p-1 rounded hover:bg-white/10 text-white/40 hover:text-white/70" aria-label={`Invite to ${ws.name}`}>
                              <Users className="w-3 h-3" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="right">Invite to {ws.name}</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button onClick={() => setCreateBoardWsId(ws._id)} className="p-1 rounded hover:bg-white/10 text-white/40 hover:text-white/70" aria-label={`New board in ${ws.name}`}>
                              <Plus className="w-3 h-3" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="right">New board</TooltipContent>
                        </Tooltip>
                      </div>
                    </div>

                    {expanded && (
                      <div className="ml-3 mt-0.5 space-y-0.5 border-l border-white/8 pl-2">
                        {wsBoards.map((board) => (
                          <BoardItem key={board._id} id={board._id} title={board.title} background={board.background}
                            active={activeBoard?.id === board._id} starred={board.starred}
                            onClick={() => handleBoardClick(board._id)} />
                        ))}
                        {wsBoards.length === 0 && (
                          <p className="text-[11px] text-white/25 px-2 py-1">No boards yet</p>
                        )}
                        <button
                          onClick={() => setCreateBoardWsId(ws._id)}
                          className="w-full flex items-center gap-2 px-2 py-1 rounded text-white/35 hover:text-white/60 hover:bg-white/5 transition-colors text-[12px]"
                        >
                          <Plus className="w-3 h-3" /> Add board
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Bottom padding so last items aren't hidden behind footer */}
              <div className="h-2" />
            </div>
          </div>

          {/* ── Fixed user footer (Trello pattern) ── */}
          <div className="shrink-0 min-w-[260px] border-t border-white/8 bg-[#0f0f23]">
            {/* User info row */}
            <div className="flex items-center gap-2.5 px-3 py-2.5">
              <Avatar className="w-8 h-8 shrink-0">
                <AvatarFallback className="text-[11px] text-white font-medium" style={{ backgroundColor: user?.color ?? "#6366f1" }}>
                  {user?.initials ?? user?.name?.slice(0, 2).toUpperCase() ?? "?"}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] text-white font-medium truncate">{user?.name ?? "User"}</p>
                <p className="text-[11px] text-white/40 truncate">{user?.email ?? ""}</p>
              </div>
            </div>
            {/* Footer actions */}
            <div className="flex items-center gap-1 px-2 pb-2">
              <button
                onClick={() => setSettingsOpen(true)}
                className="flex-1 flex items-center gap-2 px-2 py-1.5 rounded-md text-white/50 hover:text-white hover:bg-white/8 transition-colors text-[12px]"
              >
                <Settings className="w-3.5 h-3.5" /> Settings
              </button>
              <button
                onClick={onLogout}
                className="flex items-center gap-2 px-2 py-1.5 rounded-md text-white/40 hover:text-red-400 hover:bg-red-500/10 transition-colors text-[12px]"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </aside>

        {/* Modals */}
        {createBoardWsId && (
          <CreateBoardModal open={!!createBoardWsId} onClose={() => setCreateBoardWsId(null)}
            defaultWorkspaceId={createBoardWsId} workspaces={workspaces}
            onSuccess={() => { setCreateBoardWsId(null); refresh(); }} />
        )}
        {inviteOpen && activeBoard && (
          <InviteMembersModal open={inviteOpen} onClose={() => setInviteOpen(false)}
            targetId={activeBoard.id} targetType="board" targetName={activeBoard.title}
            existingMemberIds={activeMemberIds} onSuccess={refresh} />
        )}
        {inviteWs && (
          <InviteMembersModal open={!!inviteWsId} onClose={() => setInviteWsId(null)}
            targetId={inviteWs._id} targetType="workspace" targetName={inviteWs.name}
            existingMemberIds={inviteWs.members?.map((m) => m._id) ?? []} onSuccess={refresh} />
        )}
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)}
          onLogout={() => { setSettingsOpen(false); onLogout(); }} />
      </>
    </TooltipProvider>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function SectionLabel({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-1.5 px-2 pt-3 pb-1">
      {icon}
      <span className="text-[10px] text-white/35 uppercase tracking-widest">{label}</span>
    </div>
  );
}

function NavItem({ icon, label, onClick, active }: {
  icon: React.ReactNode; label: string; onClick: () => void; active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md text-left transition-colors text-[13px]
        ${active ? "bg-indigo-500/20 text-indigo-300" : "text-white/60 hover:bg-white/8 hover:text-white"}`}
    >
      {icon}<span>{label}</span>
    </button>
  );
}

function BoardItem({ id: _id, title, background, active, starred, onClick, onToggleStar }: {
  id: string; title: string; background: string;
  active?: boolean; starred?: boolean;
  onClick: () => void; onToggleStar?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left transition-colors text-[13px] group/board
        ${active ? "bg-indigo-500/20 text-indigo-300" : "text-white/60 hover:bg-white/8 hover:text-white"}`}
    >
      {/* Board thumbnail */}
      <div
        className="w-5 h-4 rounded-[3px] shrink-0 bg-white/10"
        style={background ? { backgroundImage: `url(${background})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
      />
      <span className="truncate flex-1 min-w-0">{title}</span>
      {starred && (
        <Star
          className={`w-3 h-3 fill-yellow-400 text-yellow-400 shrink-0 opacity-60 group-hover/board:opacity-100 transition-opacity ${onToggleStar ? "cursor-pointer hover:scale-110" : ""}`}
          onClick={(e) => { if (onToggleStar) { e.stopPropagation(); onToggleStar(); } }}
        />
      )}
    </button>
  );
}
