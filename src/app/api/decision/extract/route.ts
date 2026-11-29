import { NextRequest } from "next/server";
import {
  getGeminiClient,
  FALLBACK_GEMINI_MODELS,
  getErrorStatus,
  isTransientGeminiError,
} from "@/lib/gemini";
import { Criterion, DecisionOption, ScoreEvidence } from "@/types/decision";

const MAX_ATTEMPTS_PER_MODEL = 2;
const BASE_BACKOFF_MS = 300;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const COLOR_PALETTE = [
  "#6366f1", // Indigo
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#f43f5e", // Rose
  "#06b6d4", // Cyan
  "#a855f7", // Purple
];

interface RawCriterionInput {
  name: string;
  weight?: number;
  direction?: "maximize" | "minimize";
  description?: string;
  gate?: number;
}

interface RawOptionInput {
  name: string;
  description?: string;
  color?: string;
  scores?: Record<string, number | null>;
  scoreEvidence?: Record<string, { note?: string; confidence?: "low" | "medium" | "high" }>;
}

interface RawExtractedMatrix {
  title?: string;
  description?: string;
  criteria?: RawCriterionInput[];
  options?: RawOptionInput[];
}

function cleanJsonString(raw: string): string {
  let cleaned = raw.trim();
  // Strip markdown code fences if present (```json ... ``` or ``` ...)
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }
  return cleaned.trim();
}

function normalizeMatrixData(
  parsed: RawExtractedMatrix,
  digestTitle?: string
): {
  title: string;
  description: string;
  criteria: Criterion[];
  options: DecisionOption[];
} {
  const timestamp = Date.now();
  const rawCriteria: RawCriterionInput[] =
    Array.isArray(parsed.criteria) && parsed.criteria.length > 0
      ? parsed.criteria
      : [
          { name: "Strategic Impact", weight: 9, direction: "maximize" },
          { name: "Execution Speed", weight: 8, direction: "maximize" },
          { name: "Capital Cost", weight: 6, direction: "minimize" },
          { name: "Risk & Complexity", weight: 7, direction: "minimize" },
        ];

  // Build clean criteria with unique IDs
  const criteria: Criterion[] = rawCriteria.slice(0, 8).map((c, idx) => {
    const rawWeight = typeof c.weight === "number" ? Math.round(c.weight) : 7;
    const weight = Math.max(1, Math.min(10, rawWeight));
    return {
      id: `c-${timestamp}-${idx + 1}`,
      name: (c.name || `Criterion ${idx + 1}`).trim(),
      weight,
      direction: c.direction === "minimize" ? "minimize" : "maximize",
      description: c.description?.trim(),
      gate: typeof c.gate === "number" ? Math.max(1, Math.min(10, Math.round(c.gate))) : undefined,
    };
  });

  const rawOptions: RawOptionInput[] =
    Array.isArray(parsed.options) && parsed.options.length > 0
      ? parsed.options
      : [
          { name: "Alternative Alpha", description: "First viable candidate strategy" },
          { name: "Alternative Beta", description: "Second viable candidate strategy" },
        ];

  // Build normalized options with scores matched to criteria IDs
  const options: DecisionOption[] = rawOptions.slice(0, 6).map((opt, optIdx) => {
    const optionId = `opt-${timestamp}-${optIdx + 1}`;
    const scores: Record<string, number | null> = {};
    const scoreEvidence: Record<string, ScoreEvidence> = {};

    const rawScores = opt.scores || {};
    const rawEvidence = opt.scoreEvidence || {};

    criteria.forEach((crit, critIdx) => {
      // Find score by exact name, lowercased name, or criterion id
      let matchedScore: number | null = null;
      let matchedEvidence: ScoreEvidence | undefined = undefined;

      // 1. Direct match by criterion name
      if (typeof rawScores[crit.name] === "number") {
        matchedScore = rawScores[crit.name];
      } else {
        // 2. Case-insensitive lookup
        const lowerCritName = crit.name.toLowerCase();
        const scoreKey = Object.keys(rawScores).find(
          (k) => k.toLowerCase() === lowerCritName || k.toLowerCase().includes(lowerCritName)
        );
        if (scoreKey && typeof rawScores[scoreKey] === "number") {
          matchedScore = rawScores[scoreKey];
        }
      }

      // 3. Fallback: if rawScores contains numeric keys or index-based matching
      if (matchedScore === null) {
        const indexKey = String(critIdx);
        if (typeof rawScores[indexKey] === "number") {
          matchedScore = rawScores[indexKey];
        }
      }

      // Default score if none found or invalid
      if (matchedScore === null || isNaN(matchedScore)) {
        matchedScore = 6; // sensible neutral score
      } else {
        matchedScore = Math.max(1, Math.min(10, Math.round(matchedScore)));
      }

      scores[crit.id] = matchedScore;

      // Match evidence
      if (rawEvidence[crit.name]) {
        matchedEvidence = rawEvidence[crit.name];
      } else {
        const lowerCritName = crit.name.toLowerCase();
        const evKey = Object.keys(rawEvidence).find(
          (k) => k.toLowerCase() === lowerCritName || k.toLowerCase().includes(lowerCritName)
        );
        if (evKey && rawEvidence[evKey]) {
          matchedEvidence = rawEvidence[evKey];
        }
      }

      if (matchedEvidence) {
        scoreEvidence[crit.id] = {
          note: matchedEvidence.note?.trim(),
          confidence:
            matchedEvidence.confidence === "low" ||
            matchedEvidence.confidence === "medium" ||
            matchedEvidence.confidence === "high"
              ? matchedEvidence.confidence
              : "medium",
        };
      }
    });

    return {
      id: optionId,
      name: (opt.name || `Option ${optIdx + 1}`).trim(),
      description: opt.description?.trim(),
      color: opt.color || COLOR_PALETTE[optIdx % COLOR_PALETTE.length],
      scores,
      scoreEvidence: Object.keys(scoreEvidence).length > 0 ? scoreEvidence : undefined,
    };
  });

  return {
    title: (parsed.title || (digestTitle ? `Decision: ${digestTitle}` : "Strategic Decision Matrix")).trim(),
    description: (
      parsed.description ||
      (digestTitle ? `Derived trade-off analysis from "${digestTitle}".` : "Multi-criteria trade-off evaluation.")
    ).trim(),
    criteria,
    options,
  };
}

export async function POST(req: NextRequest) {
  try {
    const { text, title, url, digestId } = await req.json();

    if (!text || typeof text !== "string" || text.trim().length < 30) {
      return new Response(
        JSON.stringify({ error: "Sufficient briefing text content is required to extract a decision matrix." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error: "GEMINI_API_KEY is not configured. Please add your key to .env.local to enable matrix extraction.",
        }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    const prompt = `You are the executive strategic analyst and Multi-Criteria Decision Analysis (MCDA) engine for Decilume OS.
Analyze the following executive briefing / text to formulate a structured, quantitative decision matrix.

Document Title: ${title || "Strategic Briefing"}
Source URL: ${url || "Direct Input"}

Briefing Content:
"""
${text.slice(0, 30000)}
"""

Your task:
1. Identify the central dilemma, trade-off, architectural choice, or strategic decision discussed or implied in this text.
2. Define 4 to 6 distinct evaluation criteria (e.g. "Latency & Throughput", "Engineering Complexity", "Capital & Operating Cost", "Resilience & Security", "Time-to-Market").
   - Assign each criterion a weight from 1 to 10 (10 being the most critical).
   - Specify "direction": "maximize" (higher raw score is better) or "minimize" (lower cost or risk is better).
   - Provide a concise description of what the criterion measures.
3. Identify 2 to 4 distinct options or candidate solutions compared or relevant to this decision (e.g. Option Alpha vs Option Beta vs Option Gamma).
4. For each option, evaluate and score it against EVERY criterion on an integer scale from 1 to 10 (1 = poor/unfavorable, 10 = exceptional/favorable). Include a 1-sentence evidence note and confidence level ("low" | "medium" | "high").
5. Return ONLY a valid JSON object with NO preamble, NO postscript, and NO markdown code formatting. Adhere strictly to this schema:

{
  "title": "Clear concise decision title",
  "description": "1-2 sentence context of the dilemma and objective",
  "criteria": [
    {
      "name": "Criterion Name",
      "weight": 8,
      "direction": "maximize",
      "description": "Short explanation"
    }
  ],
  "options": [
    {
      "name": "Option Name",
      "description": "Short summary",
      "scores": {
        "Criterion Name": 8
      },
      "scoreEvidence": {
        "Criterion Name": {
          "note": "Rationale based on text",
          "confidence": "high"
        }
      }
    }
  ]
}`;

    const genAI = getGeminiClient();

    let rawResponseText = "";
    let successfulModel = "";
    let lastError: unknown = null;
    let sawOnlyTransientErrors = true;

    outer: for (const modelName of FALLBACK_GEMINI_MODELS) {
      const model = genAI.getGenerativeModel({ model: modelName });
      for (let attempt = 0; attempt < MAX_ATTEMPTS_PER_MODEL; attempt++) {
        try {
          const result = await model.generateContent(prompt);
          rawResponseText = result.response.text();
          successfulModel = modelName;
          break outer;
        } catch (err) {
          lastError = err;
          const transient = isTransientGeminiError(err);
          console.warn(
            `[Decilume OS Decision Extract] Model ${modelName} unavailable (${getErrorStatus(err) ?? "unknown"}). Attempting fallback...`
          );
          if (!transient) {
            if (getErrorStatus(err) !== 404) sawOnlyTransientErrors = false;
            break;
          }
          if (attempt < MAX_ATTEMPTS_PER_MODEL - 1) {
            await sleep(BASE_BACKOFF_MS * 2 ** attempt + Math.random() * 250);
          }
        }
      }
    }

    if (!rawResponseText) {
      if (sawOnlyTransientErrors) {
        return new Response(
          JSON.stringify({
            error: "Gemini is experiencing high demand right now. Please wait a few seconds and try again.",
          }),
          { status: 503, headers: { "Content-Type": "application/json", "Retry-After": "10" } }
        );
      }
      throw lastError instanceof Error ? lastError : new Error("All candidate Gemini models were unavailable.");
    }

    const cleanedJson = cleanJsonString(rawResponseText);
    let parsedData: RawExtractedMatrix;
    try {
      parsedData = JSON.parse(cleanedJson);
    } catch (parseErr) {
      console.error("JSON parse error from Gemini output:", parseErr, "\nRaw output:", rawResponseText);
      return new Response(
        JSON.stringify({
          error: "Failed to parse structured decision matrix from Gemini. Please try again.",
        }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      );
    }

    const normalizedMatrix = normalizeMatrixData(parsedData, title);

    return new Response(
      JSON.stringify({
        success: true,
        matrix: normalizedMatrix,
        model: successfulModel,
        digestId,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Decilume-Model": successfulModel,
        },
      }
    );
  } catch (error: any) {
    console.error("Decision extraction error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Failed to extract decision matrix." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
