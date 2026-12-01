"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { CurriculumTopicState } from "@/lib/curriculum";
import styles from "./knowledgeMap.module.css";

export type CurriculumNodeData = {
  topic: CurriculumTopicState;
  onClick: (topic: CurriculumTopicState) => void;
};

const statusText: Record<CurriculumTopicState["status"], string> = {
  completed: "Completed",
  in_progress: "In progress",
  available: "Available",
  locked: "Locked",
};

export default function CurriculumNode({ data }: NodeProps) {
  const { topic, onClick } = data as unknown as CurriculumNodeData;
  const statusClass =
    topic.status === "completed"
      ? styles.nodeCompleted
      : topic.status === "locked"
        ? styles.nodeLocked
        : topic.status === "in_progress"
          ? styles.nodeProgress
          : styles.nodeAvailable;

  return (
    <div
      className={`${styles.node} ${statusClass}`}
      onClick={() => onClick(topic)}
      title={topic.title}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: "transparent", border: "none" }}
      />
      <div className={styles.nodeTop}>
        <span className={styles.levelBadge}>{topic.level}</span>
        <span className={styles.nodeStatus}>{statusText[topic.status]}</span>
      </div>
      <div className={styles.nodeTitle}>{topic.title}</div>
      {topic.course?.code ? (
        <div className={styles.nodeCourse}>{topic.course.code}</div>
      ) : (
        <div className={styles.nodeCourse}>General curriculum</div>
      )}
      <Handle
        type="source"
        position={Position.Right}
        style={{ background: "transparent", border: "none" }}
      />
    </div>
  );
}
