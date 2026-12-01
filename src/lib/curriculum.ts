export const CURRICULUM_LEVELS = [
  { value: "foundational", label: "Foundational" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
] as const;

export type CurriculumLevel = (typeof CURRICULUM_LEVELS)[number]["value"];

export type CurriculumTopic = {
  id: string;
  title: string;
  description: string | null;
  level: CurriculumLevel;
  course_id: string | null;
  sort_order: number;
  course?: { code: string; title: string } | null;
};

export type CurriculumEdge = {
  id: string;
  source_topic_id: string;
  target_topic_id: string;
};

export type CurriculumProgress = {
  topic_id: string;
  status: "in_progress" | "completed";
};

export type CurriculumStatus = "completed" | "in_progress" | "available" | "locked";

export type CurriculumTopicState = CurriculumTopic & {
  status: CurriculumStatus;
  prerequisites: CurriculumTopic[];
  missingPrerequisites: CurriculumTopic[];
  completedPrerequisites: CurriculumTopic[];
};

const LEVEL_ORDER: Record<CurriculumLevel, number> = {
  foundational: 0,
  intermediate: 1,
  advanced: 2,
};

export function levelLabel(level: CurriculumLevel) {
  return CURRICULUM_LEVELS.find((item) => item.value === level)?.label ?? level;
}

export function sortCurriculumTopics(topics: CurriculumTopic[]) {
  return [...topics].sort((a, b) => {
    const levelDiff = LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level];
    if (levelDiff !== 0) return levelDiff;
    const orderDiff = a.sort_order - b.sort_order;
    if (orderDiff !== 0) return orderDiff;
    return a.title.localeCompare(b.title);
  });
}

export function buildCurriculumMap(
  topics: CurriculumTopic[],
  edges: CurriculumEdge[],
  progress: CurriculumProgress[]
): CurriculumTopicState[] {
  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  const completed = new Set(
    progress.filter((row) => row.status === "completed").map((row) => row.topic_id)
  );
  const inProgress = new Set(
    progress.filter((row) => row.status === "in_progress").map((row) => row.topic_id)
  );
  const incoming = new Map<string, string[]>();

  for (const edge of edges) {
    if (!topicById.has(edge.source_topic_id) || !topicById.has(edge.target_topic_id)) {
      continue;
    }
    const list = incoming.get(edge.target_topic_id) ?? [];
    list.push(edge.source_topic_id);
    incoming.set(edge.target_topic_id, list);
  }

  return sortCurriculumTopics(topics).map((topic) => {
    const prerequisiteIds = incoming.get(topic.id) ?? [];
    const prerequisites = prerequisiteIds
      .map((id) => topicById.get(id))
      .filter((item): item is CurriculumTopic => Boolean(item));
    const missingPrerequisites = prerequisites.filter(
      (item) => !completed.has(item.id)
    );
    const completedPrerequisites = prerequisites.filter((item) =>
      completed.has(item.id)
    );

    let status: CurriculumStatus = "available";
    if (completed.has(topic.id)) {
      status = "completed";
    } else if (inProgress.has(topic.id)) {
      status = "in_progress";
    } else if (missingPrerequisites.length > 0) {
      status = "locked";
    }

    return {
      ...topic,
      status,
      prerequisites,
      missingPrerequisites,
      completedPrerequisites,
    };
  });
}

/**
 * Rule-based recommendation: a topic is recommended only when it is not yet
 * completed and every prerequisite is completed. Entry-level topics with no
 * prerequisites are recommended first when the student has no completions.
 */
export function getRecommendedTopics(states: CurriculumTopicState[], limit = 4) {
  return states
    .filter((topic) => topic.status === "available")
    .sort((a, b) => {
      const levelDiff = LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level];
      if (levelDiff !== 0) return levelDiff;
      const orderDiff = a.sort_order - b.sort_order;
      if (orderDiff !== 0) return orderDiff;
      return a.title.localeCompare(b.title);
    })
    .slice(0, limit);
}

export function getCurriculumStats(states: CurriculumTopicState[]) {
  const completed = states.filter((topic) => topic.status === "completed").length;
  const inProgress = states.filter((topic) => topic.status === "in_progress").length;
  const available = states.filter((topic) => topic.status === "available").length;
  const locked = states.filter((topic) => topic.status === "locked").length;
  const percent =
    states.length > 0 ? Math.round((completed / states.length) * 100) : 0;

  return {
    total: states.length,
    completed,
    inProgress,
    available,
    locked,
    percent,
  };
}

export function topicPrerequisiteLabel(topic: CurriculumTopicState) {
  if (topic.prerequisites.length === 0) return "No prerequisites";
  if (topic.missingPrerequisites.length === 0) {
    return `Prerequisites complete: ${topic.prerequisites
      .map((item) => item.title)
      .join(", ")}`;
  }
  return `Waiting on: ${topic.missingPrerequisites.map((item) => item.title).join(", ")}`;
}
