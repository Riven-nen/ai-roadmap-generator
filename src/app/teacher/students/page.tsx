import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadAdviseeOverview } from "@/lib/advisee";
import styles from "@/app/admin/admin.module.css";
import sectionStyles from "@/app/admin/sections/sections.module.css";
import activityStyles from "@/app/teacher/activity/activity.module.css";
import AdviseeTable from "./AdviseeTable";
import studentsStyles from "./students.module.css";

export default async function TeacherStudentsPage() {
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

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>
            My <span className={styles.highlight}>Advisees</span>
          </h1>
          <p className={styles.subtitle}>
            Monitor topic progress, curriculum coverage, and activity for students in your
            assigned sections.
          </p>
        </div>
        <div className={sectionStyles.rowActions}>
          <Link href="/teacher/reports" className={sectionStyles.secondaryBtn}>
            Reports
          </Link>
          <Link href="/teacher" className={sectionStyles.secondaryBtn}>
            My Teaching
          </Link>
        </div>
      </div>

      {overview.sections.length === 0 ? (
        <div className={sectionStyles.card}>
          <h2 className={sectionStyles.cardTitle}>No sections assigned yet</h2>
          <p className={sectionStyles.cardHint}>
            An administrator needs to assign you to a section before advisee monitoring becomes
            available.
          </p>
        </div>
      ) : (
        <>
          <div className={`${sectionStyles.statGrid} ${studentsStyles.statGrid4}`}>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Students</p>
              <p className={sectionStyles.statValue}>{overview.summary.studentCount}</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Average progress</p>
              <p className={sectionStyles.statValue}>{overview.summary.averageProgress}%</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>At risk</p>
              <p className={sectionStyles.statValue}>{overview.summary.atRiskCount}</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Curriculum coverage</p>
              <p className={sectionStyles.statValue}>
                {overview.summary.curriculumAverage}%
              </p>
            </div>
          </div>

          <section className={sectionStyles.card}>
            <div>
              <h2 className={sectionStyles.cardTitle}>Advisee progress</h2>
              <p className={sectionStyles.cardHint}>
                Topic progress is computed from completed subject topics. Curriculum coverage is
                computed from completed knowledge-map topics.
              </p>
            </div>
            <AdviseeTable students={overview.students} sections={overview.sections} />
          </section>

          <section className={sectionStyles.card}>
            <div>
              <h2 className={sectionStyles.cardTitle}>Recent completions</h2>
              <p className={sectionStyles.cardHint}>
                Latest topic completions across your advisees.
              </p>
            </div>
            {overview.recentHistory.length === 0 ? (
              <p className={sectionStyles.empty}>No completion records yet.</p>
            ) : (
              <div className={activityStyles.recentList}>
                {overview.recentHistory.map((entry) => (
                  <div key={entry.id} className={activityStyles.recentItem}>
                    <div className={activityStyles.recentMain}>
                      <span className={activityStyles.recentAction}>{entry.studentName}</span>
                      <span className={activityStyles.recentDetail}>
                        {entry.title}
                        {entry.courseCode ? ` · ${entry.courseCode}` : ""}
                      </span>
                    </div>
                    <time className={activityStyles.recentTime} dateTime={entry.completedAt}>
                      {new Date(entry.completedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </time>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
