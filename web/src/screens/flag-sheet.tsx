// The flag sheet: a review comment and a test for one group, each with a copy button. Nothing is posted.
import { Check, Copy, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flagComment, flagTest } from "../flag/index.ts";
import type { FlagInput } from "../flag/index.ts";

function CopyButton({ text, what }: { text: string; what: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setState("copied"),
      () => setState("failed"),
    );
  return (
    <>
      <button type="button" className="btn" onClick={() => void copy()}>
        {state === "copied" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        {state === "copied" ? "Copied" : `Copy ${what}`}
      </button>
      <span className="sr-only" aria-live="polite">
        {state === "copied" ? `${what} copied` : state === "failed" ? "Copy was not allowed; select the text instead" : ""}
      </span>
    </>
  );
}

export function FlagSheet({ input, onClose }: { input: FlagInput; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const comment = flagComment(input);
  const test = flagTest(input);

  // Removing the element on unmount ends the modal state, so there is nothing to clean up.
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="sheet-title" onClose={onClose}>
      <header className="sheet-head">
        <h2 id="sheet-title">Flag this change</h2>
        <button type="button" className="btn btn-quiet sheet-close" aria-label="Close" onClick={() => dialog.current?.close()}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <p className="dim sheet-note">
        Unsaid does not post anything. Copy the comment into your review, and the test into the repo.
      </p>
      <section className="sheet-part" aria-labelledby="sheet-comment">
        <div className="sheet-part-head">
          <h3 id="sheet-comment">Review comment</h3>
          <CopyButton text={comment} what="comment" />
        </div>
        <pre tabIndex={0} aria-labelledby="sheet-comment">{comment}</pre>
      </section>
      <section className="sheet-part" aria-labelledby="sheet-test">
        <div className="sheet-part-head">
          <h3 id="sheet-test">Test that pins main's answer</h3>
          {test && <CopyButton text={test} what="test" />}
        </div>
        {test ? (
          <pre tabIndex={0} aria-labelledby="sheet-test">{test}</pre>
        ) : (
          <p className="dim">No test: main did not return or throw on this input, so there is no answer to pin.</p>
        )}
      </section>
    </dialog>
  );
}
