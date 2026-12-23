import { Download, Trash2 } from "lucide-react";
import type { ReviewComment, ReviewTarget } from "../types";
import { useModalDialog } from "../lib/useModalDialog";
import { ui, useUiLanguage } from "../lib/interfaceLanguage";

/** A comment stores its target in English, because the exported list is read by an agent. Here the speaker reads "Row 2 cell 3" in their own language. */
function targetName(label: string) {
  const numbers = label.match(/\d+/g) ?? [];
  if (numbers.length > 2) return label;
  let seen = 0;
  return ui(label.replace(/\d+/g, () => (seen++ ? "{m}" : "{n}")), { n: numbers[0] ?? "", m: numbers[1] ?? "" });
}

export function ReviewPanel({
  comments,
  current,
  target,
  value,
  onValueChange,
  onAdd,
  onDelete,
  onExport,
  onClose,
}: {
  comments: ReviewComment[];
  current: number;
  target: ReviewTarget;
  value: string;
  onValueChange: (value: string) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  onExport: () => void;
  onClose: () => void;
}) {
  const language = useUiLanguage();
  const { containerRef, titleId } = useModalDialog<HTMLElement>(onClose, { modal: false });
  const slideComments = comments.filter((comment) => comment.slideIndex === current);
  return (
    <aside ref={containerRef} className="floating-panel review-panel" role="dialog" lang={language} aria-labelledby={titleId} data-wheel-nav-ignore>
      <div className="panel-header">
        <div>
          <p id={titleId}>{ui("Review")}</p>
          <span className="panel-subtitle">{ui("Slide {n}", { n: current + 1 })} · {targetName(target.label)}</span>
        </div>
        <button className="icon-button" type="button" aria-label={ui("Export review comments")} title={ui("Export review comments")} onClick={onExport}>
          <Download aria-hidden="true" />
        </button>
      </div>

      <textarea
        aria-label={ui("Review comment")}
        placeholder={ui("Add a precise revision note...")}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
      />
      <button className="panel-primary-button" type="button" disabled={!value.trim()} onClick={onAdd}>
        {ui("Add comment")}
      </button>

      <div className="review-list">
        {slideComments.length ? (
          slideComments.map((comment) => (
            <article className="review-item" key={comment.id}>
              <div>
                <p>{targetName(comment.targetLabel)}</p>
                <time>{new Date(comment.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</time>
              </div>
              <p>{comment.text}</p>
              <button type="button" aria-label={ui("Delete comment")} title={ui("Delete comment")} onClick={() => onDelete(comment.id)}>
                <Trash2 aria-hidden="true" />
              </button>
            </article>
          ))
        ) : (
          <p className="empty-panel-note">{ui("No comments on this slide.")}</p>
        )}
      </div>
    </aside>
  );
}
