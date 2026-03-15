// ------------------------------------------------------------------
// InviteMembersModal — search users and add them to a board or workspace
// ------------------------------------------------------------------
import React, { useState, useEffect, useRef } from "react";
import { Search, UserPlus, X, Check, Loader2, Users } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { boardApi, workspaceApi, userApi } from "../services/api";
import { toast } from "sonner";

interface User {
  _id: string;
  name: string;
  email?: string;
  initials?: string;
  color?: string;
}

interface InviteMembersModalProps {
  open: boolean;
  onClose: () => void;
  /** Pass a boardId to invite to a board, or workspaceId to invite to a workspace */
  targetId: string;
  targetType: "board" | "workspace";
  targetName: string;
  existingMemberIds: string[];
  onSuccess?: () => void;
}

export function InviteMembersModal({
  open,
  onClose,
  targetId,
  targetType,
  targetName,
  existingMemberIds,
  onSuccess,
}: InviteMembersModalProps) {
  const [query, setQuery]         = useState("");
  const [results, setResults]     = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding]       = useState<string | null>(null);
  const [added, setAdded]         = useState<Set<string>>(new Set());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset when reopened
  useEffect(() => {
    if (open) {
      setQuery("");
      setResults([]);
      setAdded(new Set());
    }
  }, [open]);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) { setResults([]); return; }

    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const { users } = await userApi.search(query.trim());
        // Filter out users who are already members
        setResults(
          (users ?? []).filter(
            (u) => !existingMemberIds.includes(u._id) && !added.has(u._id)
          )
        );
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, existingMemberIds, added]);

  const handleAdd = async (user: User) => {
    setAdding(user._id);
    try {
      if (targetType === "board") {
        await boardApi.addMember(targetId, user._id);
      } else {
        await workspaceApi.addMember(targetId, user._id);
      }
      setAdded((prev) => new Set([...prev, user._id]));
      setResults((prev) => prev.filter((u) => u._id !== user._id));
      toast.success(`${user.name} added to ${targetName}`);
      onSuccess?.();
    } catch (err: unknown) {
      const msg = err && typeof err === "object" && "message" in err
        ? (err as { message: string }).message
        : "Failed to add member";
      toast.error(msg);
    } finally {
      setAdding(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md bg-[#1a1a35] border-white/10 p-0 gap-0">
        <DialogHeader className="px-5 pt-5 pb-4 border-b border-white/8">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center">
              <Users className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <DialogTitle className="text-white text-[15px]">Invite members</DialogTitle>
              <p className="text-white/40 text-[12px] mt-0.5">
                Add people to <span className="text-white/60">{targetName}</span>
              </p>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-4">
          {/* Search input */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30 pointer-events-none" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or email…"
              className="w-full bg-[#0f0f23] border border-white/10 rounded-lg pl-9 pr-4 py-2.5 text-white text-[14px] placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {searching && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30 animate-spin" />
            )}
          </div>

          {/* Results */}
          {results.length > 0 && (
            <div className="space-y-1 max-h-[260px] overflow-y-auto pr-1">
              {results.map((user) => (
                <div
                  key={user._id}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/5 transition-colors"
                >
                  <Avatar className="w-8 h-8 shrink-0">
                    <AvatarFallback
                      className="text-[11px] text-white"
                      style={{ backgroundColor: user.color ?? "#6366f1" }}
                    >
                      {user.initials ?? user.name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-[13px] truncate">{user.name}</p>
                    {user.email && (
                      <p className="text-white/40 text-[11px] truncate">{user.email}</p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleAdd(user)}
                    disabled={adding === user._id}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] h-7 px-3 shrink-0"
                  >
                    {adding === user._id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5 mr-1" />
                        Add
                      </>
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Empty state when query has no results */}
          {query.trim() && !searching && results.length === 0 && (
            <div className="text-center py-6 text-white/30 text-[13px]">
              No users found for &quot;{query}&quot;
            </div>
          )}

          {/* Recently added summary */}
          {added.size > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <p className="text-emerald-300 text-[13px]">
                {added.size} member{added.size > 1 ? "s" : ""} added to {targetName}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              variant="ghost"
              onClick={onClose}
              className="text-white/60 hover:text-white hover:bg-white/10"
            >
              {added.size > 0 ? "Done" : "Cancel"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
