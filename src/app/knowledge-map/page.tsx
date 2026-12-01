import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CurriculumEdge, CurriculumProgress, CurriculumTopic } from "@/lib/curriculum";
import KnowledgeMapClient from "./KnowledgeMapClient";

export default async function KnowledgeMapPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [topicsResult, edgesResult, progressResult] = await Promise.all([
    supabase
      .from("curriculum_topics")
      .select("id, title, description, level, course_id, sort_order, course:courses(code, title)")
      .order("level")
      .order("sort_order"),
    supabase.from("curriculum_edges").select("id, source_topic_id, target_topic_id"),
    supabase
      .from("curriculum_progress")
      .select("topic_id, status")
      .eq("user_id", user.id),
  ]);

  const topics = (topicsResult.data ?? []) as unknown as CurriculumTopic[];
  const edges = (edgesResult.data ?? []) as CurriculumEdge[];
  const progress = (progressResult.data ?? []) as CurriculumProgress[];

  return (
    <KnowledgeMapClient
      userId={user.id}
      topics={topics}
      edges={edges}
      progress={progress}
    />
  );
}
