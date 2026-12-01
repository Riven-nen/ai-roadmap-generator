import Link from "next/link";
import { redirect } from "next/navigation";
import DownloadCsv from "@/components/DownloadCsv";
import { createClient } from "@/lib/supabase/server";
import { loadAdviseeOverview } from "@/lib/advisee";
import styles from "@/app/admin/admin.module.css";
import sectionStyles from "@/app/admin/sections/sections.module.css";
import reportStyles from "./reports.module.css";

export default async function TeacherReportsPage() {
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
  const atRisk = overview.students.filter((student) => student.atRisk);

  const csvRows = overview.students.map((student) => [
    student.fullName,
    student.email,
    student.sectionCodes.join(" / "),
    student.courses.map((course) => `${course.code} (${course.sectionCode})`).join(" / "),
    student.progressPercent,
    student.tier.label,
    student.completedTopics,
    student.totalTopics,
    student.curriculumPercent,
    student.lastActivity
      ? new Date(student.lastActivity).toLocaleDateString("en-US")
      : "No activity",
  ]);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>
            Advisee <span className={styles.highlight}>Reports</span>
          </h1>
          <p className={styles.subtitle}>
            Class-level summaries, at-risk students, and curriculum coverage for your sections.
          </p>
        </div>
        <div className={sectionStyles.rowActions}>
          <DownloadCsv
            filename="advisee-progress-report.csv"
            headers={[
              "Student",
              "Email",
              "Sections",
              "Subjects",
              "Topic progress (%)",
              "Coverage tier",
              "Completed topics",
              "Total topics",
              "Curriculum (%)",
              "Last activity",
            ]}
            rows={csvRows}
            className={sectionStyles.secondaryBtn}
          />
          <Link href="/teacher" className={sectionStyles.secondaryBtn}>
            My Teaching
          </Link>
        </div>
      </div>

      {overview.sections.length === 0 ? (
        <div className={sectionStyles.card}>
          <h2 className={sectionStyles.cardTitle}>No sections assigned yet</h2>
          <p className={sectionStyles.cardHint}>
            Reports become available after an administrator assigns you to a section.
          </p>
        </div>
      ) : (
        <>
          <div className={sectionStyles.statGrid}>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Sections</p>
              <p className={sectionStyles.statValue}>{overview.summary.sectionCount}</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Students</p>
              <p className={sectionStyles.statValue}>{overview.summary.studentCount}</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Average progress</p>
              <p className={sectionStyles.statValue}>{overview.summary.averageProgress}%</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>At risk (&lt;50%)</p>
              <p className={sectionStyles.statValue}>{overview.summary.atRiskCount}</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Completed subjects</p>
              <p className={sectionStyles.statValue}>{overview.summary.completedCount}</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Curriculum average</p>
              <p className={sectionStyles.statValue}>{overview.summary.curriculumAverage}%</p>
            </div>
          </div>

          <section className={sectionStyles.card}>
            <div>
              <h2 className={sectionStyles.cardTitle}>Section performance</h2>
              <p className={sectionStyles.cardHint}>
                Average topic progress and at-risk counts per assigned section.
              </p>
            </div>
            <div className={reportStyles.tableWrap}>
              <table className={reportStyles.table}>
                <thead>
                  <tr>
                    <th>Section</th>
                    <th>Subject</th>
                    <th>Term</th>
                    <th>Students</th>
                    <th>Average progress</th>
                    <th>At risk</th>
                    <th>Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.sections.map((section) => (
                    <tr key={section.id}>
                      <td><strong>{section.sectionCode}</strong></td>
                      <td>{section.courseCode}</td>
                      <td>{section.term}</td>
                      <td>{section.studentCount}</td>
                      <td>
                        <div className={reportStyles.barCell}>
                          <span>{section.averageProgress}%</span>
                          <div className={reportStyles.track}>
                            <span style={{ width: `${section.averageProgress}%` }} />
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={section.atRiskCount > 0 ? reportStyles.risk : ""}>
                          {section.atRiskCount}
                        </span>
                      </td>
                      <td>{section.completedCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className={sectionStyles.card}>
            <div>
              <h2 className={sectionStyles.cardTitle}>Students needing attention</h2>
              <p className={sectionStyles.cardHint}>
                Students below 50% topic progress in at least one assigned subject.
              </p>
            </div>
            {atRisk.length === 0 ? (
              <p className={sectionStyles.empty}>No students are below the 50% threshold.</p>
            ) : (
              <div className={reportStyles.riskList}>
                {atRisk.map((student) => (
                  <Link
                    key={student.id}
                    href={`/teacher/students/${student.id}`}
                    className={reportStyles.riskItem}
                  >
                    <div>
                      <strong>{student.fullName}</strong>
                      <span>
                        {student.sectionCodes.join(" · ")} · {student.progressPercent}% ·{" "}
                        {student.tier.label}
                      </span>
                    </div>
                    <span className={reportStyles.riskChevron}>View →</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className={sectionStyles.card}>
            <div>
              <h2 className={sectionStyles.cardTitle}>Report notes</h2>
              <p className={sectionStyles.cardHint}>
                This report is descriptive. Topic progress records curriculum coverage, not
                mastery, and is not used to predict grades.
              </p>
            </div>
            <div className={reportStyles.noteGrid}>
              <div>
                <span>Coverage tiers</span>
                <p>Below 50% early · 50–74% partial · 75–89% substantial · 90–100% near-complete</p>
              </div>
              <div>
                <span>Data sources</span>
                <p>Student topic progress, learning history, curriculum progress, and enrollment records.</p>
              </div>
              <div>
                <span>Export</span>
                <p>The CSV includes one row per advisee with subject and curriculum progress.</p>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
