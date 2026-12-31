"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import styles from "./CharacterIdHelp.module.css";

type CharacterIdHelpProps = {
  privacyText?: string;
  defaultOpen?: boolean;
  showToggle?: boolean;
};

export function CharacterIdHelp({
  privacyText = "Public hashed ID only (not your character name). No API key or password. Saved in this browser.",
  defaultOpen = false,
  showToggle = true,
}: CharacterIdHelpProps) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div className={styles.wrap}>
      <div className={styles.privacyRow}>
        <span className={styles.privacyNote}>{privacyText}</span>
        {showToggle && (
          <button
            type="button"
            className={styles.toggleBtn}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((prev) => !prev)}
          >
            <Icon name="info" size="xs" aria-hidden="true" />
            <span>{open ? "Hide steps" : "Where do I find my ID?"}</span>
          </button>
        )}
      </div>
      {showToggle && open && (
        <ol id={panelId} className={styles.steps}>
          <li>Open IdleMMO <strong>Settings &gt; Account</strong>.</li>
          <li>Enable <strong>Show Hashed Identifiers</strong>.</li>
          <li>Open your character profile and copy the <strong>Hashed ID</strong> under Birth Date (or paste the profile link containing it).</li>
        </ol>
      )}
    </div>
  );
}
