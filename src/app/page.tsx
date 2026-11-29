"use client";

import { useAppStore } from "@/lib/store";
import { UrlInputBar } from "@/components/digest/UrlInputBar";
import { DigestCard } from "@/components/digest/DigestCard";
import { DigestHistory } from "@/components/digest/DigestHistory";
import { CriteriaEditor } from "@/components/decision/CriteriaEditor";
import { OptionScoreSlider } from "@/components/decision/OptionScoreSlider";
import { DecisionRadarChart } from "@/components/decision/DecisionRadarChart";
import { WinnerBanner } from "@/components/decision/WinnerBanner";
import { Sparkles, Compass, Plus, Sliders, Trash2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardPage() {
  const {
    activeTab,
    setActiveTab,
    digests,
    activeDigestId,
    setActiveDigestId,
    sessions,
    activeSessionId,
    setActiveSessionId,
    createSession,
    updateSessionTitle,
    removeSession,
  } = useAppStore();

  const activeDigest =
    digests.find((d) => d.id === activeDigestId) || digests[0] || null;

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) || sessions[0] || null;

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Tab 1: Digest Engine */}
      {activeTab === "digest" && (
        <section className="space-y-6">
          <div className="border-b border-border pb-4">
            <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              <span>Digest Engine</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              Automated article ingestion & high-density executive briefings via Google Gemini 3.8 Flash.
            </p>
          </div>

          <UrlInputBar />

          {activeDigest ? (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground uppercase tracking-wider font-mono">
                  Latest Executive Synthesis
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Saved to local state
                </span>
              </div>
              <DigestCard digest={activeDigest} />
            </div>
          ) : (
            <div className="text-center py-12 border border-dashed border-border rounded-xl p-6 bg-card/20">
              <p className="text-xs text-muted-foreground">
                Enter an article URL or paste text above to generate your first briefing.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Decision Lab */}
      {activeTab === "decision" && activeSession && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-indigo-400" />
                <input
                  type="text"
                  value={activeSession.title}
                  onChange={(e) =>
                    updateSessionTitle(activeSession.id, e.target.value, activeSession.description)
                  }
                  className="text-xl font-bold tracking-tight text-foreground bg-transparent focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={activeSession.description || ""}
                placeholder="Add session description..."
                onChange={(e) =>
                  updateSessionTitle(activeSession.id, activeSession.title, e.target.value)
                }
                className="text-xs text-muted-foreground bg-transparent focus:outline-none w-full mt-1"
              />
            </div>

            <div className="flex items-center gap-2">
              {sessions.length > 1 && (
                <select
                  value={activeSession.id}
                  onChange={(e) => setActiveSessionId(e.target.value)}
                  className="bg-card border border-border text-xs rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => createSession("New Decision Matrix")}
                className="gap-1.5 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Session</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (
                    confirm(
                      `Are you sure you want to delete "${activeSession.title}"? This cannot be undone.`
                    )
                  ) {
                    removeSession(activeSession.id);
                  }
                }}
                className="gap-1.5 text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 hover:border-rose-500/30"
                title="Delete this decision matrix"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Delete</span>
              </Button>
            </div>
          </div>

          {/* Linked Source Attribution Banner */}
          {activeSession.sourceDigestId && (
            <div className="flex items-center justify-between p-3 px-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-xs">
              <div className="flex items-center gap-2 text-indigo-300">
                <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
                <span>
                  Sourced from Executive Briefing:{" "}
                  <strong className="text-foreground">
                    {activeSession.sourceTitle || "Briefing Document"}
                  </strong>
                </span>
              </div>
              <button
                onClick={() => {
                  if (activeSession.sourceDigestId) {
                    setActiveDigestId(activeSession.sourceDigestId);
                    setActiveTab("digest");
                  }
                }}
                className="flex items-center gap-1 font-mono text-[11px] text-indigo-400 hover:text-indigo-200 underline decoration-indigo-400/40 hover:decoration-indigo-200 transition-colors shrink-0 ml-3"
              >
                <span>View Source Briefing</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Winner Banner & Recommendation */}
          <WinnerBanner session={activeSession} />

          {/* Visualization & Matrix Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-6">
              <CriteriaEditor session={activeSession} />
            </div>

            <div className="lg:col-span-7 space-y-6">
              <DecisionRadarChart session={activeSession} />
              <OptionScoreSlider session={activeSession} />
            </div>
          </div>
        </section>
      )}

      {/* Tab 2 Empty State: When no decision sessions exist */}
      {activeTab === "decision" && !activeSession && (
        <section className="space-y-6">
          <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-border rounded-2xl p-8 bg-card/20 space-y-4">
            <div className="w-12 h-12 rounded-xl bg-muted/60 flex items-center justify-center text-muted-foreground">
              <Compass className="w-6 h-6 text-indigo-400" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-1">
                No Decision Matrices Available
              </h4>
              <p className="text-xs text-muted-foreground max-w-sm">
                Create a new matrix to begin multi-criteria quantitative evaluation and radar
                trade-off analysis.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => createSession("New Decision Matrix")}
              className="gap-1.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Decision Matrix</span>
            </Button>
          </div>
        </section>
      )}

      {/* Tab 3: History & Archive */}
      {activeTab === "history" && (
        <section className="space-y-6">
          <div className="border-b border-border pb-4">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Briefing Archives
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              Locally persisted historical executive digests and notes.
            </p>
          </div>
          <DigestHistory />
        </section>
      )}
    </div>
  );
}

