import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  buildCurriculumMap,
  getCurriculumStats,
  getRecommendedTopics,
  levelLabel,
  type CurriculumEdge,
  type CurriculumProgress,
  type CurriculumTopic,
} from "@/lib/curriculum";
import { getCompletionTier } from "@/lib/progress";
import styles from "./recommendations.module.css";

export default async function RecommendationsPage() {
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

  const states = buildCurriculumMap(topics, edges, progress);
  const stats = getCurriculumStats(states);
  const tier = getCompletionTier(stats.percent);
  const recommended = getRecommendedTopics(states, 4);
  const available = states.filter((topic) => topic.status === "available");
  const locked = states.filter((topic) => topic.status === "locked");
  const completed = states.filter((topic) => topic.status === "completed");

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Rule-based guidance</p>
          <h1 className={styles.title}>
            Recommended <span>Next Topics</span>
          </h1>
          <p className={styles.subtitle}>
            These recommendations come only from completed prerequisites and the curriculum
            sequence. No machine learning or AI is used.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/knowledge-map" className={styles.primaryBtn}>
            Open knowledge map
          </Link>
          <Link href="/history" className={styles.secondaryBtn}>
            Learning history
          </Link>
        </div>
      </header>

      <div className={styles.summaryGrid}>
        <div className={styles.summaryCard}>
          <span>Coverage</span>
          <strong>{stats.percent}%</strong>
          <small>{tier.label}</small>
        </div>
        <div className={styles.summaryCard}>
          <span>Completed</span>
          <strong>{stats.completed}</strong>
          <small>of {stats.total} topics</small>
        </div>
        <div className={styles.summaryCard}>
          <span>Available</span>
          <strong>{stats.available}</strong>
          <small>ready to start</small>
        </div>
        <div className={styles.summaryCard}>
          <span>Locked</span>
          <strong>{stats.locked}</strong>
          <small>prerequisites missing</small>
        </div>
      </div>

      <section className={styles.ruleCard}>
        <h2>How the rule works</h2>
        <p>
          A topic is recommended only when <strong>all of its prerequisites are completed</strong>.
          Topics are then ranked from foundational to advanced, following the curriculum sequence.
          Students with no completed topics receive the entry-level topics first.
        </p>
      </section>

      <section>
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.sectionTitle}>Recommended now</h2>
            <p className={styles.sectionHint}>
              Start with any of these topics; their prerequisites are satisfied.
            </p>
          </div>
          <span className={styles.countBadge}>{recommended.length} topics</span>
        </div>

        {recommended.length === 0 ? (
          <div className={styles.empty}>
            No topics are currently available. Complete an in-progress topic or check back after
            your progress is updated.
          </div>
        ) : (
          <div className={styles.cardGrid}>
            {recommended.map((topic) => (
              <article key={topic.id} className={styles.recommendCard}>
                <div className={styles.cardTop}>
                  <span className={styles.level}>{levelLabel(topic.level)}</span>
                  {topic.course?.code && (
                    <span className={styles.courseCode}>{topic.course.code}</span>
                  )}
                </div>
                <h3>{topic.title}</h3>
                <p>{topic.description}</p>
                <div className={styles.reason}>
                  <strong>Rule satisfied:</strong>{" "}
                  {topic.prerequisites.length === 0
                    ? "entry topic with no prerequisites"
                    : `completed ${topic.prerequisites.map((item) => item.title).join(", ")}`}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className={styles.twoColumn}>
        <section className={styles.panel}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Available but not recommended yet</h2>
            <span className={styles.countBadge}>{Math.max(0, available.length - recommended.length)}</span>
          </div>
          {available.length <= recommended.length ? (
            <p className={styles.muted}>All currently available topics are in the recommendation list.</p>
          ) : (
            <ul className={styles.topicList}>
              {available
                .filter((topic) => !recommended.some((item) => item.id === topic.id))
                .map((topic) => (
                  <li key={topic.id}>
                    <span className={styles.listLevel}>{levelLabel(topic.level)}</span>
                    <strong>{topic.title}</strong>
                  </li>
                ))}
            </ul>
          )}
        </section>

        <section className={styles.panel}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Locked topics</h2>
            <span className={styles.countBadge}>{locked.length}</span>
          </div>
          {locked.length === 0 ? (
            <p className={styles.muted}>Nothing is locked right now.</p>
          ) : (
            <ul className={styles.topicList}>
              {locked.map((topic) => (
                <li key={topic.id}>
                  <span className={styles.listLevel}>{levelLabel(topic.level)}</span>
                  <div>
                    <strong>{topic.title}</strong>
                    <small>Waiting on: {topic.missingPrerequisites.map((item) => item.title).join(", ")}</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {completed.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Completed topics</h2>
            <span className={styles.countBadge}>{completed.length}</span>
          </div>
          <div className={styles.completedRow}>
            {completed.map((topic) => (
              <span key={topic.id} className={styles.completedChip}>
                ✓ {topic.title}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
