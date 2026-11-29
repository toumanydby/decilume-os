"use client";

import { useState, useEffect } from "react";
import { DigestItem } from "@/types/digest";
import { Criterion, DecisionOption } from "@/types/decision";
import { useAppStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Compass,
  Sparkles,
  Loader2,
  X,
  AlertTriangle,
  ArrowRight,
  Sliders,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Info,
} from "lucide-react";

interface ExtractedMatrixData {
  title: string;
  description: string;
  criteria: Criterion[];
  options: DecisionOption[];
}

interface ExtractDecisionModalProps {
  digest: DigestItem;
  isOpen: boolean;
  onClose: () => void;
}

export function ExtractDecisionModal({ digest, isOpen, onClose }: ExtractDecisionModalProps) {
  const createSessionFromDigest = useAppStore((s) => s.createSessionFromDigest);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matrixData, setMatrixData] = useState<ExtractedMatrixData | null>(null);
  const [activeStep, setActiveStep] = useState<number>(0);

  // Dynamic progress messages during extraction
  useEffect(() => {
    if (!loading) return;
    const intervals = [
      setTimeout(() => setActiveStep(1), 1800),
      setTimeout(() => setActiveStep(2), 3600),
      setTimeout(() => setActiveStep(3), 5400),
    ];
    return () => intervals.forEach(clearTimeout);
  }, [loading]);

  // Trigger extraction when modal opens if not already loaded
  useEffect(() => {
    if (isOpen && !matrixData && !loading && !error) {
      handleExtract();
    }
  }, [isOpen]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && !loading) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  const handleExtract = async () => {
    setLoading(true);
    setError(null);
    setActiveStep(0);

    try {
      // Prefer sending summary + rawContent preview for optimal context density
      const textToAnalyze = digest.summary
        ? `${digest.summary}\n\n---\nSource Excerpt:\n${digest.rawContent.slice(0, 10000)}`
        : digest.rawContent;

      const res = await fetch("/api/decision/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: textToAnalyze,
          title: digest.title,
          url: digest.sourceUrl,
          digestId: digest.id,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to extract decision matrix.");
      }

      setMatrixData(data.matrix);
    } catch (err: any) {
      console.error("Extraction error:", err);
      setError(err.message || "An unexpected error occurred during matrix extraction.");
    } finally {
      setLoading(false);
    }
  };

  const handleLaunch = () => {
    if (!matrixData) return;
    createSessionFromDigest(digest.id, matrixData);
    onClose();
  };

  if (!isOpen) return null;

  const loadingSteps = [
    "Analyzing strategic thesis and implied trade-offs...",
    "Formulating weighted multi-criteria evaluation metrics...",
    "Scoring competing alternatives and synthesizing evidence...",
    "Finalizing quantitative trade-off framework...",
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-background/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Strip */}
        <div className="h-1.5 bg-gradient-to-r from-indigo-500 via-cyan-400 to-indigo-600 shrink-0" />

        {/* Modal Header */}
        <div className="flex items-start justify-between p-6 pb-4 border-b border-border/70 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                <Compass className="w-5 h-5" />
              </span>
              <h3 className="text-lg font-bold text-foreground tracking-tight">
                Digest → Decision Lab Bridge
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Synthesize a multi-criteria decision model directly from &ldquo;{digest.title}&rdquo;.
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 1. Loading State */}
          {loading && (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-6">
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center animate-pulse">
                  <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
                </div>
                <Sparkles className="w-4 h-4 text-cyan-400 absolute -top-1 -right-1 animate-bounce" />
              </div>

              <div className="space-y-2 max-w-md">
                <h4 className="text-sm font-semibold text-foreground">
                  Formulating Decision Matrix
                </h4>
                <p className="text-xs text-muted-foreground transition-all duration-300">
                  {loadingSteps[activeStep] || loadingSteps[0]}
                </p>
              </div>

              {/* Progress dots */}
              <div className="flex items-center gap-2">
                {loadingSteps.map((_, i) => (
                  <div
                    key={i}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      i <= activeStep
                        ? "w-6 bg-indigo-500"
                        : "w-1.5 bg-muted-foreground/30"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* 2. Error State */}
          {error && !loading && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 space-y-3">
              <div className="flex items-center gap-2.5 text-rose-400">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h4 className="text-sm font-semibold">Extraction Failed</h4>
              </div>
              <p className="text-xs text-rose-300/90 leading-relaxed">{error}</p>
              <div className="pt-2 flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleExtract}
                  className="bg-rose-500 text-white hover:bg-rose-600 text-xs"
                >
                  Retry Extraction
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onClose}
                  className="text-xs"
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {/* 3. Success Preview State */}
          {matrixData && !loading && (
            <div className="space-y-6">
              {/* Decision Meta Overview */}
              <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/5 space-y-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px] bg-indigo-500/10 text-indigo-300 border-indigo-500/30">
                    Decision Proposal
                  </Badge>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {matrixData.criteria.length} Criteria • {matrixData.options.length} Options
                  </span>
                </div>
                <h4 className="text-base font-bold text-foreground">
                  {matrixData.title}
                </h4>
                {matrixData.description && (
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {matrixData.description}
                  </p>
                )}
              </div>

              {/* Criteria Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground uppercase tracking-wider font-mono flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                    Weighted Criteria
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Scale 1–10
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {matrixData.criteria.map((crit) => (
                    <div
                      key={crit.id}
                      className="p-3 rounded-lg border border-border/70 bg-card/60 flex flex-col justify-between space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {crit.name}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {crit.direction === "minimize" ? (
                            <span className="flex items-center gap-0.5 text-[10px] text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded font-mono" title="Lower is better">
                              <TrendingDown className="w-3 h-3" />
                              Min
                            </span>
                          ) : (
                            <span className="flex items-center gap-0.5 text-[10px] text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded font-mono" title="Higher is better">
                              <TrendingUp className="w-3 h-3" />
                              Max
                            </span>
                          )}
                          <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0">
                            W:{crit.weight}
                          </Badge>
                        </div>
                      </div>
                      {crit.description && (
                        <p className="text-[11px] text-muted-foreground line-clamp-2">
                          {crit.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Options Section */}
              <div className="space-y-3">
                <span className="text-xs font-semibold text-foreground uppercase tracking-wider font-mono flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Candidate Strategies & Scores
                </span>

                <div className="space-y-2.5">
                  {matrixData.options.map((opt) => (
                    <div
                      key={opt.id}
                      className="p-3 rounded-lg border border-border/70 bg-card/60 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                            style={{ backgroundColor: opt.color || "#6366f1" }}
                          />
                          <span className="text-xs font-bold text-foreground">
                            {opt.name}
                          </span>
                        </div>
                      </div>
                      {opt.description && (
                        <p className="text-[11px] text-muted-foreground">
                          {opt.description}
                        </p>
                      )}

                      {/* Criteria Score Pills */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {matrixData.criteria.map((crit) => {
                          const score = opt.scores[crit.id] ?? 5;
                          return (
                            <span
                              key={crit.id}
                              className="text-[10px] font-mono bg-muted/40 border border-border/60 rounded px-2 py-0.5 text-muted-foreground flex items-center gap-1"
                            >
                              <span className="truncate max-w-[100px]">{crit.name}:</span>
                              <strong className="text-foreground">{score}</strong>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between p-4 px-6 border-t border-border/70 bg-muted/20 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={loading}
            className="text-xs"
          >
            Cancel
          </Button>

          {matrixData && !loading ? (
            <Button
              size="sm"
              onClick={handleLaunch}
              className="gap-2 text-xs bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shadow-indigo-600/30"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Launch in Decision Lab</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          ) : (
            <Button
              size="sm"
              disabled
              className="text-xs opacity-50"
            >
              Launch in Decision Lab
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
