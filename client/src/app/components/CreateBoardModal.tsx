import React, { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Upload, Loader2 } from "lucide-react";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { useBoardContext } from "../context/BoardContext";

const BACKGROUNDS = [
  "https://images.unsplash.com/photo-1640963269654-3fe248c5fba6?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxhYnN0cmFjdCUyMGdyYWRpZW50JTIwYmFja2dyb3VuZHxlbnwxfHx8fDE3NzMwMjM5MTl8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
  "https://images.unsplash.com/photo-1617634667039-8e4cb277ab46?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxuYXR1cmUlMjBsYW5kc2NhcGV8ZW58MXx8fHwxNzczMDM5ODMyfDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
  "https://images.unsplash.com/photo-1569169507605-f91e088ce91a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjaXR5c2NhcGUlMjBuaWdodHxlbnwxfHx8fDE3NzMxMjczMzV8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
  "https://images.unsplash.com/photo-1530176928500-2372a88e00b5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtaW5pbWFsaXN0JTIwdGV4dHVyZXxlbnwxfHx8fDE3NzMxMjczMzV8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
  "https://images.unsplash.com/photo-1600257729950-13a634d32697?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtb3VudGFpbiUyMGxhbmRzY2FwZSUyMG5hdHVyZXxlbnwxfHx8fDE3NzMxMTE3MTF8MA&ixlib=rb-4.1.0&q=80&w=1080",
  "https://images.unsplash.com/photo-1740156248740-746aadebd01d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxvY2VhbiUyMHN1bnNldCUyMHNjZW5pY3xlbnwxfHx8fDE3NzMxMjY1ODd8MA&ixlib=rb-4.1.0&q=80&w=1080",
];

const CLOUDINARY_CLOUD_NAME =
  import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || "YOUR_CLOUD_NAME";
const CLOUDINARY_UPLOAD_PRESET =
  import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || "taskflow_unsigned";

interface WorkspaceOption {
  _id: string;
  name: string;
  icon?: string;
}

interface CreateBoardModalProps {
  open: boolean;
  onClose: () => void;
  defaultWorkspaceId?: string;
  /** Real workspaces from useSidebarData — falls back to empty if not provided */
  workspaces?: WorkspaceOption[];
  onSuccess?: () => void;
}

export function CreateBoardModal({
  open,
  onClose,
  defaultWorkspaceId,
  workspaces = [],
  onSuccess,
}: CreateBoardModalProps) {
  const { addBoard } = useBoardContext();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [background, setBackground] = useState(BACKGROUNDS[0]);
  const [workspaceId, setWorkspaceId] = useState(
    defaultWorkspaceId || (workspaces[0]?._id ?? "")
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState("");

  // Sync workspace selection when defaultWorkspaceId or workspaces change.
  // Only auto-select workspaces[0] when workspaceId is still empty to avoid
  // overriding an explicit user selection.
  React.useEffect(() => {
    if (defaultWorkspaceId) setWorkspaceId(defaultWorkspaceId);
    else if (workspaces.length > 0 && !workspaceId) setWorkspaceId(workspaces[0]._id);
    // workspaceId intentionally omitted: we only want to auto-set when it's empty,
    // and including it would cause an infinite loop (set → effect → set…).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultWorkspaceId, workspaces]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const newBoardId = await addBoard(title.trim(), background, workspaceId);
      setTitle("");
      setBackground(BACKGROUNDS[0]);
      onSuccess?.();
      onClose();
      navigate(`/board/${newBoardId}`);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Failed to create board");
    } finally {
      setSubmitting(false);
    }
  };

  // Cloudinary unsigned upload (client-side direct upload)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate
    if (!file.type.startsWith("image/")) {
      setUploadError("Please select an image file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError("File must be under 10MB.");
      return;
    }

    setUploading(true);
    setUploadError("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
      formData.append("folder", "taskflow/boards");

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
        { method: "POST", body: formData }
      );

      if (!res.ok) {
        throw new Error("Upload failed");
      }

      const data = await res.json();
      setBackground(data.secure_url);
    } catch {
      setUploadError(
        "Upload failed. Make sure VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET are configured."
      );
    } finally {
      setUploading(false);
      // Reset file input
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-md bg-[#1a1a35] border-white/10 p-0 overflow-hidden gap-0">
        {/* Header area with selected background */}
        <div
          className="h-32 w-full relative transition-all duration-300"
          style={{
            backgroundImage: `url(${background})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-[#1a1a35] to-transparent" />
        </div>

        <div className="p-6 pt-2">
          <DialogHeader>
            <DialogTitle className="text-xl text-white mb-6">
              Create board
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-3">
              <label className="text-[12px] text-white/70">Background</label>
              <div className="grid grid-cols-3 gap-2">
                {BACKGROUNDS.map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setBackground(bg)}
                    className="relative h-16 rounded-lg overflow-hidden group border-2 border-transparent focus:outline-none"
                    style={{
                      borderColor:
                        background === bg ? "#8b5cf6" : "transparent",
                    }}
                  >
                    <div
                      className="absolute inset-0 transition-transform group-hover:scale-110 duration-500"
                      style={{
                        backgroundImage: `url(${bg})`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                    />
                    <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                    {background === bg && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                        <Check className="w-5 h-5 text-white" />
                      </div>
                    )}
                  </button>
                ))}
              </div>

              {/* Upload custom background */}
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="bg-upload"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white/80 transition-colors text-[12px] disabled:opacity-50"
                >
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  {uploading ? "Uploading..." : "Upload custom image"}
                </button>

                {/* Show custom background thumbnail if it's not one of the presets */}
                {!BACKGROUNDS.includes(background) && (
                  <div className="flex items-center gap-1.5">
                    <div
                      className="w-8 h-8 rounded border-2 border-purple-500"
                      style={{
                        backgroundImage: `url(${background})`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                    />
                    <span className="text-[11px] text-emerald-400">
                      Custom
                    </span>
                  </div>
                )}
              </div>

              {uploadError && (
                <p className="text-[11px] text-red-400">{uploadError}</p>
              )}
            </div>

            <div className="space-y-3">
              <label className="text-[12px] text-white/70">Board title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Marketing Campaign"
                required
                autoFocus
                className="w-full bg-[#0f0f23] text-white border border-white/10 rounded-lg px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-indigo-500 placeholder:text-white/30"
              />
            </div>

            <div className="space-y-3">
              <label className="text-[12px] text-white/70">Workspace</label>
              <select
                value={workspaceId}
                onChange={(e) => setWorkspaceId(e.target.value)}
                className="w-full bg-[#0f0f23] text-white border border-white/10 rounded-lg px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-indigo-500 appearance-none"
                disabled={workspaces.length === 0}
              >
                {workspaces.length === 0 ? (
                  <option value="">No workspaces available</option>
                ) : (
                  workspaces.map((ws) => (
                    <option key={ws._id} value={ws._id}>
                      {ws.icon} {ws.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            {submitError && (
              <p className="text-red-400 text-[12px]">{submitError}</p>
            )}

            <Button
              type="submit"
              disabled={!title.trim() || uploading || submitting}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? "Creating..." : "Create"}
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
