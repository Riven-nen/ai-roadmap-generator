import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import styles from "@/app/admin/admin.module.css";
import sectionStyles from "@/app/admin/sections/sections.module.css";
import examStyles from "./exams.module.css";
import ReopenExamButton from "./ReopenExamButton";

type AssignmentRow = { section_id: string };

type SectionRow = {
  id: string;
  section_code: string;
  course_id: string;
  course: { id: string; code: string; title: string } | null;
};

type EnrollmentRow = {
  user_id: string;
  course_id: string;
  section_id: string | null;
};

type QuizRow = {
  id: string;
  title: string;
  course_id: string;
  section_id: string | null;
};

type AttemptRow = {
  quiz_id: string;
  user_id: string;
  score: number;
  correct_count: number;
  total_questions: number;
  passed: boolean;
  submitted_at: string;
};

type LockRow = {
  quiz_id: string;
  user_id: string;
  locked_at: string;
  reopened_at: string | null;
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string | null;
};

type ExamRow = {
  key: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  courseCode: string;
  sectionCode: string;
  examId: string;
  examTitle: string;
  latestAttempt: AttemptRow | null;
  activeLock: LockRow | null;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default async function TeacherExamsPage() {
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

  const { data: assignments } = await supabase
    .from("section_professors")
    .select("section_id")
    .eq("professor_id", user.id);

  const sectionIds = ((assignments ?? []) as AssignmentRow[]).map((row) => row.section_id);

  let rows: ExamRow[] = [];
  let noSections = sectionIds.length === 0;

  if (sectionIds.length > 0) {
    const [sectionsResult, enrollmentsResult] = await Promise.all([
      supabase
        .from("sections")
        .select("id, section_code, course_id, course:courses(id, code, title)")
        .in("id", sectionIds)
        .order("section_code"),
      supabase
        .from("enrollments")
        .select("user_id, course_id, section_id")
        .in("section_id", sectionIds),
    ]);

    const sections = (sectionsResult.data ?? []) as unknown as SectionRow[];
    const enrollments = (enrollmentsResult.data ?? []) as EnrollmentRow[];
    const sectionById = new Map(sections.map((section) => [section.id, section]));
    const courseIds = Array.from(new Set(enrollments.map((row) => row.course_id)));
    const userIds = Array.from(new Set(enrollments.map((row) => row.user_id)));

    const [examsResult, profilesResult] = await Promise.all([
      courseIds.length > 0
        ? supabase
            .from("quizzes")
            .select("id, title, course_id, section_id")
            .in("course_id", courseIds)
            .is("topic_id", null)
        : Promise.resolve({ data: [] as QuizRow[] }),
      userIds.length > 0
        ? supabase.from("profiles").select("id, full_name, email").in("id", userIds)
        : Promise.resolve({ data: [] as ProfileRow[] }),
    ]);

    const exams = ((examsResult.data ?? []) as QuizRow[]).filter(
      (exam) => exam.section_id === null || sectionIds.includes(exam.section_id)
    );
    const profiles = (profilesResult.data ?? []) as ProfileRow[];
    const profileById = new Map(profiles.map((item) => [item.id, item]));
    const examIds = exams.map((exam) => exam.id);

    const [attemptsResult, locksResult] = await Promise.all([
      examIds.length > 0
        ? supabase
            .from("quiz_attempts")
            .select(
              "quiz_id, user_id, score, correct_count, total_questions, passed, submitted_at"
            )
            .in("quiz_id", examIds)
            .order("submitted_at", { ascending: false })
        : Promise.resolve({ data: [] as AttemptRow[] }),
      examIds.length > 0
        ? supabase
            .from("final_exam_locks")
            .select("quiz_id, user_id, locked_at, reopened_at")
            .in("quiz_id", examIds)
        : Promise.resolve({ data: [] as LockRow[] }),
    ]);

    const latestAttempt = new Map<string, AttemptRow>();
    for (const attempt of (attemptsResult.data ?? []) as AttemptRow[]) {
      const key = `${attempt.quiz_id}:${attempt.user_id}`;
      if (!latestAttempt.has(key)) latestAttempt.set(key, attempt);
    }

    const activeLock = new Map<string, LockRow>();
    for (const lock of (locksResult.data ?? []) as LockRow[]) {
      if (lock.reopened_at) continue;
      activeLock.set(`${lock.quiz_id}:${lock.user_id}`, lock);
    }

    rows = [];

    for (const enrollment of enrollments) {
      const section = enrollment.section_id ? sectionById.get(enrollment.section_id) : null;
      if (!section) continue;

      const matchingExams = exams.filter(
        (exam) =>
          exam.course_id === enrollment.course_id &&
          (exam.section_id === null || exam.section_id === enrollment.section_id)
      );

      for (const exam of matchingExams) {
        const key = `${exam.id}:${enrollment.user_id}`;
        const studentProfile = profileById.get(enrollment.user_id);

        rows.push({
          key,
          studentId: enrollment.user_id,
          studentName: studentProfile?.full_name ?? "Unknown student",
          studentEmail: studentProfile?.email ?? "—",
          courseCode: section.course?.code ?? "Subject",
          sectionCode: section.section_code,
          examId: exam.id,
          examTitle: exam.title,
          latestAttempt: latestAttempt.get(key) ?? null,
          activeLock: activeLock.get(key) ?? null,
        });
      }
    }

    rows.sort((a, b) => {
      if (Boolean(b.activeLock) !== Boolean(a.activeLock)) {
        return b.activeLock ? 1 : -1;
      }
      return a.studentName.localeCompare(b.studentName);
    });

    noSections = false;
  }

  const attemptCount = rows.filter((row) => row.latestAttempt).length;
  const lockedCount = rows.filter((row) => row.activeLock).length;
  const scoredRows = rows.filter((row) => row.latestAttempt);
  const averageScore =
    scoredRows.length > 0
      ? Math.round(
          scoredRows.reduce((sum, row) => sum + (row.latestAttempt?.score ?? 0), 0) /
            scoredRows.length
        )
      : 0;
  const passedCount = scoredRows.filter((row) => row.latestAttempt?.passed).length;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>
            Final <span className={styles.highlight}>Exams</span>
          </h1>
          <p className={styles.subtitle}>
            Final exam results and lockouts for the students in your assigned sections.
          </p>
        </div>
        <div className={sectionStyles.rowActions}>
          <Link href="/teacher" className={sectionStyles.secondaryBtn}>
            My Teaching
          </Link>
          <Link href="/teacher/students" className={sectionStyles.secondaryBtn}>
            My Students
          </Link>
        </div>
      </div>

      {noSections ? (
        <div className={sectionStyles.card}>
          <h2 className={sectionStyles.cardTitle}>No sections assigned yet</h2>
          <p className={sectionStyles.cardHint}>
            Exam results appear after an administrator assigns you to a section.
          </p>
        </div>
      ) : rows.length === 0 ? (
        <div className={sectionStyles.card}>
          <h2 className={sectionStyles.cardTitle}>No final exams yet</h2>
          <p className={sectionStyles.cardHint}>
            None of your assigned subjects has a final exam, or no students are enrolled yet.
          </p>
        </div>
      ) : (
        <>
          <div className={sectionStyles.statGrid}>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Exam takers</p>
              <p className={sectionStyles.statValue}>{attemptCount}</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Average score</p>
              <p className={sectionStyles.statValue}>{averageScore}%</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Passed</p>
              <p className={sectionStyles.statValue}>{passedCount}</p>
            </div>
            <div className={sectionStyles.stat}>
              <p className={sectionStyles.statLabel}>Locked out</p>
              <p className={sectionStyles.statValue}>{lockedCount}</p>
            </div>
          </div>

          <section className={sectionStyles.card}>
            <div>
              <h2 className={sectionStyles.cardTitle}>Student results</h2>
              <p className={sectionStyles.cardHint}>
                The latest attempt per student is shown. Locked-out students must be reopened before
                they can retake the exam.
              </p>
            </div>
            <div className={examStyles.tableWrap}>
              <table className={examStyles.table}>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Subject</th>
                    <th>Final exam</th>
                    <th>Latest score</th>
                    <th>Result</th>
                    <th>Submitted</th>
                    <th>Lock status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.key}>
                      <td>
                        <div className={examStyles.studentCell}>
                          <strong>{row.studentName}</strong>
                          <span>{row.studentEmail}</span>
                        </div>
                      </td>
                      <td>
                        <div className={examStyles.studentCell}>
                          <strong>{row.courseCode}</strong>
                          <span>{row.sectionCode}</span>
                        </div>
                      </td>
                      <td>{row.examTitle}</td>
                      <td>
                        {row.latestAttempt ? (
                          <strong>{row.latestAttempt.score}%</strong>
                        ) : (
                          <span className={examStyles.muted}>Not taken</span>
                        )}
                      </td>
                      <td>
                        {row.latestAttempt ? (
                          <span
                            className={
                              row.latestAttempt.passed
                                ? examStyles.badgeOk
                                : examStyles.badgeError
                            }
                          >
                            {row.latestAttempt.passed ? "Passed" : "Failed"}
                          </span>
                        ) : (
                          <span className={examStyles.muted}>—</span>
                        )}
                      </td>
                      <td>
                        {row.latestAttempt ? (
                          formatDate(row.latestAttempt.submitted_at)
                        ) : (
                          <span className={examStyles.muted}>—</span>
                        )}
                      </td>
                      <td>
                        {row.activeLock ? (
                          <div className={examStyles.lockCell}>
                            <span className={examStyles.badgeError}>Locked</span>
                            <span className={examStyles.muted}>
                              {formatDate(row.activeLock.locked_at)}
                            </span>
                          </div>
                        ) : (
                          <span className={examStyles.badgeNeutral}>Open</span>
                        )}
                      </td>
                      <td>
                        {row.activeLock ? (
                          <ReopenExamButton
                            quizId={row.examId}
                            userId={row.studentId}
                            studentName={row.studentName}
                          />
                        ) : (
                          <span className={examStyles.muted}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
