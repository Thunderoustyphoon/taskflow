// ------------------------------------------------------------------
// BoardSharingModal — Invite members + manage roles
// FIX: Added role selector per member (admin can change viewer/editor/admin)
// ------------------------------------------------------------------
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Users, Search, Plus, X, Copy, Check, ChevronDown } from "lucide-react";
import { userApi, boardApi } from "../services/api";
import { useBoardContext } from "../context/BoardContext";
import { useAuthContext } from "../context/AuthContext";
import { toast } from "sonner";
import type { Member } from "../context/BoardContext";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "./ui/dropdown-menu";

interface BoardSharingModalProps {
  open: boolean;
  onClose: () => void;
  boardId: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  editor: "Editor",
  viewer: "Viewer",
};

export function BoardSharingModal({ open, onClose, boardId }: BoardSharingModalProps) {
  const { activeBoard, loadBoard, userRole } = useBoardContext();
  const { user } = useAuthContext();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const members: Member[] = activeBoard?.members ?? [];
  const boardOwnerId = activeBoard?.owner ?? "";
  const isAdmin = userRole === "admin";
  const memberIds = useMemo(() => new Set(members.map((m) => m._id)), [members]);

  const handleSearch = useCallback(async (q: string) => {
    if (!q.trim() || q.length < 2) { setSearchResults([]); return; }
    try {
      const { users } = await userApi.search(q);
      setSearchResults(users.filter((u) => !memberIds.has(u._id)));
    } catch {
      toast.error("Failed to search users");
    }
  }, [memberIds]);

  useEffect(() => {
    const timer = setTimeout(() => handleSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery, handleSearch]);

  useEffect(() => {
    if (!open) { setSearchQuery(""); setSearchResults([]); }
  }, [open]);

  const handleAddMember = async (userId: string) => {
    try {
      setLoading(true);
      await boardApi.addMember(boardId, userId);
      await loadBoard(boardId);
      setSearchQuery(""); setSearchResults([]);
      toast.success("Member added");
    } catch {
      toast.error("Failed to add member");
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    try {
      setLoading(true);
      await boardApi.removeMember(boardId, userId);
      await loadBoard(boardId);
      toast.success("Member removed");
    } catch {
      toast.error("Failed to remove member");
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (userId: string, role: "viewer" | "editor" | "admin") => {
    try {
      setLoading(true);
      await boardApi.updateMemberRole(boardId, userId, role);
      await loadBoard(boardId);
      toast.success(`Role updated to ${ROLE_LABELS[role]}`);
    } catch {
      toast.error("Failed to update role");
    } finally {
      setLoading(false);
    }
  };

  const shareLink = `${window.location.origin}/board/${boardId}`;

  const copyShareLink = async () => {
    await navigator.clipboard.writeText(shareLink);
    setCopied(true);
    toast.success("Link copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const getMemberRole = (memberId: string): string => {
    if (memberId === boardOwnerId) return "admin";
    return activeBoard?.roles?.[memberId] ?? "editor";
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="bg-[#1a1a35] border-white/10 text-white max-w-md max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-white">
            <Users className="w-5 h-5" /> Share Board
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 overflow-y-auto flex-1 min-h-0 pr-1">
          {/* Share link */}
          <div className="space-y-2">
            <label className="text-[12px] text-white/50 uppercase tracking-wider">Share Link</label>
            <div className="flex gap-2">
              <input
                readOnly value={shareLink}
                className="flex-1 bg-white/5 border border-white/10 rounded px-3 py-2 text-[12px] text-white/60 focus:outline-none"
              />
              <Button
                onClick={copyShareLink} size="sm"
                className={`gap-2 transition-colors ${copied ? "bg-emerald-600 hover:bg-emerald-700" : "bg-indigo-600 hover:bg-indigo-700"}`}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </Button>
            </div>
          </div>

          {/* Search to add members */}
          {isAdmin && (
            <div className="space-y-2">
              <label className="text-[12px] text-white/50 uppercase tracking-wider">Add Members</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/30" />
                <Input
                  placeholder="Search by name or email…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 bg-white/10 border-white/20 text-white placeholder:text-white/30 text-[13px]"
                />
                {searchResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-[#0f0f23] border border-white/15 rounded-lg max-h-44 overflow-y-auto z-50 shadow-xl">
                    {searchResults.map((u) => (
                      <button
                        key={u._id} disabled={loading}
                        onClick={() => handleAddMember(u._id)}
                        className="w-full flex items-center justify-between p-2.5 hover:bg-white/8 transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <Avatar className="w-7 h-7">
                            <AvatarFallback className="text-[10px] text-white" style={{ backgroundColor: u.color ?? "#6366f1" }}>
                              {u.initials ?? u.name.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <p className="text-[12px] font-medium text-white">{u.name}</p>
                        </div>
                        <Plus className="w-4 h-4 text-white/40" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Member list with role management */}
          <div className="space-y-2">
            <label className="text-[12px] text-white/50 uppercase tracking-wider">
              Members ({members.length})
            </label>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {members.length > 0 ? (
                members.map((member) => {
                  const role = getMemberRole(member._id);
                  const isOwner = member._id === boardOwnerId;
                  const isSelf = member._id === user?._id;
                  const canManage = isAdmin && !isOwner && !isSelf;

                  return (
                    <div key={member._id} className="flex items-center justify-between p-2.5 rounded-lg bg-white/5">
                      <div className="flex items-center gap-2.5">
                        <Avatar className="w-8 h-8">
                          <AvatarFallback className="text-[10px] text-white" style={{ backgroundColor: member.color ?? "#6366f1" }}>
                            {member.initials ?? "?"}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="text-[13px] text-white font-medium">
                            {member.name}{isSelf ? " (you)" : ""}
                          </p>
                          <div className="flex items-center gap-1">
                            <span className={`w-1.5 h-1.5 rounded-full ${member.online ? "bg-emerald-400" : "bg-white/20"}`} />
                            <p className="text-[11px] text-white/40">{member.online ? "Online" : "Offline"}</p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {/* Role badge / dropdown */}
                        {canManage ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                disabled={loading}
                                className="flex items-center gap-1 text-[11px] px-2 py-1 rounded bg-white/8 hover:bg-white/15 text-white/60 hover:text-white transition-colors"
                              >
                                {ROLE_LABELS[role]} <ChevronDown className="w-3 h-3" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="bg-[#0f0f23] border-white/15 text-white w-32">
                              {(["admin", "editor", "viewer"] as const).map((r) => (
                                <DropdownMenuItem
                                  key={r}
                                  className={`text-[12px] cursor-pointer ${role === r ? "text-indigo-300 bg-indigo-500/10" : "text-white/70 hover:text-white hover:bg-white/10"}`}
                                  onClick={() => handleRoleChange(member._id, r)}
                                >
                                  {ROLE_LABELS[r]}
                                  {role === r && <Check className="w-3 h-3 ml-auto text-indigo-400" />}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <span className="text-[11px] px-2 py-1 rounded bg-white/5 text-white/40">
                            {isOwner ? "Owner" : ROLE_LABELS[role]}
                          </span>
                        )}

                        {/* Remove button */}
                        {canManage && (
                          <Button
                            onClick={() => handleRemoveMember(member._id)}
                            disabled={loading} size="sm" variant="ghost"
                            className="text-white/30 hover:text-red-400 hover:bg-red-500/10 p-1.5"
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-[12px] text-white/30 py-2">No members yet</p>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
