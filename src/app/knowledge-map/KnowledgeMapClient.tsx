"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { createClient } from "@/lib/supabase/client";
import {
  CURRICULUM_LEVELS,
  buildCurriculumMap,
  getCurriculumStats,
  getRecommendedTopics,
  levelLabel,
  topicPrerequisiteLabel,
  type CurriculumEdge,
  type CurriculumProgress,
  type CurriculumTopic,
  type CurriculumTopicState,
} from "@/lib/curriculum";
import { getCompletionTier } from "@/lib/progress";
import { themeColor } from "@/lib/theme";
import CurriculumNode from "./CurriculumNode";
import styles from "./knowledgeMap.module.css";

const nodeTypes = { curriculumNode: CurriculumNode };
const LEVEL_INDEX = { foundational: 0, intermediate: 1, advanced: 2 };

type Props = {
  userId: string;
  topics: CurriculumTopic[];
  edges: CurriculumEdge[];
  progress: CurriculumProgress[];
};

export default function KnowledgeMapClient({ userId, topics, edges, progress }: Props) {
  const router = useRouter();
  const [localProgress, setLocalProgress] = useState<CurriculumProgress[]>(progress);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const states = useMemo(
    () => buildCurriculumMap(topics, edges, localProgress),
    [edges, localProgress, topics]
  );
  const stats = useMemo(() => getCurriculumStats(states), [states]);
  const tier = getCompletionTier(stats.percent);
  const recommended = useMemo(() => getRecommendedTopics(states, 3), [states]);
  const selected = states.find((topic) => topic.id === selectedId) ?? null;

  const graph = useMemo(() => {
    const counters: Record<string, number> = {};
    const nodes: Node[] = states.map((topic) => {
      const index = counters[topic.level] ?? 0;
      counters[topic.level] = index + 1;
      return {
        id: topic.id,
        type: "curriculumNode",
        position: {
          x: 40 + LEVEL_INDEX[topic.level] * 340,
          y: 40 + index * 150,
        },
        data: { topic, onClick: (item: CurriculumTopicState) => setSelectedId(item.id) },
      };
    });

    const accent = themeColor("--accent-strong", "#3d6b60");
    const locked = themeColor("--border-strong", "#cfc8bb");
    const edgeList: Edge[] = edges
      .filter((edge) => nodes.some((node) => node.id === edge.source_topic_id))
      .filter((edge) => nodes.some((node) => node.id === edge.target_topic_id))
      .map((edge) => {
        const target = states.find((topic) => topic.id === edge.target_topic_id);
        const color = target?.status === "locked" ? locked : accent;
        return {
          id: edge.id,
          source: edge.source_topic_id,
          target: edge.target_topic_id,
          type: "smoothstep",
          style: { stroke: color, strokeWidth: 2 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color,
            width: 18,
            height: 18,
          },
        };
      });

    return { nodes, edges: edgeList };
  }, [edges, states]);

  async function persistProgress(topicId: string, status: "in_progress" | "completed" | null) {
    setSaving(true);
    setError(null);
    const supabase = createClient();

    if (status === null) {
      const { error: deleteError } = await supabase
        .from("curriculum_progress")
        .delete()
        .eq("user_id", userId)
        .eq("topic_id", topicId);

      if (deleteError) {
        setError(deleteError.message);
        setSaving(false);
        return;
      }

      setLocalProgress((rows) => rows.filter((row) => row.topic_id !== topicId));
      setSaving(false);
      router.refresh();
      return;
    }

    const { error: upsertError } = await supabase
      .from("curriculum_progress")
      .upsert(
        {
          user_id: userId,
          topic_id: topicId,
          status,
          completed_at: status === "completed" ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,topic_id" }
      );

    if (upsertError) {
      setError(upsertError.message);
      setSaving(false);
      return;
    }

    setLocalProgress((rows) => [
      ...rows.filter((row) => row.topic_id !== topicId),
      { topic_id: topicId, status },
    ]);
    setSaving(false);
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Curriculum map</p>
          <h1 className={styles.title}>
            IT Knowledge <span>Map</span>
          </h1>
          <p className={styles.subtitle}>
            Topics are connected by prerequisites. A topic becomes available only when every
            prerequisite is completed.
          </p>
        </div>

        <div className={styles.headerActions}>
          <Link href="/recommendations" className={styles.primaryBtn}>
            View recommendations
          </Link>
          <Link href="/history" className={styles.secondaryBtn}>
            Learning history
          </Link>
        </div>
      </header>

      <div className={styles.summaryGrid}>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Coverage</span>
          <strong>{stats.percent}%</strong>
          <span className={styles.summaryHint}>
            {stats.completed} of {stats.total} topics · {tier.label}
          </span>
          <div className={styles.summaryTrack}>
            <span style={{ width: `${stats.percent}%` }} />
          </div>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Available now</span>
          <strong>{stats.available}</strong>
          <span className={styles.summaryHint}>Prerequisites satisfied</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Locked</span>
          <strong>{stats.locked}</strong>
          <span className={styles.summaryHint}>Complete prerequisites first</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Recommended next</span>
          <strong>{recommended.length}</strong>
          <span className={styles.summaryHint}>
            {recommended[0]?.title ?? "No topics available yet"}
          </span>
        </div>
      </div>

      <div className={styles.legend}>
        {CURRICULUM_LEVELS.map((level) => (
          <span key={level.value} className={styles.legendLevel}>
            <span className={`${styles.levelDot} ${styles[`level_${level.value}`]}`} />
            {level.label}
          </span>
        ))}
        <span className={styles.legendDivider} />
        <span className={styles.legendStatus}><span className={styles.dotCompleted} /> Completed</span>
        <span className={styles.legendStatus}><span className={styles.dotProgress} /> In progress</span>
        <span className={styles.legendStatus}><span className={styles.dotAvailable} /> Available</span>
        <span className={styles.legendStatus}><span className={styles.dotLocked} /> Locked</span>
      </div>

      <div className={styles.graphWrap}>
        <ReactFlow
          nodes={graph.nodes}
          edges={graph.edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.18, minZoom: 0.5, maxZoom: 1.1 }}
          minZoom={0.3}
          maxZoom={1.6}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={26} color={themeColor("--border-color", "#e3ded4")} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      <section className={styles.recommendRow}>
        <div>
          <h2 className={styles.sectionTitle}>Recommended next</h2>
          <p className={styles.sectionHint}>
            Generated only from completed prerequisites, not from AI.
          </p>
        </div>
        <div className={styles.recommendList}>
          {recommended.length === 0 ? (
            <p className={styles.emptyInline}>
              Complete an available topic to unlock the next recommendations.
            </p>
          ) : (
            recommended.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className={styles.recommendCard}
                onClick={() => setSelectedId(topic.id)}
              >
                <span className={styles.recommendLevel}>{levelLabel(topic.level)}</span>
                <strong>{topic.title}</strong>
                <span>{topicPrerequisiteLabel(topic)}</span>
              </button>
            ))
          )}
        </div>
      </section>

      {selected && (
        <div className={styles.modalOverlay} onClick={() => setSelectedId(null)}>
          <div className={styles.modal} onClick={(event) => event.stopPropagation()}>
            <div className={styles.modalTop}>
              <span className={`${styles.statusPill} ${styles[`status_${selected.status}`]}`}>
                {selected.status.replace("_", " ")}
              </span>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setSelectedId(null)}
                aria-label="Close topic details"
              >
                ×
              </button>
            </div>

            <span className={styles.modalLevel}>{levelLabel(selected.level)} topic</span>
            <h2 className={styles.modalTitle}>{selected.title}</h2>
            {selected.course?.code && (
              <p className={styles.modalCourse}>
                Related subject: {selected.course.code} — {selected.course.title}
              </p>
            )}
            <p className={styles.modalText}>{selected.description}</p>

            <div className={styles.modalBlock}>
              <h3>Prerequisites</h3>
              {selected.prerequisites.length === 0 ? (
                <p className={styles.modalMuted}>None — this is an entry topic.</p>
              ) : (
                <ul className={styles.prereqList}>
                  {selected.prerequisites.map((topic) => {
                    const done = selected.completedPrerequisites.some((item) => item.id === topic.id);
                    return (
                      <li key={topic.id} className={done ? styles.prereqDone : styles.prereqMissing}>
                        <span>{done ? "✓" : "○"}</span> {topic.title}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {selected.missingPrerequisites.length > 0 && (
              <p className={styles.lockedMessage}>
                This topic is locked until the missing prerequisites are completed.
              </p>
            )}

            {error && <p className={styles.error}>{error}</p>}

            <div className={styles.modalActions}>
              {selected.status === "completed" ? (
                <>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={saving}
                    onClick={() => persistProgress(selected.id, "in_progress")}
                  >
                    Mark in progress
                  </button>
                  <button
                    type="button"
                    className={styles.ghostBtn}
                    disabled={saving}
                    onClick={() => persistProgress(selected.id, null)}
                  >
                    Reset progress
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={saving || selected.status === "locked"}
                    onClick={() => persistProgress(selected.id, "in_progress")}
                  >
                    Mark in progress
                  </button>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled={saving || selected.status === "locked"}
                    onClick={() => persistProgress(selected.id, "completed")}
                  >
                    {saving ? "Saving..." : "Mark as completed"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
