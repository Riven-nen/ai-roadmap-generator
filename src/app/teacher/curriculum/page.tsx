import { redirect } from "next/navigation";
import CurriculumEditor from "@/components/CurriculumEditor";
import { loadCurriculumEditorData } from "@/lib/curriculumData";
import { createClient } from "@/lib/supabase/server";

export default async function TeacherCurriculumPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role === "admin") redirect("/admin");
  if (profile?.role !== "professor") redirect("/");

  const data = await loadCurriculumEditorData(supabase);

  return <CurriculumEditor backHref="/teacher" {...data} />;
}
