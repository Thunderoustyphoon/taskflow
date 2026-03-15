// ------------------------------------------------------------------
// VerifyEmailPage — rendered at /verify-email?token=<token>
// Auto-submits the token on mount; shows success or error state.
// ------------------------------------------------------------------
import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { authApi } from "../services/api";
import { useAuthContext } from "../context/AuthContext";
import { Zap, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { Button } from "./ui/button";

export function VerifyEmailPage() {
  const [params]        = useSearchParams();
  const navigate        = useNavigate();
  const { updateUser }  = useAuthContext();
  const token           = params.get("token") ?? "";

  const [status, setStatus] = useState<"pending" | "success" | "error">("pending");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) { setStatus("error"); setMessage("No verification token found."); return; }
    authApi.verifyEmail(token)
      .then(() => {
        setStatus("success");
        updateUser({ emailVerified: true }); // reflect in current session immediately
      })
      .catch((err: unknown) => {
        setStatus("error");
        setMessage((err as { message?: string })?.message ?? "Verification failed");
      });
  // Run once on mount — token never changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="h-screen flex items-center justify-center bg-[#0f0f23] px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-2 justify-center">
          <Zap className="w-6 h-6 text-indigo-400" />
          <span className="text-white text-xl font-medium">TaskFlow</span>
        </div>

        <div className="bg-[#1a1a35] border border-white/10 rounded-xl p-8 text-center space-y-4">
          {status === "pending" && (
            <>
              <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mx-auto" />
              <p className="text-white/60 text-sm">Verifying your email…</p>
            </>
          )}

          {status === "success" && (
            <>
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <h2 className="text-white text-lg font-medium">Email verified!</h2>
              <p className="text-white/60 text-sm">
                Your email address has been confirmed. You're all set.
              </p>
              <Button
                onClick={() => navigate("/")}
                className="bg-indigo-600 hover:bg-indigo-700 text-white w-full"
              >
                Go to app
              </Button>
            </>
          )}

          {status === "error" && (
            <>
              <XCircle className="w-10 h-10 text-red-400 mx-auto" />
              <h2 className="text-white text-lg font-medium">Verification failed</h2>
              <p className="text-white/60 text-sm">
                {message || "This link is invalid or has expired."} Verification links are valid for 24 hours.
              </p>
              <Button
                onClick={() => navigate("/")}
                variant="outline"
                className="border-white/20 text-white hover:bg-white/10 w-full"
              >
                Back to app
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
