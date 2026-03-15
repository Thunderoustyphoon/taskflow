import React, { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "./ui/dialog";
import * as VisuallyHidden from "@radix-ui/react-visually-hidden";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Badge } from "./ui/badge";
import {
  AlignLeft, CheckSquare, Clock, MessageSquare, Paperclip,
  Tag, Users, X, Calendar, Flag, Trash2, Copy, MoveRight,
  Archive, Plus, Check,
} from "lucide-react";
import type { Card, Label } from "../context/BoardContext";
import { useBoardContext } from "../context/BoardContext";
import { CardComments } from "./CardComments";
import { CardAttachments } from "./CardAttachments";
import { ActivityLog } from "./ActivityLog";
import { CardActions } from "./CardActions";
import { useAuthContext } from "../context/AuthContext";

interface CardDetailModalProps {
  card: Card | null;
  columnTitle: string;
  open: boolean;
  onClose: () => void;
  onUpdate: (cardId: string, updates: Partial<Card>) => Promise<void> | void;
  onDelete: (cardId: string, columnId: string) => Promise<void> | void;
  columnId: string;
}

type ActivePanel = "labels" | "priority" | "dueDate" | "checklist" | "members" | null;

export function CardDetailModal({
  card,
  columnTitle,
  open,
  onClose,
  onUpdate,
  onDelete,
  columnId,
}: CardDetailModalProps) {
  const { user } = useAuthContext();
  const { activeBoard, canEdit } = useBoardContext();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [editDesc, setEditDesc] = useState("");
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);

  // Checklist add form
  const [newCheckItem, setNewCheckItem] = useState("");

  // Due date temp
  const [dueDateInput, setDueDateInput] = useState("");

  // Reset all transient editing state whenever the user opens a different card.
  // Without this, the labels panel from card A would stay open when card B is opened,
  // and the title input would contain card A's text.
  useEffect(() => {
    if (!card) return;
    setActivePanel(null);
    setIsEditingTitle(false);
    setEditTitle("");
    setIsEditingDesc(false);
    setEditDesc("");
    setDueDateInput("");
    setNewCheckItem("");
  }, [card?.id]);

  if (!card) return null;

  // FIX M-06: Always use board-level labels — never fall back to hardcoded
  // mockData. The server seeds 8 default labels on board creation so this
  // array is always populated for new boards.
  const availableLabels: Label[] = activeBoard?.labels ?? [];

  // Board members for the assignee panel
  const boardMembers = activeBoard?.members ?? [];

  const checklistTotal = card.checklist?.length ?? 0;
  const checklistDone = card.checklist?.filter((c) => c.completed).length ?? 0;
  const checklistProgress = checklistTotal > 0 ? (checklistDone / checklistTotal) * 100 : 0;

  const priorityColors: Record<string, string> = {
    low: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    medium: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    high: "bg-orange-500/20 text-orange-400 border-orange-500/30",
    urgent: "bg-red-500/20 text-red-400 border-red-500/30",
  };

  // Viewers (read-only role) cannot open editing panels
  const togglePanel = (panel: ActivePanel) => {
    if (!canEdit) return;
    setActivePanel((p) => (p === panel ? null : panel));
  };

  // ── Label toggle ──
  const handleToggleLabel = (label: Label) => {
    const current = card.labels ?? [];
    const exists = current.some((l) => l.name === label.name);
    const updated = exists
      ? current.filter((l) => l.name !== label.name)
      : [...current, label];
    onUpdate(card.id, { labels: updated });
  };

  // ── Priority set ──
  const handleSetPriority = (priority: Card["priority"]) => {
    onUpdate(card.id, { priority });
    setActivePanel(null);
  };

  // ── Due date set — store as ISO string, normalise timezone ──
  const handleSetDueDate = () => {
    if (!dueDateInput) return;
    // dueDateInput is "YYYY-MM-DD" from <input type="date">.
    // Append T23:59:00 so the due time is end-of-day in the user's locale,
    // not midnight UTC (which could show as the previous day in some timezones).
    onUpdate(card.id, { dueDate: `${dueDateInput}T23:59:00` });
    setActivePanel(null);
    setDueDateInput("");
  };

  // ── Checklist add item ──
  const handleAddCheckItem = () => {
    if (!newCheckItem.trim()) return;
    const updated = [
      ...(card.checklist ?? []),
      { _id: `ci-${Date.now()}`, text: newCheckItem.trim(), completed: false },
    ];
    onUpdate(card.id, { checklist: updated });
    setNewCheckItem("");
  };

  // ── Checklist toggle ──
  const handleToggleCheckItem = (itemId: string) => {
    const updated = (card.checklist ?? []).map((ci) =>
      // FIX #2: use _id not id
      ci._id === itemId ? { ...ci, completed: !ci.completed } : ci
    );
    onUpdate(card.id, { checklist: updated });
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) { setActivePanel(null); onClose(); } }}>
      <DialogContent
        className="bg-[#1a1a35] border-white/10 text-white max-w-2xl max-h-[90vh] overflow-y-auto p-0 gap-0"
        aria-describedby={undefined}
      >
        <VisuallyHidden.Root asChild>
          <DialogTitle>{card.title}</DialogTitle>
        </VisuallyHidden.Root>

        {/* Cover */}
        {card.cover && (
          <div className="h-40 overflow-hidden rounded-t-lg">
            <img src={card.cover} alt="" className="w-full h-full object-cover" />
          </div>
        )}

        <div className="p-6">
          {/* Title */}
          <div className="mb-4">
            {isEditingTitle ? (
              <input
                autoFocus
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                onBlur={() => {
                  const trimmed = editTitle.trim();
                  if (trimmed && trimmed !== card.title) onUpdate(card.id, { title: trimmed });
                  setIsEditingTitle(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const trimmed = editTitle.trim();
                    if (trimmed && trimmed !== card.title) onUpdate(card.id, { title: trimmed });
                    setIsEditingTitle(false);
                  }
                  if (e.key === "Escape") setIsEditingTitle(false);
                }}
                className="w-full bg-white/10 text-white rounded px-2 py-1 text-[17px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            ) : (
              <h2
                className={`text-[17px] text-white rounded px-1 -mx-1 py-0.5 ${canEdit ? "cursor-pointer hover:bg-white/5" : "cursor-default"}`}
                onClick={() => { if (canEdit) { setEditTitle(card.title); setIsEditingTitle(true); } }}
                title={canEdit ? "Click to edit title" : "View only"}
              >
                {card.title}
              </h2>
            )}
            <p className="text-[12px] text-white/40 mt-1">
              in list <span className="text-white/60">{columnTitle}</span>
              {!canEdit && <span className="ml-2 text-amber-400/70 text-[11px]">· View only</span>}
            </p>
          </div>

          <div className="flex gap-6">
            {/* ── Main Content ── */}
            <div className="flex-1 space-y-5 min-w-0">
              {/* Labels display */}
              {card.labels.length > 0 && (
                <div>
                  <p className="text-[11px] text-white/40 uppercase tracking-wider mb-2">Labels</p>
                  <div className="flex flex-wrap gap-1.5">
                    {card.labels.map((label) => (
                      <span
                        key={label.name}
                        className="px-2.5 py-1 rounded text-[12px] text-white cursor-pointer hover:opacity-80 transition-opacity"
                        style={{ backgroundColor: label.color }}
                        onClick={() => togglePanel("labels")}
                        title={canEdit ? "Click to edit labels" : label.name}
                      >
                        {label.name}
                      </span>
                    ))}
                    <button
                      onClick={() => togglePanel("labels")}
                      className="px-2 py-1 rounded text-[12px] text-white/40 hover:text-white hover:bg-white/10 border border-dashed border-white/20 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Active panels */}
              {activePanel === "labels" && (
                <div className="bg-[#12122a] rounded-lg p-3 space-y-2 border border-white/10">
                  <p className="text-[11px] text-white/40 uppercase tracking-wider">Labels</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {availableLabels.map((label) => {
                      const active = card.labels.some((l) => l.name === label.name);
                      return (
                        <button
                          key={label.name}
                          onClick={() => handleToggleLabel(label)}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded text-[12px] text-white transition-opacity ${
                            active ? "opacity-100" : "opacity-50 hover:opacity-80"
                          }`}
                          style={{ backgroundColor: label.color }}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          {label.name}
                        </button>
                      );
                    })}
                  </div>
                  <button onClick={() => setActivePanel(null)} className="text-[11px] text-white/40 hover:text-white">Done</button>
                </div>
              )}

              {activePanel === "members" && (
                <div className="bg-[#12122a] rounded-lg p-3 space-y-2 border border-white/10">
                  <p className="text-[11px] text-white/40 uppercase tracking-wider">Members</p>
                  {boardMembers.length === 0 ? (
                    <p className="text-[12px] text-white/30 py-1">No members in this board</p>
                  ) : (
                    <div className="space-y-1">
                      {boardMembers.map((member) => {
                        const assigned = card.assignees.some((a) => a._id === member._id);
                        return (
                          <button
                            key={member._id}
                            onClick={() => {
                              const newAssignees = assigned
                                ? card.assignees.filter((a) => a._id !== member._id)
                                : [...card.assignees, member];
                              onUpdate(card.id, { assignees: newAssignees });
                            }}
                            className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded text-[12px] transition-colors ${
                              assigned ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
                            }`}
                          >
                            <Avatar className="w-6 h-6 shrink-0">
                              <AvatarFallback className="text-[9px] text-white" style={{ backgroundColor: member.color ?? "#6366f1" }}>
                                {member.initials}
                              </AvatarFallback>
                            </Avatar>
                            <span className="flex-1 text-left truncate">{member.name}</span>
                            {assigned && <Check className="w-3 h-3 text-indigo-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <button onClick={() => setActivePanel(null)} className="text-[11px] text-white/40 hover:text-white">Done</button>
                </div>
              )}

              {activePanel === "priority" && (
                <div className="bg-[#12122a] rounded-lg p-3 space-y-1.5 border border-white/10">
                  <p className="text-[11px] text-white/40 uppercase tracking-wider mb-2">Priority</p>
                  {(["urgent", "high", "medium", "low"] as Card["priority"][]).map((p) => (
                    <button
                      key={p}
                      onClick={() => handleSetPriority(p)}
                      className={`w-full text-left px-3 py-2 rounded text-[13px] border transition-colors capitalize ${
                        card.priority === p
                          ? priorityColors[p!]
                          : "text-white/60 hover:text-white hover:bg-white/8 border-transparent"
                      }`}
                    >
                      {card.priority === p && <Check className="w-3 h-3 inline mr-2" />}
                      {p}
                    </button>
                  ))}
                </div>
              )}

              {activePanel === "dueDate" && (
                <div className="bg-[#12122a] rounded-lg p-3 space-y-2 border border-white/10">
                  <p className="text-[11px] text-white/40 uppercase tracking-wider">Due Date</p>
                  <input
                    type="date"
                    value={dueDateInput || (card.dueDate ? card.dueDate.slice(0, 10) : "")}
                    onChange={(e) => setDueDateInput(e.target.value)}
                    className="w-full bg-white/10 text-white border border-white/20 rounded px-3 py-2 text-[13px] focus:outline-none focus:ring-1 focus:ring-indigo-500 [color-scheme:dark]"
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={handleSetDueDate} className="bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] h-7">
                      Save
                    </Button>
                    {card.dueDate && (
                      <Button size="sm" variant="ghost" onClick={() => { onUpdate(card.id, { dueDate: undefined }); setActivePanel(null); }}
                        className="text-red-400 hover:text-red-300 text-[12px] h-7">
                        Remove
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setActivePanel(null)} className="text-white/40 text-[12px] h-7">
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {activePanel === "checklist" && (
                <div className="bg-[#12122a] rounded-lg p-3 space-y-2 border border-white/10">
                  <p className="text-[11px] text-white/40 uppercase tracking-wider">Add Checklist Item</p>
                  <div className="flex gap-2">
                    <input
                      autoFocus
                      value={newCheckItem}
                      onChange={(e) => setNewCheckItem(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") handleAddCheckItem(); if (e.key === "Escape") setActivePanel(null); }}
                      placeholder="Add an item…"
                      className="flex-1 bg-white/10 text-white border border-white/20 rounded px-3 py-1.5 text-[13px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                    <Button size="sm" onClick={handleAddCheckItem} className="bg-indigo-600 hover:bg-indigo-700 text-white h-8">
                      Add
                    </Button>
                  </div>
                </div>
              )}

              {/* Meta row */}
              <div className="flex flex-wrap gap-3">
                {card.priority && (
                  <div>
                    <p className="text-[11px] text-white/40 uppercase tracking-wider mb-1">Priority</p>
                    <button
                      onClick={() => togglePanel("priority")}
                      className={`text-[12px] px-2 py-1 rounded border cursor-pointer hover:opacity-80 transition-opacity ${priorityColors[card.priority]}`}
                    >
                      <Flag className="w-3 h-3 inline mr-1" />
                      {card.priority.charAt(0).toUpperCase() + card.priority.slice(1)}
                    </button>
                  </div>
                )}
                {card.dueDate && (
                  <div>
                    <p className="text-[11px] text-white/40 uppercase tracking-wider mb-1">Due Date</p>
                    <button
                      onClick={() => togglePanel("dueDate")}
                      className={`text-[12px] px-2 py-1 rounded border cursor-pointer hover:opacity-80 transition-opacity ${
                        new Date(card.dueDate) < new Date()
                          ? "bg-red-500/20 text-red-400 border-red-500/30"
                          : "bg-white/10 text-white/70 border-white/10"
                      }`}
                    >
                      <Calendar className="w-3 h-3 inline mr-1" />
                      {new Date(card.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </button>
                  </div>
                )}
              </div>

              {/* Assignees */}
              {card.assignees.length > 0 && (
                <div>
                  <p className="text-[11px] text-white/40 uppercase tracking-wider mb-2">Members</p>
                  <div className="flex gap-2 flex-wrap">
                    {card.assignees.map((member) => (
                      <div key={member._id} className="flex items-center gap-2 bg-white/5 rounded-full pl-1 pr-3 py-1">
                        <Avatar className="w-6 h-6">
                          <AvatarFallback className="text-[9px] text-white" style={{ backgroundColor: member.color ?? "#6366f1" }}>
                            {member.initials}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-[12px] text-white/80">{member.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Description */}
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <AlignLeft className="w-4 h-4 text-white/40" />
                  <p className="text-[12px] text-white/60">Description</p>
                </div>
                {isEditingDesc ? (
                  <div className="space-y-2">
                    <textarea
                      autoFocus
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full bg-white/10 text-white/90 rounded-md px-3 py-2 text-[13px] resize-none focus:outline-none focus:ring-1 focus:ring-indigo-500 min-h-[100px]"
                      rows={4}
                    />
                    <div className="flex gap-2">
                      <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] h-7"
                        onClick={() => { onUpdate(card.id, { description: editDesc }); setIsEditingDesc(false); }}>
                        Save
                      </Button>
                      <Button variant="ghost" size="sm" className="text-white/50 text-[12px] h-7" onClick={() => setIsEditingDesc(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => { if (canEdit) { setEditDesc(card.description ?? ""); setIsEditingDesc(true); } }}
                    className={`bg-white/5 rounded-md px-3 py-2 transition-colors min-h-[60px] ${canEdit ? "hover:bg-white/8 cursor-pointer" : "cursor-default"}`}
                  >
                    <p className="text-[13px] text-white/60 whitespace-pre-wrap">
                      {card.description || "Add a more detailed description…"}
                    </p>
                  </div>
                )}
              </div>

              {/* Checklist */}
              {card.checklist && card.checklist.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <CheckSquare className="w-4 h-4 text-white/40" />
                      <p className="text-[12px] text-white/60">
                        Checklist ({checklistDone}/{checklistTotal})
                      </p>
                    </div>
                    <button
                      onClick={() => togglePanel("checklist")}
                      className="text-[11px] text-white/40 hover:text-white/70 transition-colors"
                    >
                      + Add item
                    </button>
                  </div>
                  <div className="w-full h-1.5 bg-white/10 rounded-full mb-3 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${checklistProgress === 100 ? "bg-emerald-500" : "bg-indigo-500"}`}
                      style={{ width: `${checklistProgress}%` }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    {card.checklist.map((item) => (
                      <label
                        // FIX #2: use item._id not item.id
                        key={item._id}
                        className="flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-white/5 cursor-pointer transition-colors group"
                      >
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={() => handleToggleCheckItem(item._id)}
                          className="accent-indigo-500 w-4 h-4 cursor-pointer"
                        />
                        <span className={`text-[13px] flex-1 ${item.completed ? "text-white/30 line-through" : "text-white/80"}`}>
                          {item.text}
                        </span>
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            const updated = (card.checklist ?? []).filter((ci) => ci._id !== item._id);
                            onUpdate(card.id, { checklist: updated });
                          }}
                          className="opacity-0 group-hover:opacity-100 text-white/30 hover:text-red-400 transition-all"
                          title="Remove item"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Comments */}
              <div className="pt-4 border-t border-white/10">
                <CardComments cardId={card.id} currentUserId={user?._id ?? ""} />
              </div>

              {/* Attachments */}
              <div className="pt-4 border-t border-white/10">
                <CardAttachments cardId={card.id} currentUserId={user?._id ?? ""} />
              </div>

              {/* Activity */}
              <div className="pt-4 border-t border-white/10">
                <ActivityLog cardId={card.id} />
              </div>
            </div>

            {/* ── Sidebar Actions ── */}
            <div className="w-40 shrink-0 space-y-1.5">
              {canEdit ? (
                <>
                  <p className="text-[11px] text-white/40 uppercase tracking-wider mb-2">Add to card</p>
                  <SideAction icon={<Tag className="w-3.5 h-3.5" />} label="Labels"
                    active={activePanel === "labels"} onClick={() => togglePanel("labels")} />
                  <SideAction icon={<Users className="w-3.5 h-3.5" />} label="Members"
                    active={activePanel === "members"} onClick={() => togglePanel("members")} />
                  <SideAction icon={<CheckSquare className="w-3.5 h-3.5" />} label="Checklist"
                    active={activePanel === "checklist"} onClick={() => togglePanel("checklist")} />
                  <SideAction icon={<Calendar className="w-3.5 h-3.5" />} label="Due date"
                    active={activePanel === "dueDate"} onClick={() => togglePanel("dueDate")} />
                  <SideAction icon={<Flag className="w-3.5 h-3.5" />} label="Priority"
                    active={activePanel === "priority"} onClick={() => togglePanel("priority")} />
                  <SideAction icon={<Paperclip className="w-3.5 h-3.5" />} label="Attachment"
                    onClick={() => document.getElementById("attachment-input")?.click()} />
                  <div className="pt-2 border-t border-white/8 mt-3 space-y-1.5">
                    <p className="text-[11px] text-white/40 uppercase tracking-wider mb-1">Actions</p>
                    <CardActions
                      cardId={card.id}
                      columnId={columnId}
                      onDelete={onDelete}
                      onArchive={() => onClose()}
                      onDuplicate={() => {}}
                    />
                  </div>
                </>
              ) : (
                <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-center">
                  <p className="text-[11px] text-amber-400/80 leading-relaxed">
                    You have <span className="font-medium">view-only</span> access to this board
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SideAction({
  icon, label, onClick, active,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-[12px] transition-colors text-left ${
        active
          ? "bg-indigo-500/20 text-indigo-300"
          : "text-white/60 hover:text-white hover:bg-white/8"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
