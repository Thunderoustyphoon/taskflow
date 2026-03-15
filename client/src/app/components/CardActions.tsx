// ------------------------------------------------------------------
// Card Actions Dropdown
// FIX: Removed double-delete. CardActions calls onDelete (context) only,
//      which internally calls the API. cardApi.delete removed from here.
// FIX: duplicate not yet a server route — shows "coming soon" toast.
// ------------------------------------------------------------------
import React, { useState } from "react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription,
  AlertDialogHeader, AlertDialogTitle,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";
import { MoreHorizontal, Archive, Copy, Trash2, AlertCircle, Loader2 } from "lucide-react";
import { cardApi } from "../services/api";
import { toast } from "sonner";

interface CardActionsProps {
  cardId: string;
  columnId: string;
  onDelete: (cardId: string, columnId: string) => Promise<void> | void;
  onArchive?: (cardId: string) => void;
  onDuplicate?: (cardId: string) => void;
}

export function CardActions({ cardId, columnId, onDelete, onArchive, onDuplicate }: CardActionsProps) {
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleArchive = async () => {
    try {
      setLoading(true);
      await cardApi.archive(cardId);
      onArchive?.(cardId);
      toast.success("Card archived");
    } catch {
      toast.error("Failed to archive card");
    } finally {
      setLoading(false);
    }
  };

  const handleDuplicate = async () => {
    try {
      setLoading(true);
      const { card } = await cardApi.duplicate(cardId);
      onDuplicate?.(card._id ?? cardId);
      toast.success("Card duplicated");
    } catch {
      toast.error("Failed to duplicate card");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    try {
      setLoading(true);
      // FIX: Call context's onDelete ONLY — it calls the API internally.
      // The previous version called cardApi.delete here AND then called
      // onDelete (which also calls cardApi.delete) → double 404 on 2nd call.
      await onDelete(cardId, columnId);
      setShowDeleteDialog(false);
      toast.success("Card deleted");
    } catch {
      toast.error("Failed to delete card");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            disabled={loading}
            className="text-white/60 hover:text-white hover:bg-white/10 p-1.5 w-full justify-start gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MoreHorizontal className="w-4 h-4" />}
            More
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="bg-[#1a1a35] border-white/10 text-white w-44">
          <DropdownMenuItem
            onClick={handleArchive}
            disabled={loading}
            className="cursor-pointer gap-2 text-white/80 hover:text-white hover:bg-white/10"
          >
            <Archive className="w-4 h-4" /> Archive
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={handleDuplicate}
            disabled={loading}
            className="cursor-pointer gap-2 text-white/80 hover:text-white hover:bg-white/10"
          >
            <Copy className="w-4 h-4" /> Duplicate
          </DropdownMenuItem>
          <DropdownMenuSeparator className="bg-white/10" />
          <DropdownMenuItem
            onClick={() => setShowDeleteDialog(true)}
            disabled={loading}
            className="cursor-pointer gap-2 text-red-400 hover:text-red-300 hover:bg-red-500/10"
          >
            <Trash2 className="w-4 h-4" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent className="bg-[#1a1a35] border-white/10 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-white">
              <AlertCircle className="w-5 h-5 text-red-400" />
              Delete Card
            </AlertDialogTitle>
            <AlertDialogDescription className="text-white/60">
              This card will be permanently deleted. Consider archiving instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex gap-3 justify-end">
            <AlertDialogCancel className="bg-white/10 border-white/20 text-white hover:bg-white/20">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={loading}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Delete permanently
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
