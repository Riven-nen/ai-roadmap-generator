import { notFound, redirect } from "next/navigation";
import BackButton from "@/components/BackButton";
import { createClient } from "@/lib/supabase/server";
import { loadAdviseeOverview } from "@/lib/advisee";
import styles from "@/app/admin/admin.module.css";
import sectionStyles from "@/app/admin/sections/sections.module.css";
import studentsStyles from "../students.module.css";
import detailStyles from "./detail.module.css";

type HistoryRow = {
  id: string;
  title: string;
  source: "course_topic" | "curriculum_topic";
  course_code: string | null;
  academic_period: string;
  completed_at: string;
};

export default async function TeacherStudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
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

  const overview = await loadAdviseeOverview(supabase, user.id);
  const student = overview.students.find((item) => item.id === id);
  if (!student) notFound();

  const { data: historyData } = await supabase
    .from("learning_history")
    .select("id, title, source, course_code, academic_period, completed_at")
    .eq("user_id", id)
    .order("completed_at", { ascending: false })
    .limit(100);

  const history = (historyData ?? []) as HistoryRow[];

  return (
    <div className={styles.container}>
      <div>
        <BackButton fallbackHref="/teacher/students" className={styles.backLink} />
        <div className={styles.header}>
          <div>
            <h1 className={styles.title}>{student.fullName}</h1>
            <p className={styles.subtitle}>
              {student.email}
              {student.program ? ` · ${student.program}` : ""}
              {student.profileSection ? ` · Section ${student.profileSection}` : ""}
            </p>
          </div>
          <div className={sectionStyles.headerMeta}>
            {student.sectionCodes.map((code) => (
              <span key={code} className={sectionStyles.badge}>
                {code}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className={`${sectionStyles.statGrid} ${studentsStyles.statGrid4}`}>
        <div className={sectionStyles.stat}>
          <p className={sectionStyles.statLabel}>Subject progress</p>
          <p className={sectionStyles.statValue}>{student.progressPercent}%</p>
        </div>
        <div className={sectionStyles.stat}>
          <p className={sectionStyles.statLabel}>Coverage tier</p>
          <p className={sectionStyles.statValue}>{student.tier.shortLabel}</p>
        </div>
        <div className={sectionStyles.stat}>
          <p className={sectionStyles.statLabel}>Curriculum coverage</p>
          <p className={sectionStyles.statValue}>{student.curriculumPercent}%</p>
        </div>
        <div className={sectionStyles.stat}>
          <p className={sectionStyles.statLabel}>Topics completed</p>
          <p className={sectionStyles.statValue}>
            {student.completedTopics}/{student.totalTopics}
          </p>
        </div>
      </div>

      <section className={sectionStyles.card}>
        <div>
          <h2 className={sectionStyles.cardTitle}>Subject progress</h2>
          <p className={sectionStyles.cardHint}>
            Progress is based on completed topics in each enrolled subject.
          </p>
        </div>
        <div className={detailStyles.courseGrid}>
          {student.courses.map((course) => (
            <article key={`${course.courseId}-${course.sectionId}`} className={detailStyles.courseCard}>
              <div className={detailStyles.courseTop}>
                <div>
                  <h3>{course.code}</h3>
                  <p>{course.title}</p>
                </div>
                <span className={detailStyles.grade}>
                  {course.grade ?? "No grade"}
                </span>
              </div>
              <div className={detailStyles.meta}>
                {course.sectionCode} · {course.academicYear} · {course.term}
              </div>
              <div className={detailStyles.progressTop}>
                <strong>{course.progressPercent}%</strong>
                <span>{course.completedTopics}/{course.totalTopics} topics</span>
              </div>
              <div className={detailStyles.track}>
                <span style={{ width: `${course.progressPercent}%` }} />
              </div>
              <div className={detailStyles.statusRow}>
                <span>{course.status ?? "in progress"}</span>
                <span>{course.grade ? `Grade ${course.grade}` : "Not graded"}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={sectionStyles.card}>
        <div>
          <h2 className={sectionStyles.cardTitle}>Learning history</h2>
          <p className={sectionStyles.cardHint}>
            Completed subject and curriculum topics for this advisee.
          </p>
        </div>
        {history.length === 0 ? (
          <p className={sectionStyles.empty}>No completion records yet.</p>
        ) : (
          <div className={detailStyles.timeline}>
            {history.map((entry) => (
              <div key={entry.id} className={detailStyles.timelineItem}>
                <span
                  className={
                    entry.source === "curriculum_topic"
                      ? detailStyles.sourceCurriculum
                      : detailStyles.sourceCourse
                  }
                >
                  {entry.source === "curriculum_topic" ? "Curriculum" : "Subject"}
                </span>
                <div className={detailStyles.timelineBody}>
                  <strong>{entry.title}</strong>
                  <small>
                    {entry.course_code ? `${entry.course_code} · ` : ""}
                    {entry.academic_period}
                  </small>
                </div>
                <time dateTime={entry.completed_at}>
                  {new Date(entry.completed_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </time>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
