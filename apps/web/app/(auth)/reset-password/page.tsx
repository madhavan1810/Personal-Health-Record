"use client";

import React, { useState, Suspense } from "react";
import { trpc } from "@/lib/trpc/client";
import { AlertCircle, CheckCircle2, Lock, ShieldCheck, Loader2, Eye, EyeOff } from "lucide-react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { cn } from "@/lib/utils";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  
  const token = searchParams?.get("token");
  const email = searchParams?.get("email");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const confirmMutation = trpc.auth.confirmPasswordReset.useMutation({
    onSuccess: () => {
      setSuccess(true);
      setTimeout(() => {
        router.push("/login");
      }, 3000);
    },
    onError: (err) => {
      setError(err.message);
    }
  });

  if (!token || !email) {
    return (
      <div className="alert alert-error mb-4">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>Invalid reset link. Missing token or email.</span>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }

    confirmMutation.mutate({
      email,
      token,
      newPassword,
    });
  };

  if (success) {
    return (
      <div className="alert alert-success mb-4 animate-fade-in">
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
        <span>Password reset successfully. Redirecting to login...</span>
      </div>
    );
  }

  return (
    <>
      {error && (
        <div className="alert alert-error mb-4 animate-fade-in">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="form-field">
          <label className="label" htmlFor="newPassword">New Password</label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
            <input
              id="newPassword"
              type={showPassword ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="input pl-10 pr-10"
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground transition-colors"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="form-field">
          <label className="label" htmlFor="confirmPassword">Confirm New Password</label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
            <input
              id="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className="input pl-10 pr-10"
              placeholder="••••••••"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={confirmMutation.isPending}
          className="btn btn-primary w-full btn-lg mt-2"
        >
          {confirmMutation.isPending ? "Resetting..." : "Reset Password"}
        </button>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-surface shadow-neu-out mb-4">
            <ShieldCheck className="w-8 h-8 text-accent" />
          </div>
          <h1 className="text-3xl font-black text-foreground tracking-tight">CHR System</h1>
          <p className="text-sm text-muted mt-1 font-medium">Clinical Health Records</p>
        </div>

        {/* Card */}
        <div className="card">
          <h2 className="text-xl font-bold text-foreground mb-1">Create New Password</h2>
          <p className="text-sm text-muted mb-6">Enter your new password below.</p>

          <Suspense fallback={<div className="flex justify-center p-4"><Loader2 className="w-6 h-6 animate-spin text-accent" /></div>}>
            <ResetPasswordForm />
          </Suspense>

          <div className="text-center mt-6">
            <Link href="/login" className="text-sm font-medium text-accent hover:underline">
              Back to Login
            </Link>
          </div>
        </div>

        <p className="text-center text-xs text-muted mt-6">
          Protected under HIPAA. Unauthorised access is a federal offence.
        </p>
      </div>
    </div>
  );
}
