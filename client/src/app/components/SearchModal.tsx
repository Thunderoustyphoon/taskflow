// ------------------------------------------------------------------
// SearchModal — full-text search for boards and cards
// ISSUE-04 FIX: Card result click now loads the card's board and
// opens the CardDetailModal via pendingOpenCardId in BoardContext.
// ------------------------------------------------------------------
import React, { useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Search, Loader2, LayoutGrid, CreditCard, X } from "lucide-react";
import { searchApi } from "../services/api";
import { useBoardContext } from "../context/BoardContext";
import { toast } from "sonner";

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface SearchResult {
  type: "card" | "board";
  _id: string;
  title: string;
  description?: string;
  /** Board the card belongs to — present for card results */
  board?: string;
  priority?: string;
}

export function SearchModal({ open, onClose }: SearchModalProps) {
  const navigate = useNavigate();
  const { setPendingOpenCardId } = useBoardContext();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  const doSearch = useCallback(async (q: string) => {
    if (q.trim().length < 2) { setResults([]); return; }
    try {
      setLoading(true);
      const data = await searchApi.search(q);
      const mapped: SearchResult[] = [
        ...(data.cards ?? []).map((c) => ({
          type: "card" as const,
          _id: c._id,
          title: c.title,
          description: c.description,
          // The search controller selects "board" on cards
          board: (c as unknown as { board?: string }).board,
          priority: c.priority,
        })),
        ...(data.boards ?? []).map((b) => ({
          type: "board" as const,
          _id: b._id,
          title: b.title,
        })),
      ];
      setResults(mapped);
    } catch {
      toast.error("Search failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => doSearch(query), 300);
    return () => clearTimeout(timer);
  }, [query, doSearch]);

  useEffect(() => {
    if (!open) { setQuery(""); setResults([]); }
  }, [open]);

  // Escape to close (⌘K handled by Navbar)
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  const handleSelect = (result: SearchResult) => {
    onClose();
    setQuery("");
    setResults([]);

    if (result.type === "board") {
      navigate(`/board/${result._id}`);
      return;
    }

    // Card — navigate to the board URL and signal BoardView to open the card modal
    if (result.type === "card" && result.board) {
      setPendingOpenCardId(result._id);
      navigate(`/board/${result.board}/card/${result._id}`);
    }
  };

  const priorityColor: Record<string, string> = {
    urgent: "text-red-400", high: "text-orange-400",
    medium: "text-blue-400", low: "text-emerald-400",
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="bg-[#1a1a35] border-white/10 text-white max-w-lg p-0 gap-0">
        <div className="p-4 border-b border-white/10">
          <DialogTitle className="sr-only">Search boards and cards</DialogTitle>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" />
            <Input
              autoFocus
              placeholder="Search boards and cards…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-10 pr-10 bg-white/10 border-white/20 text-white placeholder:text-white/40 focus:border-indigo-500/60"
            />
            {loading ? (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-white/50" />
            ) : query ? (
              <button onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60 p-0.5">
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        {results.length > 0 ? (
          <div className="max-h-96 overflow-y-auto py-1">
            {(["board", "card"] as const).map((type) => {
              const group = results.filter((r) => r.type === type);
              if (!group.length) return null;
              return (
                <div key={type}>
                  <p className="text-[11px] text-white/30 uppercase tracking-wider px-4 py-2">
                    {type === "board" ? "Boards" : "Cards"}
                  </p>
                  {group.map((result) => (
                    <button
                      key={result._id}
                      onClick={() => handleSelect(result)}
                      className="w-full text-left px-4 py-2.5 hover:bg-white/8 transition-colors flex items-center gap-3"
                    >
                      <div className={`w-7 h-7 rounded flex items-center justify-center shrink-0 ${result.type === "board" ? "bg-indigo-500/20" : "bg-purple-500/20"}`}>
                        {result.type === "board"
                          ? <LayoutGrid className="w-3.5 h-3.5 text-indigo-400" />
                          : <CreditCard className="w-3.5 h-3.5 text-purple-400" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] text-white truncate">{result.title}</p>
                        {result.description && (
                          <p className="text-[11px] text-white/40 truncate">{result.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {result.priority && result.type === "card" && (
                          <span className={`text-[10px] font-medium capitalize ${priorityColor[result.priority] ?? "text-white/40"}`}>
                            {result.priority}
                          </span>
                        )}
                        <span className="text-[10px] text-white/25 capitalize">{result.type}</span>
                      </div>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        ) : query.trim().length >= 2 && !loading ? (
          <div className="p-8 text-center">
            <p className="text-white/40 text-sm">No results for "{query}"</p>
            <p className="text-white/25 text-[12px] mt-1">Try a different search term</p>
          </div>
        ) : (
          <div className="p-6 text-center">
            <p className="text-white/30 text-[13px]">Type at least 2 characters to search</p>
            <p className="text-white/20 text-[11px] mt-1">Searches boards and cards</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
