"use client";

import React, { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { AlertCircle, CheckCircle2, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  
  const resetMutation = trpc.auth.requestPasswordReset.useMutation({
    onSuccess: () => {
      setSubmitted(true);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    resetMutation.mutate({ email });
  };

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
          <h2 className="text-xl font-bold text-foreground mb-1">Reset Password</h2>
          <p className="text-sm text-muted mb-6">Enter your email to receive a reset link.</p>

          {submitted ? (
            <div className="alert alert-success mb-4 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>If an account with that email exists, we have sent a password reset link. Please check your inbox.</span>
            </div>
          ) : (
            <>
              {resetMutation.isError && (
                <div className="alert alert-error mb-4 animate-fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{resetMutation.error.message}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="form-field">
                  <label className="label" htmlFor="email">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@clinic.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="input pl-10"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={resetMutation.isPending}
                  className="btn btn-primary w-full btn-lg mt-2"
                >
                  {resetMutation.isPending ? "Sending..." : "Send Reset Link"}
                </button>
              </form>
            </>
          )}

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
