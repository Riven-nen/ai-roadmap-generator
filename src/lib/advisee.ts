import type { SupabaseClient } from "@supabase/supabase-js";
import { getCompletionTier, type CompletionTier } from "@/lib/progress";

export type AdviseeCourse = {
  courseId: string;
  code: string;
  title: string;
  sectionId: string | null;
  sectionCode: string;
  academicYear: string;
  term: string;
  status: string | null;
  grade: string | null;
  totalTopics: number;
  completedTopics: number;
  progressPercent: number;
};

export type AdviseeStudent = {
  id: string;
  fullName: string;
  email: string;
  program: string | null;
  profileSection: string | null;
  courses: AdviseeCourse[];
  sectionCodes: string[];
  totalTopics: number;
  completedTopics: number;
  progressPercent: number;
  tier: CompletionTier;
  curriculumCompleted: number;
  curriculumTotal: number;
  curriculumPercent: number;
  lastActivity: string | null;
  atRisk: boolean;
};

export type AdviseeSection = {
  id: string;
  sectionCode: string;
  courseCode: string;
  courseTitle: string;
  academicYear: string;
  term: string;
  studentCount: number;
  averageProgress: number;
  atRiskCount: number;
  completedCount: number;
};

export type AdviseeHistoryEntry = {
  id: string;
  userId: string;
  studentName: string;
  title: string;
  source: "course_topic" | "curriculum_topic";
  courseCode: string | null;
  academicPeriod: string;
  completedAt: string;
};

export type AdviseeOverview = {
  sections: AdviseeSection[];
  students: AdviseeStudent[];
  recentHistory: AdviseeHistoryEntry[];
  summary: {
    sectionCount: number;
    studentCount: number;
    averageProgress: number;
    atRiskCount: number;
    completedCount: number;
    curriculumAverage: number;
  };
};

type SectionRow = {
  id: string;
  section_code: string;
  academic_year: string;
  term: string;
  course: { id: string; code: string; title: string } | null;
};

type EnrollmentRow = {
  id: string;
  user_id: string;
  section_id: string | null;
  course_id: string;
  status: string | null;
  grade: string | null;
};

type ProfileRow = {
  id: string;
  full_name: string;
  email: string;
  level: string | null;
  department: string | null;
  section: string | null;
};

type TopicRow = { id: string; course_id: string };

type ProgressRow = {
  user_id: string;
  topic_id: string;
  status: string | null;
  updated_at: string | null;
};

type HistoryRow = {
  id: string;
  user_id: string;
  title: string;
  source: "course_topic" | "curriculum_topic";
  course_code: string | null;
  academic_period: string;
  completed_at: string;
};

type CurriculumProgressRow = { user_id: string; topic_id: string; status: string };

export async function loadAdviseeOverview(
  supabase: SupabaseClient,
  professorId: string
): Promise<AdviseeOverview> {
  const { data: assignments } = await supabase
    .from("section_professors")
    .select("section_id")
    .eq("professor_id", professorId);

  const sectionIds = (assignments ?? []).map((row) => row.section_id);
  if (sectionIds.length === 0) {
    return {
      sections: [],
      students: [],
      recentHistory: [],
      summary: {
        sectionCount: 0,
        studentCount: 0,
        averageProgress: 0,
        atRiskCount: 0,
        completedCount: 0,
        curriculumAverage: 0,
      },
    };
  }

  const [sectionsResult, enrollmentsResult] = await Promise.all([
    supabase
      .from("sections")
      .select("id, section_code, academic_year, term, course:courses(id, code, title)")
      .in("id", sectionIds)
      .order("section_code"),
    supabase
      .from("enrollments")
      .select("id, user_id, section_id, course_id, status, grade")
      .in("section_id", sectionIds),
  ]);

  const sections = (sectionsResult.data ?? []) as unknown as SectionRow[];
  const enrollments = (enrollmentsResult.data ?? []) as EnrollmentRow[];
  const sectionById = new Map(sections.map((section) => [section.id, section]));
  const userIds = Array.from(new Set(enrollments.map((enrollment) => enrollment.user_id)));
  const courseIds = Array.from(new Set(enrollments.map((enrollment) => enrollment.course_id)));

  const [profilesResult, topicsResult, progressResult, historyResult, curriculumTopicsResult, curriculumProgressResult] =
    await Promise.all([
      userIds.length > 0
        ? supabase
            .from("profiles")
            .select("id, full_name, email, level, department, section")
            .in("id", userIds)
        : Promise.resolve({ data: [] as ProfileRow[] }),
      courseIds.length > 0
        ? supabase.from("course_topics").select("id, course_id").in("course_id", courseIds)
        : Promise.resolve({ data: [] as TopicRow[] }),
      userIds.length > 0
        ? supabase
            .from("student_topic_progress")
            .select("user_id, topic_id, status, updated_at")
            .in("user_id", userIds)
        : Promise.resolve({ data: [] as ProgressRow[] }),
      userIds.length > 0
        ? supabase
            .from("learning_history")
            .select("id, user_id, title, source, course_code, academic_period, completed_at")
            .in("user_id", userIds)
            .order("completed_at", { ascending: false })
            .limit(500)
        : Promise.resolve({ data: [] as HistoryRow[] }),
      supabase.from("curriculum_topics").select("id"),
      userIds.length > 0
        ? supabase
            .from("curriculum_progress")
            .select("user_id, topic_id, status")
            .in("user_id", userIds)
            .eq("status", "completed")
        : Promise.resolve({ data: [] as CurriculumProgressRow[] }),
    ]);

  const profiles = (profilesResult.data ?? []) as ProfileRow[];
  const topicRows = (topicsResult.data ?? []) as TopicRow[];
  const progressRows = (progressResult.data ?? []) as ProgressRow[];
  const historyRows = (historyResult.data ?? []) as HistoryRow[];
  const curriculumProgressRows = (curriculumProgressResult.data ?? []) as CurriculumProgressRow[];
  const curriculumTotal = (curriculumTopicsResult.data ?? []).length;

  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const topicsByCourse = new Map<string, string[]>();
  for (const topic of topicRows) {
    const list = topicsByCourse.get(topic.course_id) ?? [];
    list.push(topic.id);
    topicsByCourse.set(topic.course_id, list);
  }

  const completedTopicIds = new Set(
    progressRows
      .filter((row) => row.status === "completed")
      .map((row) => `${row.user_id}:${row.topic_id}`)
  );

  const lastProgressByUser = new Map<string, string>();
  for (const row of progressRows) {
    if (!row.updated_at) continue;
    const previous = lastProgressByUser.get(row.user_id);
    if (!previous || row.updated_at > previous) {
      lastProgressByUser.set(row.user_id, row.updated_at);
    }
  }

  const lastHistoryByUser = new Map<string, string>();
  for (const row of historyRows) {
    const previous = lastHistoryByUser.get(row.user_id);
    if (!previous || row.completed_at > previous) {
      lastHistoryByUser.set(row.user_id, row.completed_at);
    }
  }

  const curriculumByUser = new Map<string, number>();
  for (const row of curriculumProgressRows) {
    if (row.status !== "completed") continue;
    curriculumByUser.set(row.user_id, (curriculumByUser.get(row.user_id) ?? 0) + 1);
  }

  const studentMap = new Map<string, AdviseeStudent>();
  const sectionCourseProgress = new Map<string, number[]>();
  const sectionStudentSets = new Map<string, Set<string>>();
  const sectionCompleted = new Map<string, number>();
  const allCourseProgress: number[] = [];

  for (const enrollment of enrollments) {
    const profile = profileById.get(enrollment.user_id);
    const section = enrollment.section_id ? sectionById.get(enrollment.section_id) : null;
    const course = section?.course;
    const courseTopics = topicsByCourse.get(enrollment.course_id) ?? [];
    const completedTopics = courseTopics.filter((topicId) =>
      completedTopicIds.has(`${enrollment.user_id}:${topicId}`)
    ).length;
    const progressPercent =
      courseTopics.length > 0
        ? Math.round((completedTopics / courseTopics.length) * 100)
        : 0;

    const courseRow: AdviseeCourse = {
      courseId: enrollment.course_id,
      code: course?.code ?? "Subject",
      title: course?.title ?? "Unknown subject",
      sectionId: enrollment.section_id,
      sectionCode: section?.section_code ?? "—",
      academicYear: section?.academic_year ?? "—",
      term: section?.term ?? "—",
      status: enrollment.status,
      grade: enrollment.grade,
      totalTopics: courseTopics.length,
      completedTopics,
      progressPercent,
    };

    const existing = studentMap.get(enrollment.user_id);
    if (existing) {
      existing.courses.push(courseRow);
      existing.totalTopics += courseRow.totalTopics;
      existing.completedTopics += courseRow.completedTopics;
      if (!existing.sectionCodes.includes(courseRow.sectionCode)) {
        existing.sectionCodes.push(courseRow.sectionCode);
      }
    } else {
      studentMap.set(enrollment.user_id, {
        id: enrollment.user_id,
        fullName: profile?.full_name ?? "Unknown student",
        email: profile?.email ?? "—",
        program: profile?.department ?? null,
        profileSection: profile?.section ?? null,
        courses: [courseRow],
        sectionCodes: [courseRow.sectionCode],
        totalTopics: courseRow.totalTopics,
        completedTopics: courseRow.completedTopics,
        progressPercent: courseRow.progressPercent,
        tier: getCompletionTier(courseRow.progressPercent),
        curriculumCompleted: curriculumByUser.get(enrollment.user_id) ?? 0,
        curriculumTotal,
        curriculumPercent:
          curriculumTotal > 0
            ? Math.round(((curriculumByUser.get(enrollment.user_id) ?? 0) / curriculumTotal) * 100)
            : 0,
        lastActivity:
          lastHistoryByUser.get(enrollment.user_id) ??
          lastProgressByUser.get(enrollment.user_id) ??
          null,
        atRisk: false,
      });
    }

    if (enrollment.section_id) {
      const list = sectionCourseProgress.get(enrollment.section_id) ?? [];
      list.push(progressPercent);
      sectionCourseProgress.set(enrollment.section_id, list);

      const studentSet = sectionStudentSets.get(enrollment.section_id) ?? new Set<string>();
      studentSet.add(enrollment.user_id);
      sectionStudentSets.set(enrollment.section_id, studentSet);

      if (enrollment.status === "completed") {
        sectionCompleted.set(
          enrollment.section_id,
          (sectionCompleted.get(enrollment.section_id) ?? 0) + 1
        );
      }
    }

    allCourseProgress.push(progressPercent);
  }

  const students = Array.from(studentMap.values())
    .map((student) => {
      const progressPercent =
        student.totalTopics > 0
          ? Math.round((student.completedTopics / student.totalTopics) * 100)
          : 0;
      return {
        ...student,
        progressPercent,
        tier: getCompletionTier(progressPercent),
        atRisk: progressPercent < 50,
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  const studentById = new Map(students.map((student) => [student.id, student]));

  const sectionRows: AdviseeSection[] = sections.map((section) => {
    const progressList = sectionCourseProgress.get(section.id) ?? [];
    const studentSet = sectionStudentSets.get(section.id) ?? new Set<string>();
    const averageProgress =
      progressList.length > 0
        ? Math.round(progressList.reduce((sum, value) => sum + value, 0) / progressList.length)
        : 0;
    const atRiskCount = Array.from(studentSet).filter((userId) => {
      const student = studentById.get(userId);
      return student ? student.atRisk : false;
    }).length;

    return {
      id: section.id,
      sectionCode: section.section_code,
      courseCode: section.course?.code ?? "Subject",
      courseTitle: section.course?.title ?? "Unknown subject",
      academicYear: section.academic_year,
      term: section.term,
      studentCount: studentSet.size,
      averageProgress,
      atRiskCount,
      completedCount: sectionCompleted.get(section.id) ?? 0,
    };
  });

  const averageProgress =
    allCourseProgress.length > 0
      ? Math.round(
          allCourseProgress.reduce((sum, value) => sum + value, 0) / allCourseProgress.length
        )
      : 0;
  const curriculumAverage =
    students.length > 0
      ? Math.round(
          students.reduce((sum, student) => sum + student.curriculumPercent, 0) /
            students.length
        )
      : 0;

  const recentHistory: AdviseeHistoryEntry[] = historyRows.slice(0, 8).map((row) => ({
    id: row.id,
    userId: row.user_id,
    studentName: profileById.get(row.user_id)?.full_name ?? "Unknown student",
    title: row.title,
    source: row.source,
    courseCode: row.course_code,
    academicPeriod: row.academic_period,
    completedAt: row.completed_at,
  }));

  return {
    sections: sectionRows,
    students,
    recentHistory,
    summary: {
      sectionCount: sections.length,
      studentCount: students.length,
      averageProgress,
      atRiskCount: students.filter((student) => student.atRisk).length,
      completedCount: enrollments.filter((enrollment) => enrollment.status === "completed")
        .length,
      curriculumAverage,
    },
  };
}
