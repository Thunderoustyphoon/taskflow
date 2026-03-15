import React, { useState, useEffect } from "react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { Plus, X, Tag, Users, Archive } from "lucide-react";
import { Button } from "./ui/button";
import { TooltipProvider } from "./ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { KanbanColumn } from "./KanbanColumn";
import { CardDetailModal } from "./CardDetailModal";
import { ArchivedCardsModal } from "./ArchivedCardsModal";
import { useBoardContext, type Card } from "../context/BoardContext";
import { BoardSharingModal } from "./BoardSharingModal";
import { ErrorBoundary } from "./ErrorBoundary";
import { toast } from "sonner";

export function BoardView() {
  const {
    activeBoard,
    isLoadingBoards,
    isLoadingBoard,
    moveCard,
    moveColumn,
    addCard,
    addColumn,
    updateCard,
    deleteCard,
    deleteColumn,
    sortColumnCards,
    filters,
    setFilters,
    clearFilters,
    hasActiveFilters,
    canEdit,
    pendingOpenCardId,
    setPendingOpenCardId,
  } = useBoardContext();

  const [selectedCard, setSelectedCard] = useState<{ card: Card; columnId: string } | null>(null);
  const [isAddingColumn, setIsAddingColumn] = useState(false);
  const [newColumnTitle, setNewColumnTitle] = useState("");
  const [addingColumn, setAddingColumn] = useState(false);
  const [sharingOpen, setSharingOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

  // ISSUE-04: When board loads from search, auto-open the pending card's detail modal
  useEffect(() => {
    if (!pendingOpenCardId || !activeBoard) return;
    const card = activeBoard.columns.flatMap((c) => c.cards).find((c) => c.id === pendingOpenCardId);
    if (card) {
      const col = activeBoard.columns.find((c) => c.cards.some((cd) => cd.id === card.id));
      if (col) setSelectedCard({ card, columnId: col.id });
      setPendingOpenCardId(null);
    }
  }, [pendingOpenCardId, activeBoard, setPendingOpenCardId]);

  const handleAddColumn = async () => {
    if (!newColumnTitle.trim() || addingColumn || !activeBoard) return;
    setAddingColumn(true);
    try {
      await addColumn(newColumnTitle.trim(), activeBoard.id);
      setNewColumnTitle("");
      setIsAddingColumn(false);
    } catch {
      toast.error("Failed to add column");
    } finally {
      setAddingColumn(false);
    }
  };

  // M-04: Show per-board loading spinner when switching boards
  if (isLoadingBoards || isLoadingBoard) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#0f0f23]/50">
        <div className="flex items-center gap-3 text-white/40">
          <div className="w-5 h-5 border-2 border-white/20 border-t-indigo-400 rounded-full animate-spin" />
          {isLoadingBoard ? "Loading board…" : "Loading…"}
        </div>
      </div>
    );
  }

  if (!activeBoard) return null;

  const toggleLabelFilter = (labelName: string) => {
    setFilters((prev) => ({
      ...prev,
      labels: prev.labels.includes(labelName)
        ? prev.labels.filter((n) => n !== labelName)
        : [...prev.labels, labelName],
    }));
  };

  const toggleMemberFilter = (memberId: string) => {
    setFilters((prev) => ({
      ...prev,
      members: prev.members.includes(memberId)
        ? prev.members.filter((id) => id !== memberId)
        : [...prev.members, memberId],
    }));
  };

  const boardLabels = (() => {
    if (activeBoard.labels && activeBoard.labels.length > 0) return activeBoard.labels;
    return Array.from(
      new Map(
        activeBoard.columns.flatMap((c) => c.cards).flatMap((c) => c.labels).map((l) => [l.name, l])
      ).values()
    );
  })();

  const boardMembers = activeBoard.members;

  const selectedColumnTitle =
    activeBoard.columns.find((c) => c.id === selectedCard?.columnId)?.title ?? "";

  const currentSelectedCard = selectedCard
    ? activeBoard.columns.flatMap((c) => c.cards).find((c) => c.id === selectedCard.card.id) ?? selectedCard.card
    : null;

  return (
    <ErrorBoundary>
    <DndProvider backend={HTML5Backend}>
      <TooltipProvider delayDuration={200}>
        <div
          className="flex-1 flex flex-col overflow-hidden relative"
          style={{
            backgroundImage: `url(${activeBoard.background})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="absolute inset-0 bg-[#0f0f23]/75 backdrop-blur-sm" />

          {/* Filter / Action Bar */}
          <div className="relative z-10 flex items-center gap-2 px-4 py-2 border-b border-white/5 flex-wrap">
            {/* Label filter */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost" size="sm"
                  className={`text-[12px] h-7 gap-1.5 px-2.5 ${filters.labels.length > 0 ? "text-indigo-300 bg-indigo-500/20 hover:bg-indigo-500/30" : "text-white/50 hover:text-white hover:bg-white/10"}`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  Labels
                  {filters.labels.length > 0 && (
                    <span className="bg-indigo-500 text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center">{filters.labels.length}</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-56 bg-[#1a1a35] border-white/10 p-2" align="start">
                <p className="text-[11px] text-white/40 uppercase tracking-wider px-2 mb-2">Filter by label</p>
                <div className="space-y-1 max-h-60 overflow-y-auto">
                  {boardLabels.map((label) => (
                    <button
                      key={label.name}
                      onClick={() => toggleLabelFilter(label.name)}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-[12px] transition-colors ${filters.labels.includes(label.name) ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"}`}
                    >
                      <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: label.color }} />
                      <span className="flex-1 text-left">{label.name}</span>
                      {filters.labels.includes(label.name) && <span className="text-indigo-400 text-[10px]">✓</span>}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            {/* Member filter */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost" size="sm"
                  className={`text-[12px] h-7 gap-1.5 px-2.5 ${filters.members.length > 0 ? "text-indigo-300 bg-indigo-500/20 hover:bg-indigo-500/30" : "text-white/50 hover:text-white hover:bg-white/10"}`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Members
                  {filters.members.length > 0 && (
                    <span className="bg-indigo-500 text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center">{filters.members.length}</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-56 bg-[#1a1a35] border-white/10 p-2" align="start">
                <p className="text-[11px] text-white/40 uppercase tracking-wider px-2 mb-2">Filter by member</p>
                <div className="space-y-1 max-h-60 overflow-y-auto">
                  {boardMembers.map((member) => (
                    <button
                      key={member._id}
                      onClick={() => toggleMemberFilter(member._id)}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-[12px] transition-colors ${filters.members.includes(member._id) ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"}`}
                    >
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] text-white shrink-0" style={{ backgroundColor: member.color ?? "#6366f1" }}>
                        {member.initials}
                      </span>
                      <span className="flex-1 text-left">{member.name}</span>
                      {filters.members.includes(member._id) && <span className="text-indigo-400 text-[10px]">✓</span>}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            {/* Archived cards */}
            {canEdit && (
              <Button
                variant="ghost" size="sm"
                onClick={() => setArchiveOpen(true)}
                className="text-[12px] h-7 gap-1.5 px-2.5 text-white/50 hover:text-white hover:bg-white/10"
                aria-label="View archived cards"
              >
                <Archive className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Archive</span>
              </Button>
            )}

            {/* Share */}
            <button
              onClick={() => setSharingOpen(true)}
              className="ml-auto text-white/50 hover:text-white hover:bg-white/10 px-2.5 py-1 rounded text-[12px] flex items-center gap-1.5 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
              </svg>
              <span className="hidden sm:inline">Share</span>
            </button>

            {hasActiveFilters && (
              <Button
                variant="ghost" size="sm"
                onClick={clearFilters}
                className="text-[12px] h-7 gap-1 px-2 text-red-400 hover:text-red-300 hover:bg-red-500/10"
              >
                <X className="w-3 h-3" /> Clear
              </Button>
            )}
          </div>

          {/* Board Content */}
          <div className="relative z-10 flex-1 overflow-x-auto overflow-y-hidden">
            <div className="flex gap-4 p-4 h-full items-start">
              {activeBoard.columns.map((column, colIndex) => (
                <KanbanColumn
                  key={column.id}
                  column={column}
                  columnIndex={colIndex}
                  onMoveCard={moveCard}
                  onMoveColumn={(colId, newIdx) => moveColumn(colId, newIdx).catch(console.error)}
                  onAddCard={addCard}
                  onCardClick={(card, colId) => setSelectedCard({ card, columnId: colId })}
                  filters={filters}
                  onDeleteColumn={(colId) => { deleteColumn(colId).catch(console.error); }}
                  onSortCards={sortColumnCards}
                />
              ))}

              {canEdit && (isAddingColumn ? (
                <div className="w-[290px] shrink-0 bg-[#1a1a35]/90 rounded-xl p-3 border border-white/10 space-y-2">
                  <input
                    autoFocus
                    type="text"
                    value={newColumnTitle}
                    onChange={(e) => setNewColumnTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleAddColumn();
                      if (e.key === "Escape") { setIsAddingColumn(false); setNewColumnTitle(""); }
                    }}
                    placeholder="Enter list title..."
                    className="w-full bg-white/10 text-white placeholder:text-white/30 rounded-md px-3 py-2 text-[13px] focus:outline-none focus:ring-1 focus:ring-indigo-500 border border-white/10"
                  />
                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={() => void handleAddColumn()} disabled={addingColumn} className="bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] h-7 px-3 disabled:opacity-60">
                      {addingColumn ? "Adding…" : "Add list"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => { setIsAddingColumn(false); setNewColumnTitle(""); }} className="text-white/50 hover:text-white hover:bg-white/10 p-1 h-7">
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setIsAddingColumn(true)}
                  className="w-[290px] shrink-0 flex items-center gap-2 px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/8 text-white/50 hover:text-white/70 transition-colors text-[13px]"
                >
                  <Plus className="w-4 h-4" /> Add another list
                </button>
              ))}
            </div>
          </div>
        </div>

        <BoardSharingModal open={sharingOpen} onClose={() => setSharingOpen(false)} boardId={activeBoard.id} />

        <ArchivedCardsModal open={archiveOpen} onClose={() => setArchiveOpen(false)} boardId={activeBoard.id} />

        <CardDetailModal
          card={currentSelectedCard}
          columnTitle={selectedColumnTitle}
          columnId={selectedCard?.columnId ?? ""}
          open={!!selectedCard}
          onClose={() => setSelectedCard(null)}
          onUpdate={updateCard}
          onDelete={deleteCard}
        />
      </TooltipProvider>
    </DndProvider>
    </ErrorBoundary>
  );
}
