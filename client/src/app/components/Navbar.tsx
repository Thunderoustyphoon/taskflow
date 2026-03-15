import React, { useState } from "react";
import {
  Search,
  Bell,
  Star,
  StarOff,
  Wifi,
  WifiOff,
  Zap,
  LogOut,
  User,
  Settings,
  Link2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback } from "./ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";
import { SearchModal } from "./SearchModal";
import { UserProfileModal } from "./UserProfileModal";
import { SettingsModal } from "./SettingsModal";
import { useBoardContext } from "../context/BoardContext";
import { MemberPresence } from "./MemberPresence";
import { useAuthContext } from "../context/AuthContext";

// FIX: Added onLogout to interface so App.tsx can wire it correctly
interface NavbarProps {
  onToggleSidebar: () => void;
  onLogout: () => void;
}

export function Navbar({ onToggleSidebar, onLogout }: NavbarProps) {
  const { activeBoard, toggleStar, hasActiveFilters, clearFilters, socketConnected, activeMemberIds } =
    useBoardContext();
  const { user } = useAuthContext();

  // FIX: Search now opens the real SearchModal, not a broken inline input
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const boardMembers = activeBoard ? activeBoard.members : [];

  // ⌘K / Ctrl+K — toggle search from anywhere in the app
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <TooltipProvider delayDuration={200}>
      <header className="h-14 flex items-center justify-between px-4 bg-[#1a1a2e]/90 backdrop-blur-md border-b border-white/10 z-30 shrink-0">
        {/* ── Left ── */}
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleSidebar}
            className="text-white/70 hover:text-white hover:bg-white/10 p-2"
            aria-label="Toggle sidebar"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12h18M3 6h18M3 18h18" />
            </svg>
          </Button>

          {activeBoard ? (
            <div className="flex items-center gap-3">
              <h1 className="text-white text-[15px] truncate max-w-[260px]">
                {activeBoard.title}
              </h1>

              {/* Copy shareable link */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(window.location.href).then(() =>
                        toast.success("Board link copied!")
                      );
                    }}
                    className="text-white/40 hover:text-white/70 hover:bg-white/10 p-1.5"
                    aria-label="Copy board link"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Copy link</TooltipContent>
              </Tooltip>

              {/* Star / unstar */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleStar(activeBoard.id)}
                    className="text-white/60 hover:text-yellow-400 hover:bg-white/10 p-1.5"
                    aria-label={activeBoard.starred ? "Unstar board" : "Star board"}
                  >
                    {activeBoard.starred ? (
                      <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                    ) : (
                      <StarOff className="w-4 h-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{activeBoard.starred ? "Unstar" : "Star"} this board</TooltipContent>
              </Tooltip>

              <div className="h-5 w-px bg-white/20 mx-1" />

              {/* Board members — live presence */}
              <MemberPresence
                members={boardMembers}
                activeMemberIds={activeMemberIds}
                maxVisible={4}
              />

              {/* Active filter badge */}
              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="text-indigo-300 bg-indigo-500/20 hover:bg-indigo-500/30 gap-1.5 px-2.5 ml-1"
                >
                  <span className="text-[12px]">Filtered · Clear</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-indigo-400" />
              <span className="text-white text-[15px]">TaskFlow</span>
            </div>
          )}
        </div>

        {/* ── Right ── */}
        <div className="flex items-center gap-1">
          {/* Real-time status */}
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-md cursor-default mr-1">
                {socketConnected ? (
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-white/30" />
                )}
                <span className={`w-1.5 h-1.5 rounded-full ${socketConnected ? "bg-emerald-400" : "bg-white/20"}`} />
              </div>
            </TooltipTrigger>
            <TooltipContent>{socketConnected ? "Real-time sync active" : "Connecting…"}</TooltipContent>
          </Tooltip>

          {/* FIX: Search opens SearchModal */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSearchOpen(true)}
                className="text-white/70 hover:text-white hover:bg-white/10 p-2"
                aria-label="Search"
              >
                <Search className="w-4 h-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Search (⌘K)</TooltipContent>
          </Tooltip>

          {/* Notifications (placeholder — wired for future) */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="text-white/70 hover:text-white hover:bg-white/10 p-2 relative"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-red-500 rounded-full" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Notifications</TooltipContent>
          </Tooltip>

          {/* FIX: User menu wired to real auth user + working Sign out */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="p-0 ml-1">
                <Avatar className="w-8 h-8 cursor-pointer border-2 border-transparent hover:border-indigo-500/50 transition-colors">
                  <AvatarFallback
                    className="text-[11px] text-white"
                    style={{ backgroundColor: user?.color ?? "#6366f1" }}
                  >
                    {user?.initials ?? "?"}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 bg-[#1a1a35] border-white/10">
              <div className="px-3 py-2">
                <p className="text-[13px] text-white">{user?.name ?? "User"}</p>
                <p className="text-[11px] text-white/40">{user?.email}</p>
              </div>
              <DropdownMenuSeparator className="bg-white/10" />
              {/* FIX: Profile opens the UserProfileModal */}
              <DropdownMenuItem
                onClick={() => setProfileOpen(true)}
                className="cursor-pointer gap-2 text-white/80 hover:text-white hover:bg-white/10"
              >
                <User className="w-4 h-4" />
                Profile
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setSettingsOpen(true)}
                className="cursor-pointer gap-2 text-white/80 hover:text-white hover:bg-white/10"
              >
                <Settings className="w-4 h-4" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-white/10" />
              {/* FIX: Sign out calls the real onLogout handler */}
              <DropdownMenuItem
                onClick={onLogout}
                className="cursor-pointer gap-2 text-red-400 hover:text-red-300 hover:bg-red-500/10"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Modals triggered by Navbar */}
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      {user && (
        <UserProfileModal
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          user={user}
          onLogout={() => { setProfileOpen(false); onLogout(); }}
        />
      )}

      {user && (
        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onLogout={() => { setSettingsOpen(false); onLogout(); }}
        />
      )}
    </TooltipProvider>
  );
}
