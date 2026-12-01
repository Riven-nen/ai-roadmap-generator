"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BackButton from "@/components/BackButton";
import { createClient } from "@/lib/supabase/client";
import {
  CURRICULUM_LEVELS,
  sortCurriculumTopics,
  type CurriculumEdge,
  type CurriculumLevel,
  type CurriculumTopic,
} from "@/lib/curriculum";
import type { CurriculumCourseOption } from "@/lib/curriculumData";
import styles from "./CurriculumEditor.module.css";

type TopicForm = {
  id: string | null;
  title: string;
  description: string;
  level: CurriculumLevel;
  courseId: string;
  sortOrder: number;
};

const EMPTY_FORM: TopicForm = {
  id: null,
  title: "",
  description: "",
  level: "foundational",
  courseId: "",
  sortOrder: 1,
};

export default function CurriculumEditor({
  backHref,
  topics,
  edges,
  courses,
}: {
  backHref: string;
  topics: CurriculumTopic[];
  edges: CurriculumEdge[];
  courses: CurriculumCourseOption[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [form, setForm] = useState<TopicForm>(EMPTY_FORM);
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(
    null
  );

  const sortedTopics = useMemo(() => sortCurriculumTopics(topics), [topics]);
  const topicById = useMemo(() => new Map(topics.map((topic) => [topic.id, topic])), [topics]);
  const courseById = useMemo(
    () => new Map(courses.map((course) => [course.id, course])),
    [courses]
  );

  function resetForm() {
    setForm(EMPTY_FORM);
  }

  function editTopic(topic: CurriculumTopic) {
    setForm({
      id: topic.id,
      title: topic.title,
      description: topic.description ?? "",
      level: topic.level,
      courseId: topic.course_id ?? "",
      sortOrder: topic.sort_order,
    });
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveTopic(event: React.FormEvent) {
    event.preventDefault();
    if (!form.title.trim()) {
      setNotice({ tone: "error", text: "Topic title is required." });
      return;
    }

    setSaving(true);
    setNotice(null);

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      level: form.level,
      course_id: form.courseId || null,
      sort_order: Number(form.sortOrder) || 1,
    };

    const result = form.id
      ? await supabase.from("curriculum_topics").update(payload).eq("id", form.id)
      : await supabase.from("curriculum_topics").insert(payload);

    if (result.error) {
      setNotice({ tone: "error", text: result.error.message });
      setSaving(false);
      return;
    }

    setNotice({
      tone: "success",
      text: form.id ? "Topic updated." : "Topic added to the curriculum map.",
    });
    resetForm();
    router.refresh();
    setSaving(false);
  }

  async function deleteTopic(topic: CurriculumTopic) {
    if (
      !window.confirm(
        `Delete "${topic.title}"? Its prerequisite links will also be removed.`
      )
    ) {
      return;
    }

    const { error } = await supabase
      .from("curriculum_topics")
      .delete()
      .eq("id", topic.id);

    if (error) {
      setNotice({ tone: "error", text: error.message });
      return;
    }

    setNotice({ tone: "success", text: `Deleted "${topic.title}".` });
    if (form.id === topic.id) resetForm();
    router.refresh();
  }

  function createsCycle(source: string, target: string) {
    const adjacency = new Map<string, string[]>();
    for (const edge of edges) {
      const list = adjacency.get(edge.source_topic_id) ?? [];
      list.push(edge.target_topic_id);
      adjacency.set(edge.source_topic_id, list);
    }

    const stack = [target];
    const visited = new Set<string>();
    while (stack.length > 0) {
      const current = stack.pop() as string;
      if (current === source) return true;
      if (visited.has(current)) continue;
      visited.add(current);
      stack.push(...(adjacency.get(current) ?? []));
    }
    return false;
  }

  async function addPrerequisite(event: React.FormEvent) {
    event.preventDefault();
    if (!sourceId || !targetId) {
      setNotice({ tone: "error", text: "Choose both a prerequisite and a topic." });
      return;
    }
    if (sourceId === targetId) {
      setNotice({ tone: "error", text: "A topic cannot be its own prerequisite." });
      return;
    }
    if (
      edges.some(
        (edge) => edge.source_topic_id === sourceId && edge.target_topic_id === targetId
      )
    ) {
      setNotice({ tone: "error", text: "That prerequisite already exists." });
      return;
    }
    if (createsCycle(sourceId, targetId)) {
      setNotice({
        tone: "error",
        text: "That prerequisite would create a circular dependency.",
      });
      return;
    }

    setSaving(true);
    const { error } = await supabase.from("curriculum_edges").insert({
      source_topic_id: sourceId,
      target_topic_id: targetId,
    });

    if (error) {
      setNotice({ tone: "error", text: error.message });
      setSaving(false);
      return;
    }

    setNotice({ tone: "success", text: "Prerequisite linked." });
    setSourceId("");
    setTargetId("");
    router.refresh();
    setSaving(false);
  }

  async function deletePrerequisite(edge: CurriculumEdge) {
    const { error } = await supabase
      .from("curriculum_edges")
      .delete()
      .eq("id", edge.id);

    if (error) {
      setNotice({ tone: "error", text: error.message });
      return;
    }

    setNotice({ tone: "success", text: "Prerequisite removed." });
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <div>
        <BackButton fallbackHref={backHref} className={styles.backLink} />
        <div className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Faculty editor</p>
            <h1 className={styles.title}>
              Curriculum <span>Knowledge Map</span>
            </h1>
            <p className={styles.subtitle}>
              Define the IT topics, their levels, and the prerequisite links that drive the
              student knowledge map and rule-based recommendations.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Link href="/knowledge-map" className={styles.secondaryBtn} target="_blank">
              Preview student map
            </Link>
          </div>
        </div>
      </div>

      <div className={styles.summaryGrid}>
        <div className={styles.summaryCard}>
          <span>Topics</span>
          <strong>{topics.length}</strong>
          <small>across three levels</small>
        </div>
        <div className={styles.summaryCard}>
          <span>Prerequisite links</span>
          <strong>{edges.length}</strong>
          <small>validated against cycles</small>
        </div>
        <div className={styles.summaryCard}>
          <span>Foundational</span>
          <strong>{topics.filter((topic) => topic.level === "foundational").length}</strong>
          <small>entry-level topics</small>
        </div>
        <div className={styles.summaryCard}>
          <span>Advanced</span>
          <strong>{topics.filter((topic) => topic.level === "advanced").length}</strong>
          <small>capstone-level topics</small>
        </div>
      </div>

      {notice && (
        <div
          className={
            notice.tone === "success" ? styles.noticeSuccess : styles.noticeError
          }
        >
          {notice.text}
        </div>
      )}

      <div className={styles.layout}>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Curriculum topics</h2>
              <p>Grouped by level and ordered by curriculum sequence.</p>
            </div>
          </div>

          {sortedTopics.length === 0 ? (
            <p className={styles.empty}>No curriculum topics yet. Add the first one.</p>
          ) : (
            <div className={styles.levelGroups}>
              {CURRICULUM_LEVELS.map((level) => {
                const levelTopics = sortedTopics.filter(
                  (topic) => topic.level === level.value
                );
                if (levelTopics.length === 0) return null;
                return (
                  <div key={level.value} className={styles.levelGroup}>
                    <h3>{level.label}</h3>
                    <div className={styles.topicRows}>
                      {levelTopics.map((topic) => (
                        <div key={topic.id} className={styles.topicRow}>
                          <div className={styles.topicMain}>
                            <strong>{topic.title}</strong>
                            <span>
                              {topic.course_id
                                ? courseById.get(topic.course_id)?.code ?? "Subject"
                                : "General curriculum"}{" "}
                              · Order {topic.sort_order}
                            </span>
                            {topic.description && <p>{topic.description}</p>}
                          </div>
                          <div className={styles.rowActions}>
                            <button
                              type="button"
                              className={styles.smallBtn}
                              onClick={() => editTopic(topic)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              onClick={() => deleteTopic(topic)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <aside className={styles.side}>
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>{form.id ? "Edit topic" : "Add topic"}</h2>
                <p>Faculty-defined curriculum topic.</p>
              </div>
              {form.id && (
                <button type="button" className={styles.ghostBtn} onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>

            <form className={styles.form} onSubmit={saveTopic}>
              <label className={styles.field}>
                <span>Title</span>
                <input
                  value={form.title}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, title: event.target.value }))
                  }
                  placeholder="e.g. Data Structures"
                  required
                />
              </label>

              <div className={styles.formRow}>
                <label className={styles.field}>
                  <span>Level</span>
                  <select
                    value={form.level}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        level: event.target.value as CurriculumLevel,
                      }))
                    }
                  >
                    {CURRICULUM_LEVELS.map((level) => (
                      <option key={level.value} value={level.value}>
                        {level.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  <span>Sequence</span>
                  <input
                    type="number"
                    min={1}
                    value={form.sortOrder}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        sortOrder: Number(event.target.value),
                      }))
                    }
                  />
                </label>
              </div>

              <label className={styles.field}>
                <span>Related subject</span>
                <select
                  value={form.courseId}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, courseId: event.target.value }))
                  }
                >
                  <option value="">General curriculum topic</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.code} — {course.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span>Description</span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, description: event.target.value }))
                  }
                  placeholder="What this topic covers"
                />
              </label>

              <button type="submit" className={styles.primaryBtn} disabled={saving}>
                {saving ? "Saving…" : form.id ? "Save topic" : "Add topic"}
              </button>
            </form>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Prerequisite links</h2>
                <p>“Prerequisite → topic” pairs. Cycles are rejected.</p>
              </div>
            </div>

            <form className={styles.prereqForm} onSubmit={addPrerequisite}>
              <label className={styles.field}>
                <span>Prerequisite</span>
                <select value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
                  <option value="">Choose a topic</option>
                  {sortedTopics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                <span>Topic that depends on it</span>
                <select value={targetId} onChange={(event) => setTargetId(event.target.value)}>
                  <option value="">Choose a topic</option>
                  {sortedTopics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.title}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className={styles.secondaryBtn} disabled={saving}>
                Add prerequisite
              </button>
            </form>

            <div className={styles.edgeList}>
              {edges.length === 0 ? (
                <p className={styles.muted}>No prerequisites yet.</p>
              ) : (
                edges.map((edge) => {
                  const source = topicById.get(edge.source_topic_id);
                  const target = topicById.get(edge.target_topic_id);
                  if (!source || !target) return null;
                  return (
                    <div key={edge.id} className={styles.edgeRow}>
                      <span>
                        <strong>{source.title}</strong> → <strong>{target.title}</strong>
                      </span>
                      <button
                        type="button"
                        className={styles.smallBtn}
                        onClick={() => deletePrerequisite(edge)}
                      >
                        Remove
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
