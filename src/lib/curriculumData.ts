import type { SupabaseClient } from "@supabase/supabase-js";
import type { CurriculumEdge, CurriculumTopic } from "@/lib/curriculum";

export type CurriculumCourseOption = {
  id: string;
  code: string;
  title: string;
};

export async function loadCurriculumEditorData(supabase: SupabaseClient) {
  const [topicsResult, edgesResult, coursesResult] = await Promise.all([
    supabase
      .from("curriculum_topics")
      .select("id, title, description, level, course_id, sort_order")
      .order("level")
      .order("sort_order"),
    supabase.from("curriculum_edges").select("id, source_topic_id, target_topic_id"),
    supabase.from("courses").select("id, code, title").order("code"),
  ]);

  return {
    topics: (topicsResult.data ?? []) as CurriculumTopic[],
    edges: (edgesResult.data ?? []) as CurriculumEdge[],
    courses: (coursesResult.data ?? []) as CurriculumCourseOption[],
  };
}
