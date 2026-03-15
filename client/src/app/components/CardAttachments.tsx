import React, { useState, useEffect, useCallback } from "react";
import { Paperclip, Upload, Trash2, Loader2, Download, FileText, Image, Archive } from "lucide-react";
import { Button } from "./ui/button";
import { cardApi, type AttachmentResponse } from "../services/api";
import { useBoardContext } from "../context/BoardContext";
import { toast } from "sonner";

interface CardAttachmentsProps {
  cardId: string;
  currentUserId: string;
}

function fileIcon(type: string) {
  if (type.startsWith("image/")) return <Image className="w-4 h-4 text-blue-400" />;
  if (type === "application/pdf") return <FileText className="w-4 h-4 text-red-400" />;
  if (type === "application/zip") return <Archive className="w-4 h-4 text-yellow-400" />;
  return <FileText className="w-4 h-4 text-white/40" />;
}

function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

export function CardAttachments({ cardId, currentUserId }: CardAttachmentsProps) {
  const { userRole } = useBoardContext();
  // ISSUE-01 FIX: admins can delete any attachment — show delete for owner OR admin
  const isAdmin = userRole === "admin";

  const [attachments, setAttachments] = useState<AttachmentResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadAttachments = useCallback(async () => {
    try {
      setLoading(true);
      const data = await cardApi.getAttachments(cardId);
      setAttachments(data);
    } catch {
      toast.error("Failed to load attachments");
    } finally {
      setLoading(false);
    }
  }, [cardId]);

  useEffect(() => { loadAttachments(); }, [loadAttachments]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.[0]) return;
    const file = e.target.files[0];
    e.target.value = "";
    try {
      setUploading(true);
      const formData = new FormData();
      formData.append("file", file);
      const attachment = await cardApi.uploadAttachment(cardId, formData);
      setAttachments((prev) => [attachment, ...prev]);
      toast.success("File uploaded");
    } catch {
      toast.error("Failed to upload file");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (attachmentId: string) => {
    try {
      setDeletingId(attachmentId);
      await cardApi.deleteAttachment(cardId, attachmentId);
      setAttachments((prev) => prev.filter((a) => a._id !== attachmentId));
      toast.success("File deleted");
    } catch {
      toast.error("Failed to delete file");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-white">
        <Paperclip className="w-4 h-4" />
        <h3 className="text-sm font-medium">Attachments</h3>
        <span className="text-[12px] text-white/50">{attachments.length}</span>
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="w-4 h-4 animate-spin text-white/50" />
        </div>
      ) : attachments.length > 0 ? (
        <div className="space-y-2">
          {attachments.map((attachment) => {
            const isDeleting = deletingId === attachment._id;
            // ISSUE-01 FIX: show delete button for the uploader OR any board admin
            const canDelete = attachment.user?._id === currentUserId || isAdmin;
            return (
              <div
                key={attachment._id}
                className="flex items-center justify-between p-3 rounded-lg bg-white/5 hover:bg-white/8 group transition-colors"
              >
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  {fileIcon(attachment.type)}
                  <a
                    href={attachment.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-0"
                  >
                    <p className="text-[12px] font-medium text-indigo-400 hover:text-indigo-300 truncate">
                      {attachment.name}
                    </p>
                    <p className="text-[11px] text-white/40 mt-0.5">
                      {formatSize(attachment.size)} · {new Date(attachment.createdAt).toLocaleDateString()}
                      {isAdmin && attachment.user?.name && attachment.user._id !== currentUserId && (
                        <span className="ml-1 text-white/30">by {attachment.user.name}</span>
                      )}
                    </p>
                  </a>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2">
                  <Button size="sm" variant="ghost" asChild className="text-white/50 hover:text-blue-400 p-1.5 h-auto">
                    <a href={attachment.url} download><Download className="w-3.5 h-3.5" /></a>
                  </Button>
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(attachment._id)}
                      disabled={isDeleting}
                      className="text-white/50 hover:text-red-400 hover:bg-red-500/10 p-1.5 h-auto"
                      title={isAdmin && attachment.user?._id !== currentUserId ? "Delete (admin)" : "Delete"}
                    >
                      {isDeleting
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <Trash2 className="w-3.5 h-3.5" />}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[12px] text-white/40">No attachments yet</p>
      )}

      <div>
        <input type="file" id="attachment-input" onChange={handleFileUpload} disabled={uploading} className="hidden" />
        <Button
          onClick={() => document.getElementById("attachment-input")?.click()}
          disabled={uploading}
          variant="outline"
          size="sm"
          className="w-full gap-2 bg-white/5 border-white/20 text-white hover:bg-white/10"
        >
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {uploading ? "Uploading..." : "Upload File"}
        </Button>
      </div>
    </div>
  );
}
