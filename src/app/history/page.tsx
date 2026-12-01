import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAcademicYear, getCurrentTerm } from "@/lib/academic";
import styles from "./history.module.css";

type HistoryRow = {
  id: string;
  source: "course_topic" | "curriculum_topic";
  title: string;
  course_code: string | null;
  academic_period: string;
  status: string;
  completed_at: string;
};

type SearchParams = Promise<{ period?: string; source?: string }>;

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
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
  if (profile?.role === "professor") redirect("/teacher");

  const filters = await searchParams;
  const period = filters.period ?? "";
  const source = filters.source ?? "";

  let query = supabase
    .from("learning_history")
    .select("id, source, title, course_code, academic_period, status, completed_at")
    .eq("user_id", user.id)
    .order("completed_at", { ascending: false })
    .limit(500);

  if (period) query = query.eq("academic_period", period);
  if (source) query = query.eq("source", source);

  const { data, error } = await query;
  const rows = (data ?? []) as HistoryRow[];

  const { data: allRows } = await supabase
    .from("learning_history")
    .select("academic_period, source, completed_at")
    .eq("user_id", user.id);

  const periods = Array.from(
    new Set((allRows ?? []).map((row) => row.academic_period).filter(Boolean))
  ).sort((a, b) => b.localeCompare(a));

  const currentPeriod = `${getCurrentAcademicYear()} · ${getCurrentTerm()}`;
  const currentCount = (allRows ?? []).filter(
    (row) => row.academic_period === currentPeriod
  ).length;
  const courseCount = (allRows ?? []).filter(
    (row) => row.source === "course_topic"
  ).length;
  const curriculumCount = (allRows ?? []).filter(
    (row) => row.source === "curriculum_topic"
  ).length;
  const periodCounts = periods.map((item) => ({
    period: item,
    count: (allRows ?? []).filter((row) => row.academic_period === item).length,
  }));
  const maxPeriodCount = Math.max(1, ...periodCounts.map((item) => item.count));

  const buildHref = (next: { period?: string; source?: string }) => {
    const params = new URLSearchParams();
    const nextPeriod = next.period ?? period;
    const nextSource = next.source ?? source;
    if (nextPeriod) params.set("period", nextPeriod);
    if (nextSource) params.set("source", nextSource);
    const value = params.toString();
    return value ? `/history?${value}` : "/history";
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Learning record</p>
          <h1 className={styles.title}>
            Learning <span>History</span>
          </h1>
          <p className={styles.subtitle}>
            A dated record of completed topics across subjects and curriculum topics, grouped by
            academic period.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/knowledge-map" className={styles.primaryBtn}>
            Knowledge map
          </Link>
          <Link href="/recommendations" className={styles.secondaryBtn}>
            Recommendations
          </Link>
        </div>
      </header>

      <div className={styles.summaryGrid}>
        <div className={styles.summaryCard}>
          <span>Total completions</span>
          <strong>{allRows?.length ?? 0}</strong>
          <small>all recorded history</small>
        </div>
        <div className={styles.summaryCard}>
          <span>This period</span>
          <strong>{currentCount}</strong>
          <small>{currentPeriod}</small>
        </div>
        <div className={styles.summaryCard}>
          <span>Subject topics</span>
          <strong>{courseCount}</strong>
          <small>from enrolled subjects</small>
        </div>
        <div className={styles.summaryCard}>
          <span>Curriculum topics</span>
          <strong>{curriculumCount}</strong>
          <small>from the knowledge map</small>
        </div>
      </div>

      {periodCounts.length > 0 && (
        <section className={styles.periodPanel}>
          <div>
            <h2>Completions by period</h2>
            <p>Compare how many topics you completed across academic periods.</p>
          </div>
          <div className={styles.periodList}>
            {periodCounts.map((item) => (
              <div key={item.period} className={styles.periodRow}>
                <span>{item.period}</span>
                <div className={styles.periodTrack}>
                  <span style={{ width: `${(item.count / maxPeriodCount) * 100}%` }} />
                </div>
                <strong>{item.count}</strong>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          <span>Period</span>
          <Link
            href={buildHref({ period: "" })}
            className={!period ? styles.filterActive : styles.filter}
          >
            All
          </Link>
          {periods.map((item) => (
            <Link
              key={item}
              href={buildHref({ period: item })}
              className={period === item ? styles.filterActive : styles.filter}
            >
              {item}
            </Link>
          ))}
        </div>
        <div className={styles.filterGroup}>
          <span>Source</span>
          <Link
            href={buildHref({ source: "" })}
            className={!source ? styles.filterActive : styles.filter}
          >
            All
          </Link>
          <Link
            href={buildHref({ source: "course_topic" })}
            className={source === "course_topic" ? styles.filterActive : styles.filter}
          >
            Subject topics
          </Link>
          <Link
            href={buildHref({ source: "curriculum_topic" })}
            className={source === "curriculum_topic" ? styles.filterActive : styles.filter}
          >
            Curriculum topics
          </Link>
        </div>
      </div>

      {error ? (
        <div className={styles.empty}>Couldn’t load your learning history. Please refresh.</div>
      ) : rows.length === 0 ? (
        <div className={styles.empty}>
          No history records match this filter yet. Complete a topic or curriculum topic to
          create one.
        </div>
      ) : (
        <div className={styles.timeline}>
          {rows.map((row) => (
            <article key={row.id} className={styles.item}>
              <div className={styles.dateBlock}>
                <strong>
                  {new Date(row.completed_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}
                </strong>
                <span>{new Date(row.completed_at).getFullYear()}</span>
              </div>
              <div className={styles.itemBody}>
                <div className={styles.itemTop}>
                  <span
                    className={
                      row.source === "curriculum_topic"
                        ? styles.sourceCurriculum
                        : styles.sourceCourse
                    }
                  >
                    {row.source === "curriculum_topic" ? "Curriculum topic" : "Subject topic"}
                  </span>
                  <time dateTime={row.completed_at}>{formatDate(row.completed_at)}</time>
                </div>
                <h2>{row.title}</h2>
                <p>
                  {row.course_code ? `${row.course_code} · ` : ""}
                  {row.academic_period} · {row.status}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
