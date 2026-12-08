import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAcademicYear, getCurrentTerm } from "@/lib/academic";
import styles from "./history.module.css";

type HistoryRow = {
  id: string;
  title: string;
  course_code: string | null;
  academic_period: string;
  status: string;
  completed_at: string;
};

type SearchParams = Promise<{ period?: string }>;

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

  let query = supabase
    .from("learning_history")
    .select("id, title, course_code, academic_period, status, completed_at")
    .eq("user_id", user.id)
    .eq("source", "course_topic")
    .order("completed_at", { ascending: false })
    .limit(500);

  if (period) query = query.eq("academic_period", period);

  const { data, error } = await query;
  const rows = (data ?? []) as HistoryRow[];

  const { data: allRows } = await supabase
    .from("learning_history")
    .select("academic_period, course_code")
    .eq("user_id", user.id)
    .eq("source", "course_topic");

  const periods = Array.from(
    new Set((allRows ?? []).map((row) => row.academic_period).filter(Boolean))
  ).sort((a, b) => b.localeCompare(a));

  const currentPeriod = `${getCurrentAcademicYear()} · ${getCurrentTerm()}`;
  const currentCount = (allRows ?? []).filter(
    (row) => row.academic_period === currentPeriod
  ).length;
  const subjectCount = new Set(
    (allRows ?? []).map((row) => row.course_code).filter(Boolean)
  ).size;
  const periodCounts = periods.map((item) => ({
    period: item,
    count: (allRows ?? []).filter((row) => row.academic_period === item).length,
  }));
  const maxPeriodCount = Math.max(1, ...periodCounts.map((item) => item.count));

  const buildHref = (nextPeriod: string) => {
    return nextPeriod ? `/history?period=${encodeURIComponent(nextPeriod)}` : "/history";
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
            A dated record of completed topics from your enrolled subjects, grouped by academic
            period.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/roadmap" className={styles.primaryBtn}>
            My Subjects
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
          <span>Subjects completed</span>
          <strong>{subjectCount}</strong>
          <small>subjects with completed topics</small>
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
            href={buildHref("")}
            className={!period ? styles.filterActive : styles.filter}
          >
            All
          </Link>
          {periods.map((item) => (
            <Link
              key={item}
              href={buildHref(item)}
              className={period === item ? styles.filterActive : styles.filter}
            >
              {item}
            </Link>
          ))}
        </div>
      </div>

      {error ? (
        <div className={styles.empty}>Couldn’t load your learning history. Please refresh.</div>
      ) : rows.length === 0 ? (
        <div className={styles.empty}>
          No history records match this filter yet. Complete a topic to create one.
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
                  {row.course_code && <span className={styles.sourceCourse}>{row.course_code}</span>}
                  <time dateTime={row.completed_at}>{formatDate(row.completed_at)}</time>
                </div>
                <h2>{row.title}</h2>
                <p>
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
