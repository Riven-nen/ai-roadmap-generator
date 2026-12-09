"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import styles from "./exams.module.css";

export default function ReopenExamButton({
  quizId,
  userId,
  studentName,
}: {
  quizId: string;
  userId: string;
  studentName: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleReopen = async () => {
    setError(null);
    setBusy(true);

    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("reopen_final_exam", {
      p_quiz_id: quizId,
      p_user_id: userId,
    });

    setBusy(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    startTransition(() => router.refresh());
  };

  const disabled = busy || isPending;

  return (
    <div className={styles.reopenCell}>
      <button
        type="button"
        className={styles.reopenBtn}
        onClick={handleReopen}
        disabled={disabled}
        aria-label={`Reopen the final exam for ${studentName}`}
      >
        {disabled ? "Reopening…" : "Reopen"}
      </button>
      {error && <span className={styles.reopenError}>{error}</span>}
    </div>
  );
}
