import React, { useState, useRef, memo } from "react";
import { useDrop, useDrag } from "react-dnd";
import { Plus, MoreHorizontal, X, GripVertical, Check, Pencil } from "lucide-react";
import { Button } from "./ui/button";
import { ScrollArea } from "./ui/scroll-area";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { KanbanCard, CARD_TYPE, COLUMN_TYPE } from "./KanbanCard";
import type { Column, Card } from "../context/BoardContext";
import type { BoardFilters } from "../context/BoardContext";
import { useBoardContext } from "../context/BoardContext";

interface KanbanColumnProps {
  column: Column;
  columnIndex: number;
  onMoveCard: (cardId: string, sourceCol: string, destCol: string, destIndex: number) => void;
  onMoveColumn: (columnId: string, newIndex: number) => void;
  onAddCard: (columnId: string, title: string) => Promise<void>;
  onCardClick: (card: Card, columnId: string) => void;
  filters?: BoardFilters;
  onDeleteColumn?: (columnId: string) => void;
  onSortCards?: (columnId: string, orderedIds: string[]) => void;
}

interface ColumnDragItem {
  type: typeof COLUMN_TYPE;
  id: string;
  index: number;
}

export function KanbanColumnInner({
  column, columnIndex, onMoveCard, onMoveColumn, onAddCard,
  onCardClick, filters, onDeleteColumn, onSortCards,
}: KanbanColumnProps) {
  const { canEdit, renameColumn } = useBoardContext();
  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Inline rename state
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(column.title);
  const renameRef = useRef<HTMLInputElement>(null);

  const colRef = useRef<HTMLDivElement>(null);

  // ── Column drag source ──────────────────────────────────────────
  const [{ isDraggingCol }, dragHandle, dragPreview] = useDrag({
    type: COLUMN_TYPE,
    item: (): ColumnDragItem => ({ type: COLUMN_TYPE, id: column.id, index: columnIndex }),
    canDrag: () => canEdit,
    collect: (monitor) => ({ isDraggingCol: monitor.isDragging() }),
  });

  // ── Column drop target ──────────────────────────────────────────
  const [{ isOverCol }, dropCol] = useDrop({
    accept: COLUMN_TYPE,
    hover: (item: ColumnDragItem) => {
      if (item.id === column.id) return;
      onMoveColumn(item.id, columnIndex);
      item.index = columnIndex;
    },
    collect: (monitor) => ({ isOverCol: monitor.isOver() }),
  });

  // Attach preview and drop to column container
  dragPreview(dropCol(colRef));

  // ── Card drop target on column body ────────────────────────────
  const [{ isOver, canDrop }, dropCards] = useDrop({
    accept: CARD_TYPE,
    drop: (item: { id: string; columnId: string }, monitor) => {
      if (monitor.didDrop()) return;
      onMoveCard(item.id, item.columnId, column.id, column.cards.length);
    },
    collect: (monitor) => ({
      isOver: monitor.isOver({ shallow: true }),
      canDrop: monitor.canDrop(),
    }),
  });

  const handleAddCard = async () => {
    if (!newTitle.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onAddCard(column.id, newTitle.trim());
      setNewTitle("");
      setIsAdding(false);
    } catch {
      // error toast handled in context
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void handleAddCard(); }
    if (e.key === "Escape") { setIsAdding(false); setNewTitle(""); }
  };

  const startRename = () => {
    if (!canEdit) return;
    setRenameValue(column.title);
    setIsRenaming(true);
    setTimeout(() => renameRef.current?.select(), 30);
  };

  const commitRename = async () => {
    setIsRenaming(false);
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === column.title) return;
    await renameColumn(column.id, trimmed);
  };

  const handleRenameKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); void commitRename(); }
    if (e.key === "Escape") { setIsRenaming(false); setRenameValue(column.title); }
  };

  const hasActiveFilters = (filters?.labels?.length ?? 0) > 0 || (filters?.members?.length ?? 0) > 0;

  const cardMatchesFilter = (card: Card): boolean => {
    if (!hasActiveFilters) return true;
    const labelMatch = !filters?.labels?.length || card.labels.some((l) => filters.labels.includes(l.name));
    const memberMatch = !filters?.members?.length || card.assignees.some((a) => filters.members.includes(a._id));
    return labelMatch && memberMatch;
  };

  const matchingCount = hasActiveFilters ? column.cards.filter(cardMatchesFilter).length : column.cards.length;

  return (
    <div
      ref={colRef}
      className={`w-[290px] shrink-0 flex flex-col max-h-full transition-opacity ${isDraggingCol ? "opacity-40" : "opacity-100"} ${isOverCol ? "ring-2 ring-indigo-500/50 rounded-lg" : ""}`}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between px-2 py-2 mb-2 group/header">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {/* Drag handle — only shown for editors/admins */}
          {canEdit && (
            <div
              ref={dragHandle}
              className="cursor-grab active:cursor-grabbing text-white/20 hover:text-white/50 transition-colors opacity-0 group-hover/header:opacity-100 shrink-0"
              aria-label="Drag to reorder column"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </div>
          )}
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: column.color }} />

          {/* Inline rename — double-click to activate */}
          {isRenaming ? (
            <div className="flex items-center gap-1 flex-1 min-w-0">
              <input
                ref={renameRef}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={handleRenameKey}
                onBlur={() => void commitRename()}
                className="flex-1 bg-white/10 text-white text-[13px] rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 min-w-0"
                maxLength={100}
              />
              <button onClick={() => void commitRename()} className="text-emerald-400 hover:text-emerald-300 shrink-0">
                <Check className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => { setIsRenaming(false); setRenameValue(column.title); }} className="text-white/30 hover:text-white/60 shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <h3
              className={`text-white/90 text-[13px] truncate flex-1 min-w-0 ${canEdit ? "cursor-pointer hover:text-white" : ""}`}
              onDoubleClick={startRename}
              title={canEdit ? "Double-click to rename" : column.title}
            >
              {column.title}
            </h3>
          )}

          <span className="text-[11px] text-white/30 bg-white/8 rounded-full px-2 py-0.5 shrink-0">
            {hasActiveFilters ? `${matchingCount}/${column.cards.length}` : column.cards.length}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {canEdit && (
            <Button
              variant="ghost" size="sm"
              onClick={() => { setIsAdding(true); setTimeout(() => inputRef.current?.focus(), 50); }}
              className="text-white/40 hover:text-white hover:bg-white/10 p-1 h-auto"
              aria-label={`Add card to ${column.title}`}
            >
              <Plus className="w-4 h-4" />
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="text-white/40 hover:text-white hover:bg-white/10 p-1 h-auto">
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 bg-[#1a1a35] border-white/10 text-white">
              {canEdit ? (
                <>
                  <DropdownMenuItem
                    className="cursor-pointer text-white/80 hover:text-white hover:bg-white/10"
                    onClick={startRename}
                  >
                    <Pencil className="w-3.5 h-3.5 mr-2" /> Rename list
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer text-white/80 hover:text-white hover:bg-white/10"
                    onClick={() => {
                      const sorted = [...column.cards].sort(
                        (a, b) => (a.dueDate ? new Date(a.dueDate).getTime() : Infinity) - (b.dueDate ? new Date(b.dueDate).getTime() : Infinity)
                      );
                      onSortCards?.(column.id, sorted.map((c) => c.id));
                    }}
                  >
                    Sort by due date
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer text-white/80 hover:text-white hover:bg-white/10"
                    onClick={() => {
                      const order = ["urgent", "high", "medium", "low"];
                      const sorted = [...column.cards].sort(
                        (a, b) => order.indexOf(a.priority ?? "medium") - order.indexOf(b.priority ?? "medium")
                      );
                      onSortCards?.(column.id, sorted.map((c) => c.id));
                    }}
                  >
                    Sort by priority
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-white/10" />
                  <DropdownMenuItem
                    className="cursor-pointer text-red-400 hover:text-red-300 hover:bg-red-500/10"
                    onClick={() => onDeleteColumn?.(column.id)}
                  >
                    Delete list
                  </DropdownMenuItem>
                </>
              ) : (
                <DropdownMenuItem disabled className="text-white/30 text-[12px] cursor-default">
                  View-only access
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Cards Area */}
      <div
        ref={dropCards}
        className={`
          flex-1 overflow-y-auto space-y-2 px-1 pb-2 rounded-lg transition-colors
          ${isOver && canDrop ? "bg-indigo-500/10" : ""}
          scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent
        `}
        style={{ minHeight: 60 }}
      >
        {column.cards.map((card, idx) => (
          <KanbanCard
            key={card.id}
            card={card}
            columnId={column.id}
            index={idx}
            onMoveCard={onMoveCard}
            onClick={() => onCardClick(card, column.id)}
            dimmed={hasActiveFilters && !cardMatchesFilter(card)}
          />
        ))}

        {column.cards.length === 0 && !isAdding && (
          <div className={`flex items-center justify-center h-20 rounded-lg border-2 border-dashed transition-colors ${isOver ? "border-indigo-500/50 bg-indigo-500/10" : "border-white/8"}`}>
            <p className="text-[12px] text-white/25">Drop cards here</p>
          </div>
        )}

        {isAdding && (
          <div className="bg-[#1e1e3a] border border-white/10 rounded-lg p-2 space-y-2">
            <textarea
              ref={inputRef}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter a title for this card..."
              className="w-full bg-transparent text-white/90 placeholder:text-white/30 text-[13px] resize-none focus:outline-none min-h-[60px]"
              rows={2}
            />
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => void handleAddCard()}
                disabled={isSubmitting || !newTitle.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] h-7 px-3 disabled:opacity-50"
              >
                {isSubmitting ? "Adding…" : "Add card"}
              </Button>
              <Button
                variant="ghost" size="sm"
                onClick={() => { setIsAdding(false); setNewTitle(""); }}
                className="text-white/50 hover:text-white hover:bg-white/10 p-1 h-7"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {!isAdding && canEdit && (
        <button
          onClick={() => { setIsAdding(true); setTimeout(() => inputRef.current?.focus(), 50); }}
          className="flex items-center gap-2 px-3 py-2 mt-1 rounded-lg text-white/40 hover:text-white/60 hover:bg-white/5 transition-colors text-[13px]"
        >
          <Plus className="w-4 h-4" />
          <span>Add a card</span>
        </button>
      )}
    </div>
  );
}

// FIX HIGH: memo so the column only re-renders when its own cards/title change,
// not on every drag event elsewhere on the board.
export const KanbanColumn = memo(KanbanColumnInner, (prev, next) => {
  return (
    prev.column.id === next.column.id &&
    prev.column.title === next.column.title &&
    prev.column.color === next.column.color &&
    prev.column.cards === next.column.cards &&
    prev.columnIndex === next.columnIndex &&
    prev.filters === next.filters &&
    prev.onMoveCard === next.onMoveCard &&
    prev.onMoveColumn === next.onMoveColumn &&
    prev.onAddCard === next.onAddCard &&
    prev.onCardClick === next.onCardClick &&
    prev.onDeleteColumn === next.onDeleteColumn &&
    prev.onSortCards === next.onSortCards
  );
});
