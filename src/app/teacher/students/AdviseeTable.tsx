"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { AdviseeSection, AdviseeStudent } from "@/lib/advisee";
import styles from "./adviseeTable.module.css";

type Props = {
  students: AdviseeStudent[];
  sections: AdviseeSection[];
};

function formatDate(value: string | null) {
  if (!value) return "No activity yet";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const tierClass: Record<string, string> = {
  early: styles.tierEarly,
  partial: styles.tierPartial,
  substantial: styles.tierSubstantial,
  near_complete: styles.tierNear,
};

export default function AdviseeTable({ students, sections }: Props) {
  const [query, setQuery] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return students.filter((student) => {
      if (sectionFilter && !student.sectionCodes.includes(sectionFilter)) return false;
      if (!needle) return true;
      return (
        student.fullName.toLowerCase().includes(needle) ||
        student.email.toLowerCase().includes(needle)
      );
    });
  }, [query, sectionFilter, students]);

  return (
    <div className={styles.wrapper}>
      <div className={styles.toolbar}>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name or email"
          className={styles.search}
          aria-label="Search advisees"
        />
        <select
          value={sectionFilter}
          onChange={(event) => setSectionFilter(event.target.value)}
          className={styles.select}
          aria-label="Filter by section"
        >
          <option value="">All sections</option>
          {sections.map((section) => (
            <option key={section.id} value={section.sectionCode}>
              {section.sectionCode} · {section.courseCode}
            </option>
          ))}
        </select>
        <span className={styles.count}>{filtered.length} students</span>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.empty}>No advisees match this filter.</div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Student</th>
                <th>Section / Subject</th>
                <th>Topic progress</th>
                <th>Curriculum</th>
                <th>Grade / Status</th>
                <th>Last activity</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((student) => (
                <tr key={student.id}>
                  <td>
                    <div className={styles.studentCell}>
                      <span className={styles.avatar}>
                        {student.fullName
                          .split(" ")
                          .map((part) => part[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </span>
                      <div>
                        <strong>{student.fullName}</strong>
                        <small>{student.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className={styles.chips}>
                      {student.courses.map((course) => (
                        <span key={`${course.courseId}-${course.sectionId}`} className={styles.chip}>
                          {course.code} · {course.sectionCode}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <div className={styles.progressCell}>
                      <div className={styles.progressTop}>
                        <strong>{student.progressPercent}%</strong>
                        <span className={tierClass[student.tier.key] ?? ""}>
                          {student.tier.shortLabel}
                        </span>
                      </div>
                      <div className={styles.track}>
                        <span style={{ width: `${student.progressPercent}%` }} />
                      </div>
                      <small>
                        {student.completedTopics}/{student.totalTopics} topics completed
                      </small>
                    </div>
                  </td>
                  <td>
                    <div className={styles.progressCell}>
                      <div className={styles.progressTop}>
                        <strong>{student.curriculumPercent}%</strong>
                      </div>
                      <div className={styles.track}>
                        <span style={{ width: `${student.curriculumPercent}%` }} />
                      </div>
                      <small>
                        {student.curriculumCompleted}/{student.curriculumTotal} topics
                      </small>
                    </div>
                  </td>
                  <td>
                    <div className={styles.gradeCell}>
                      {student.courses.map((course) => (
                        <span key={`${course.courseId}-grade`}>
                          <strong>{course.code}: {course.grade ?? "—"}</strong>
                          <small>{course.status ?? "in progress"}</small>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className={styles.muted}>{formatDate(student.lastActivity)}</td>
                  <td>
                    <Link href={`/teacher/students/${student.id}`} className={styles.link}>
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
