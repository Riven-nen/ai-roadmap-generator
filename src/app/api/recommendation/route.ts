import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { skills, targetCareer, missingRequirement, weakCourses } = await req.json();

    if (!Array.isArray(skills) || skills.length === 0) {
      return NextResponse.json(
        { error: "Not enough graded subjects to generate advice." },
        { status: 400 }
      );
    }

    const scoredSkills = skills.filter(
      (skill: unknown): skill is { name: string; progress: number } =>
        typeof skill === "object" &&
        skill !== null &&
        typeof (skill as { name?: unknown }).name === "string" &&
        typeof (skill as { progress?: unknown }).progress === "number" &&
        (skill as { progress: number }).progress > 0
    );

    if (scoredSkills.length === 0) {
      return NextResponse.json(
        { error: "Not enough graded subjects to generate advice." },
        { status: 400 }
      );
    }

    if (typeof targetCareer !== "string" || targetCareer.trim() === "") {
      return NextResponse.json(
        { error: "A target career is required." },
        { status: 400 }
      );
    }

    const careerName = targetCareer.trim();
    const weakList =
      Array.isArray(weakCourses) && weakCourses.length > 0
        ? weakCourses.join(", ")
        : "";
    const weakLine = weakList || "No failed or weak courses are recorded.";

    const prompt = `You are a strict but encouraging academic advisor.

    Student Data:
    - Current Domain Scores: ${JSON.stringify(scoredSkills)}
    - Courses they struggled with: ${weakLine}
    - Target Career: ${careerName}
    - Missing Requirement: ${missingRequirement || "None"}

    Task: Write a highly specific, 3-sentence academic advice.
    Sentence 1: Mention their target career and acknowledge their current strengths.
    Sentence 2: If weak courses are listed, reference one and explain how it creates a gap. If none are listed, use the missing requirement or the lowest-scoring domain instead. Do not invent a course or a struggle.
    Sentence 3: Give a concrete action plan (e.g., retake a course, take a specific elective, or build a project) to close the gap.`;

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "The AI service is not configured." },
        { status: 503 }
      );
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        messages: [
          { 
            role: "system", 
            content: "You are a direct, helpful academic advisor. Do not include your reasoning. Only provide the final 3 sentences." 
          },
          { role: "user", content: prompt }
        ],
        temperature: 0.6,
        reasoning_effort: "low",
        max_tokens: 700, 
      }),
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "The AI service could not generate advice. Try again." },
        { status: 502 }
      );
    }

    const data = await response.json();
    
    let aiText = data?.choices?.[0]?.message?.content;
    
    if (!aiText || aiText.trim() === "") {
        aiText = weakList
          ? `You are working toward becoming a ${careerName}. Your recorded work in ${weakList} shows where the gap is. Focus on ${missingRequirement || "that subject"} and build a project or take the relevant elective to close the gap.`
          : `You are working toward becoming a ${careerName}. Your domain profile shows the skills you still need to strengthen. Focus on ${missingRequirement || "your lowest-scoring domain"} and build a project or take the relevant elective to close the gap.`;
    }

    return NextResponse.json({ recommendation: aiText });
    
  } catch {
    return NextResponse.json({ recommendation: "Focus on improving your weak domains to stay on track for graduation." });
  }
}