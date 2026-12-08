"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Enrollment } from "@/types";
import { gradeToScore } from "@/lib/grading";

type CareerPath = {
  title: string;
  career_requirements: { domain: string; required_score: number }[];
};

export default function AiRecommendation({ 
  enrollments, 
  careerPaths 
}: { 
  enrollments: Enrollment[]; 
  careerPaths: CareerPath[];
}) {
  const [recommendation, setRecommendation] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { currentSkills, hasDomainData } = useMemo(() => {
    const domainScores: Record<string, { total: number; count: number }> = {};

    enrollments.forEach((enrollment) => {
      const category = enrollment.course?.category;
      if (!category || !enrollment.grade) return;

      if (!domainScores[category]) domainScores[category] = { total: 0, count: 0 };
      domainScores[category].total += gradeToScore(enrollment.grade);
      domainScores[category].count += 1;
    });

    const skills: Record<string, number> = {};
    Object.keys(domainScores).forEach((category) => {
      skills[category] = Math.round(
        domainScores[category].total / domainScores[category].count
      );
    });

    return {
      currentSkills: skills,
      hasDomainData:
        Object.values(skills).some((score) => score > 0) &&
        careerPaths.some((career) => career.career_requirements.length > 0),
    };
  }, [careerPaths, enrollments]);

  async function getAiAdvice() {
    if (!hasDomainData) {
      setRecommendation(
        "Your domain profile is still empty. Complete a subject and receive a grade before using the advisor."
      );
      return;
    }

    setLoading(true);

    // 1. Compare against the Career Matrix
    let bestCareer = "";
    let lowestGap = 999;
    let missingRequirement = "";

    careerPaths.forEach(career => {
        let totalGap = 0;
        let biggestMissing = "";

        career.career_requirements.forEach(req => {
            const studentScore = currentSkills[req.domain] || 0;
            const gap = Math.max(0, req.required_score - studentScore);
            totalGap += gap;
            
            if (gap > 0 && (biggestMissing === "" || gap > (req.required_score - (currentSkills[req.domain] || 0)))) {
                biggestMissing = `${req.domain} (Needs ${req.required_score}%, has ${studentScore}%)`;
            }
        });

        if (totalGap < lowestGap) {
            lowestGap = totalGap;
            bestCareer = career.title;
            missingRequirement = biggestMissing;
        }
    });

    // 2. Send to AI
    try {
        const res = await fetch("/api/recommendation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            skills: Object.keys(currentSkills).map(name => ({ name, progress: currentSkills[name] })),
            targetCareer: bestCareer,
            missingRequirement: missingRequirement,
            weakCourses: enrollments
              .filter(e => e.grade === "5.0" || e.grade === "INC" || e.grade === "3.0")
              .map(e => e.course?.title)
          }),
        });
        
        const data = await res.json();
        
        if (data.recommendation) {
            setRecommendation(data.recommendation);
        } else {
            throw new Error("No recommendation string found in data");
        }

    } catch (error) {
        console.error("FRONTEND ERROR:", error);
        setRecommendation("Failed to generate recommendation. Please try again.");
    } finally {        setLoading(false);
    }
  }

  return (
    <div style={{ textAlign: "center", padding: "20px 0", minHeight: "200px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
      
      {!recommendation && !loading && !hasDomainData && (
        <div>
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginBottom: 12, lineHeight: 1.6 }}>
                There is not enough data yet. Your domain profile needs at least one graded subject before the advisor can compare you with a career path.
            </p>
            <Link href="/roadmap" style={{ color: "var(--accent-strong)", fontSize: "0.8rem", fontWeight: 600 }}>
                Open My Subjects
            </Link>
        </div>
      )}

      {!recommendation && !loading && hasDomainData && (
        <div>
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginBottom: 16 }}>
                Click below to run your domain proficiency against the BSIT Career Matrix.
            </p>
            <button onClick={getAiAdvice} style={{ background: "var(--accent)", color: "var(--accent-contrast)", padding: "10px 20px", borderRadius: 8, border: "none", cursor: "pointer", width: "100%", fontWeight: 600 }}>
                Analyze My Career Path
            </button>
        </div>
      )}
      
      {loading && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
            <div style={{ width: "32px", height: "32px", border: "3px solid var(--border-color)", borderTopColor: "var(--accent)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", animation: "pulse 1.5s ease-in-out infinite" }}>
                Analyzing domain proficiency...
            </p>
            <style>{`
                @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
                @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
            `}</style>
        </div>
      )}
      
      {recommendation && !loading && (
        <div style={{ background: "var(--bg-card)", padding: 16, borderRadius: 12, border: "1px solid var(--border-color)", textAlign: "left", fontSize: "0.9rem", lineHeight: 1.6 }}>
          <p>{recommendation}</p>
          <button onClick={() => setRecommendation(null)} style={{ marginTop: 12, background: "transparent", color: "var(--accent-strong)", border: "none", cursor: "pointer", fontSize: "0.8rem", fontWeight: 600 }}>
            Ask Again
          </button>
        </div>
      )}

    </div>
  );
}