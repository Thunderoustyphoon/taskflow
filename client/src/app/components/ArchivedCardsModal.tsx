// ------------------------------------------------------------------
// ArchivedCardsModal — Browse, restore, permanently delete archived cards
// ISSUE-05 FIX: Replaced window.confirm() with AlertDialog
// ------------------------------------------------------------------
import React, { useState, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Archive, RotateCcw, Trash2, Search, Loader2, Clock, AlertCircle } from "lucide-react";
import { cardApi } from "../services/api";
import type { CardResponse } from "../services/api";
import { toast } from "sonner";

interface ArchivedCardsModalProps {
  open: boolean;
  onClose: () => void;
  boardId: string;
}

export function ArchivedCardsModal({ open, onClose, boardId }: ArchivedCardsModalProps) {
  const [cards, setCards] = useState<CardResponse[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  // ISSUE-05 FIX: use AlertDialog state instead of window.confirm()
  const [deleteTarget, setDeleteTarget] = useState<CardResponse | null>(null);

  const fetchArchivedCards = useCallback(async () => {
    if (!boardId) return;
    setIsLoading(true);
    try {
      const { cards: archived } = await cardApi.getArchivedCards(boardId);
      setCards(archived);
    } catch {
      toast.error("Failed to load archived cards");
    } finally {
      setIsLoading(false);
    }
  }, [boardId]);

  useEffect(() => {
    if (open) { void fetchArchivedCards(); setSearchQuery(""); }
  }, [open, fetchArchivedCards]);

  const handleRestore = async (cardId: string) => {
    setActionInProgress(cardId);
    try {
      await cardApi.restore(cardId);
      setCards((prev) => prev.filter((c) => c._id !== cardId));
      toast.success("Card restored to its list");
    } catch {
      toast.error("Failed to restore card");
    } finally {
      setActionInProgress(null);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    const cardId = deleteTarget._id;
    setDeleteTarget(null);
    setActionInProgress(cardId);
    try {
      await cardApi.delete(cardId);
      setCards((prev) => prev.filter((c) => c._id !== cardId));
      toast.success("Card permanently deleted");
    } catch {
      toast.error("Failed to delete card");
    } finally {
      setActionInProgress(null);
    }
  };

  const filtered = searchQuery.trim()
    ? cards.filter((c) => c.title.toLowerCase().includes(searchQuery.toLowerCase()))
    : cards;

  return (
    <>
      <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
        <DialogContent className="bg-[#1a1a35] border-white/10 text-white max-w-lg max-h-[80vh] flex flex-col gap-0 p-0">
          <DialogHeader className="p-5 pb-3 border-b border-white/8 shrink-0">
            <DialogTitle className="flex items-center gap-2 text-white text-[15px]">
              <Archive className="w-4 h-4 text-white/50" />
              Archived Cards
              {cards.length > 0 && (
                <span className="text-[12px] text-white/40 font-normal">({cards.length})</span>
              )}
            </DialogTitle>
          </DialogHeader>

          {/* Search */}
          <div className="px-5 py-3 border-b border-white/8 shrink-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/30" />
              <input
                placeholder="Search archived cards..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 bg-white/5 border border-white/10 rounded-lg text-[13px] text-white placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Cards list */}
          <div className="flex-1 overflow-y-auto p-5 space-y-2 min-h-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-white/30">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading archived cards…
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-white/30 gap-2">
                <Archive className="w-8 h-8 opacity-40" />
                <p className="text-[13px]">{searchQuery ? "No matching archived cards" : "No archived cards"}</p>
                {!searchQuery && <p className="text-[11px] text-white/20">Archive a card from its detail panel</p>}
              </div>
            ) : (
              filtered.map((card) => {
                const isActing = actionInProgress === card._id;
                const isOverdue = !!card.dueDate && new Date(card.dueDate) < new Date();

                return (
                  <div key={card._id} className="flex items-start gap-3 p-3 bg-white/5 rounded-lg border border-white/8 hover:border-white/15 transition-colors">
                    {card.cover && (
                      <div className="w-12 h-10 rounded shrink-0 overflow-hidden">
                        <img src={card.cover} alt="" className="w-full h-full object-cover" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] text-white/90 font-medium truncate">{card.title}</p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        {card.priority && card.priority !== "medium" && (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                            card.priority === "urgent" ? "bg-red-500/20 text-red-400" :
                            card.priority === "high"   ? "bg-orange-500/20 text-orange-400" :
                                                         "bg-emerald-500/20 text-emerald-400"
                          }`}>
                            {card.priority}
                          </span>
                        )}
                        {card.dueDate && (
                          <span className={`flex items-center gap-1 text-[11px] ${isOverdue ? "text-red-400" : "text-white/40"}`}>
                            <Clock className="w-3 h-3" />
                            {new Date(card.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </span>
                        )}
                        {card.labels?.slice(0, 3).map((label) => (
                          <span key={label.name} className="h-2 w-8 rounded-full inline-block" style={{ backgroundColor: label.color }} title={label.name} />
                        ))}
                        {card.assignees?.slice(0, 3).map((a) => (
                          <Avatar key={a._id} className="w-4 h-4">
                            <AvatarFallback className="text-[8px] text-white" style={{ backgroundColor: a.color ?? "#6366f1" }}>{a.initials}</AvatarFallback>
                          </Avatar>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="sm"
                        onClick={() => void handleRestore(card._id)}
                        disabled={isActing}
                        className="h-7 px-2.5 bg-indigo-600/80 hover:bg-indigo-600 text-white text-[11px] gap-1"
                        title="Restore to list"
                      >
                        {isActing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                        Restore
                      </Button>
                      {/* ISSUE-05 FIX: open AlertDialog instead of window.confirm() */}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(card)}
                        disabled={isActing}
                        className="h-7 px-2 text-red-400/60 hover:text-red-400 hover:bg-red-500/10"
                        title="Delete permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ISSUE-05 FIX: AlertDialog for permanent delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="bg-[#1a1a35] border-white/10 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-white">
              <AlertCircle className="w-5 h-5 text-red-400" />
              Delete Card Permanently
            </AlertDialogTitle>
            <AlertDialogDescription className="text-white/60">
              <strong className="text-white/80">"{deleteTarget?.title}"</strong> will be permanently deleted along with all its comments and attachments. This cannot be undone. Consider restoring it instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex gap-3 justify-end mt-2">
            <AlertDialogCancel className="bg-white/10 border-white/20 text-white hover:bg-white/20">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDeleteConfirmed()}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Delete permanently
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
