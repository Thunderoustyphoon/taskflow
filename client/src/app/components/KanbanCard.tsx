import React, { useRef, memo } from "react";
import { useDrag, useDrop } from "react-dnd";
import {
  MessageSquare, Paperclip, Clock, CheckSquare, AlertTriangle,
} from "lucide-react";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import type { Card } from "../context/BoardContext";
import { useBoardContext } from "../context/BoardContext";

export const CARD_TYPE = "KANBAN_CARD";
export const COLUMN_TYPE = "KANBAN_COLUMN";

interface DragItem {
  id: string;
  columnId: string;
  index: number;
}

interface KanbanCardProps {
  card: Card;
  columnId: string;
  index: number;
  onMoveCard: (dragId: string, sourceCol: string, destCol: string, destIndex: number) => void;
  onClick: () => void;
  dimmed?: boolean;
}

const priorityConfig = {
  low:    { color: "bg-emerald-500/20 text-emerald-400" },
  medium: { color: "bg-blue-500/20 text-blue-400" },
  high:   { color: "bg-orange-500/20 text-orange-400" },
  urgent: { color: "bg-red-500/20 text-red-400", icon: AlertTriangle },
};

// FIX HIGH: Wrap with React.memo + custom comparator so individual cards only
// re-render when their own data changes, not on every board-wide state update.
// Without memo, dragging one card triggers re-render of ALL cards on the board.
function KanbanCardInner({ card, columnId, index, onMoveCard, onClick, dimmed }: KanbanCardProps) {
  const { canEdit } = useBoardContext();
  const ref = useRef<HTMLDivElement>(null);

  const [{ isDragging }, drag] = useDrag({
    type: CARD_TYPE,
    item: (): DragItem => ({ id: card.id, columnId, index }),
    // FIX H-02: Viewers cannot drag cards — canDrag guard prevents the
    // drag from starting at all, so no optimistic move fires for viewers.
    canDrag: () => canEdit,
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  const [{ isOver }, drop] = useDrop({
    accept: CARD_TYPE,
    hover: (item: DragItem, monitor) => {
      if (!ref.current) return;
      if (item.id === card.id) return;

      const hoverBoundingRect = ref.current.getBoundingClientRect();
      const hoverMiddleY = (hoverBoundingRect.bottom - hoverBoundingRect.top) / 2;
      const clientOffset = monitor.getClientOffset();
      if (!clientOffset) return;
      const hoverClientY = clientOffset.y - hoverBoundingRect.top;

      if (item.columnId === columnId) {
        if (item.index < index && hoverClientY < hoverMiddleY) return;
        if (item.index > index && hoverClientY > hoverMiddleY) return;
      }

      onMoveCard(item.id, item.columnId, columnId, index);
      item.index = index;
      item.columnId = columnId;
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  });

  drag(drop(ref));

  const checklistTotal = card.checklist?.length ?? 0;
  const checklistDone = card.checklist?.filter((c) => c.completed).length ?? 0;
  const isOverdue = !!card.dueDate && new Date(card.dueDate) < new Date();
  const UrgentIcon = priorityConfig.urgent.icon;

  return (
    <div
      ref={ref}
      onClick={onClick}
      className={`
        group bg-[#1e1e3a] hover:bg-[#252545] border border-white/8 hover:border-white/15
        rounded-lg transition-all duration-150
        ${canEdit ? "cursor-pointer" : "cursor-default"}
        ${isDragging ? "opacity-40 scale-95 rotate-2" : dimmed ? "opacity-30 scale-[0.98]" : "opacity-100"}
        ${isOver ? "ring-2 ring-indigo-500/50" : ""}
      `}
      role="button"
      tabIndex={0}
      aria-label={`Card: ${card.title}`}
      aria-grabbed={isDragging}
      onKeyDown={(e) => { if (e.key === "Enter") onClick(); }}
    >
      {card.cover && (
        <div className="h-32 rounded-t-lg overflow-hidden">
          <img src={card.cover} alt="" className="w-full h-full object-cover" />
        </div>
      )}

      <div className="p-3 space-y-2.5">
        {card.labels.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {card.labels.map((label) => (
              <Tooltip key={label.name}>
                <TooltipTrigger asChild>
                  <span
                    className="h-2 w-10 rounded-full cursor-default"
                    style={{ backgroundColor: label.color }}
                  />
                </TooltipTrigger>
                <TooltipContent side="top" className="text-[11px]">{label.name}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        )}

        <p className="text-white/90 text-[13px] leading-snug">{card.title}</p>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-white/40 flex-wrap">
            {card.priority && (
              <span className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded ${priorityConfig[card.priority].color}`}>
                {card.priority === "urgent" && UrgentIcon && <UrgentIcon className="w-3 h-3" />}
                {card.priority.charAt(0).toUpperCase() + card.priority.slice(1)}
              </span>
            )}

            {card.dueDate && (
              <span className={`flex items-center gap-1 text-[11px] ${isOverdue ? "text-red-400" : "text-white/40"}`}>
                <Clock className="w-3 h-3" />
                {new Date(card.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
            )}

            {checklistTotal > 0 && (
              <span className={`flex items-center gap-1 text-[11px] ${checklistDone === checklistTotal ? "text-emerald-400" : "text-white/40"}`}>
                <CheckSquare className="w-3 h-3" />
                {checklistDone}/{checklistTotal}
              </span>
            )}

            {(card.comments ?? 0) > 0 && (
              <span className="flex items-center gap-1 text-[11px]">
                <MessageSquare className="w-3 h-3" />
                {card.comments}
              </span>
            )}

            {(card.attachments ?? 0) > 0 && (
              <span className="flex items-center gap-1 text-[11px]">
                <Paperclip className="w-3 h-3" />
                {card.attachments}
              </span>
            )}
          </div>

          {card.assignees.length > 0 && (
            <div className="flex -space-x-1.5">
              {card.assignees.slice(0, 3).map((member) => (
                <Tooltip key={member._id}>
                  <TooltipTrigger asChild>
                    <Avatar className="w-6 h-6 border-2 border-[#1e1e3a]">
                      <AvatarFallback
                        className="text-[9px] text-white"
                        style={{ backgroundColor: member.color ?? "#6366f1" }}
                      >
                        {member.initials}
                      </AvatarFallback>
                    </Avatar>
                  </TooltipTrigger>
                  <TooltipContent className="text-[11px]">{member.name}</TooltipContent>
                </Tooltip>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Custom comparator: skip re-render when card data, position, and dimmed state
// haven't changed. onMoveCard and onClick are stable useCallback refs from BoardView.
export const KanbanCard = memo(KanbanCardInner, (prev, next) => {
  return (
    prev.card.id === next.card.id &&
    prev.card.version === next.card.version &&
    prev.card.title === next.card.title &&
    prev.card.priority === next.card.priority &&
    prev.card.cover === next.card.cover &&
    prev.card.dueDate === next.card.dueDate &&
    prev.card.comments === next.card.comments &&
    prev.card.attachments === next.card.attachments &&
    prev.card.checklist?.length === next.card.checklist?.length &&
    prev.card.labels.length === next.card.labels.length &&
    prev.card.assignees.length === next.card.assignees.length &&
    prev.columnId === next.columnId &&
    prev.index === next.index &&
    prev.dimmed === next.dimmed &&
    prev.onClick === next.onClick &&
    prev.onMoveCard === next.onMoveCard
  );
});
