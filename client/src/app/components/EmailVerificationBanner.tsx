// ------------------------------------------------------------------
// EmailVerificationBanner — shown inside the app to unverified users.
// ------------------------------------------------------------------
import React, { useState } from "react";
import { AlertTriangle, X, Loader2 } from "lucide-react";
import { authApi } from "../services/api";
import { toast } from "sonner";

interface EmailVerificationBannerProps {
  email: string;
}

export function EmailVerificationBanner({ email }: EmailVerificationBannerProps) {
  const [dismissed, setDismissed]     = useState(false);
  const [resending, setResending]     = useState(false);
  const [resentOnce, setResentOnce]   = useState(false);

  if (dismissed) return null;

  const handleResend = async () => {
    if (resending || resentOnce) return;
    setResending(true);
    try {
      await authApi.resendVerification();
      setResentOnce(true);
      toast.success(`Verification email sent to ${email}`);
    } catch {
      toast.error("Failed to send verification email. Please try again later.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex items-center gap-3 px-4 py-2 bg-amber-500/15 border-b border-amber-500/20 text-amber-300 text-[13px]">
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span className="flex-1">
        Please verify your email address.{" "}
        {resentOnce ? (
          <span className="text-amber-200">Verification email sent — check your inbox.</span>
        ) : (
          <button
            onClick={handleResend}
            disabled={resending}
            className="underline hover:text-amber-100 disabled:opacity-50 inline-flex items-center gap-1"
          >
            {resending && <Loader2 className="w-3 h-3 animate-spin" />}
            {resending ? "Sending…" : "Resend verification email"}
          </button>
        )}
      </span>
      <button
        onClick={() => setDismissed(true)}
        className="text-amber-300/60 hover:text-amber-300 p-0.5"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
