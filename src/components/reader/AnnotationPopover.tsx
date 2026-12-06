"use client";

// What a click on an annotation opens: change color, tags (own + inherited from the item),
// make a note from it (or open the notes made from it), copy with citation, delete.
// For a comment, also its words (typed right here) and how it shows: text on the page or an icon.

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, Link2, MessageSquare, PenLine, Trash2, Type, X } from "lucide-react";
import type { Annotation, ColorSlot, PaletteSlot } from "@/data";
import { TagBadge, useTagColor } from "@/components/tags/TagBadge";
import { tagLabel, toTagPath } from "@/lib/tags";
import { FloatingPanel } from "./FloatingPanel";

export function AnnotationPopover(props: {
  annotation: Annotation;
  anchor: DOMRect;
  palette: PaletteSlot[];
  ownTags: string[];
  inheritedTags: string[];
  allTags: string[];
  onColor: (slot: ColorSlot) => void;
  /** Comments: their words, and text-on-the-page or icon. */
  onText: (text: string) => void;
  onShow: (show: "text" | "icon") => void;
  /** Just placed: the cursor goes straight into the text. */
  fresh: boolean;
  onTags: (paths: string[]) => void;
  onCopy: () => void;
  /** Add another piece of text to this highlight. */
  onContinue: () => void;
  notes: { id: string; title: string }[];
  onNewNote: () => void;
  onOpenNote: (id: string) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("reader");
  const tagColor = useTagColor();
  const [tag, setTag] = useState("");
  const a = props.annotation;

  const addTag = () => {
    const path = toTagPath(tag);
    if (
      !path ||
      props.ownTags.some((p) => p.toLowerCase() === path.toLowerCase())
    )
      return;
    props.onTags([...props.ownTags, path]);
    setTag("");
  };

  return (
    <FloatingPanel
      anchor={props.anchor}
      onClose={props.onClose}
      label={t("annotation")}
      width={300}
    >
      {a.kind === "highlight" && (
        <button
          type="button"
          onClick={props.onContinue}
          className="flex items-center gap-1.5 self-start rounded-md border border-dust px-2 py-1 text-[12.5px] hover:border-accent2 hover:bg-softer"
        >
          <Link2 size={13} strokeWidth={1.8} /> {t("continue")}
        </button>
      )}
      <div className="flex items-center gap-1.5">
        {props.palette.map((p, i) => (
          <button
            key={i}
            type="button"
            onClick={() => props.onColor((i + 1) as ColorSlot)}
            aria-pressed={a.color === i + 1}
            title={`${i + 1}${p.name ? ` · ${p.name}` : ""}`}
            aria-label={t("colorN", { n: i + 1 })}
            className="h-5 w-5 rounded-full border border-dust aria-pressed:ring-2 aria-pressed:ring-accent2 aria-pressed:ring-offset-1"
            style={{ background: p.color }}
          />
        ))}
        {props.palette[a.color - 1]?.name && (
          <span className="ml-1 truncate text-[12px] text-sage">
            {props.palette[a.color - 1].name}
          </span>
        )}
        <button
          type="button"
          onClick={props.onClose}
          aria-label={t("close")}
          className="ml-auto rounded p-0.5 text-stone hover:bg-sand hover:text-ink"
        >
          <X size={14} />
        </button>
      </div>

      {a.kind === "comment" ? (
        <>
          <textarea
            value={a.text ?? ""}
            onChange={(e) => props.onText(e.target.value)}
            autoFocus={props.fresh || !a.text}
            rows={3}
            placeholder={t("commentPlaceholder")}
            aria-label={t("commentText")}
            className="w-full resize-y rounded-md border border-dust bg-surface px-2 py-1.5 text-[13px] leading-snug outline-none placeholder:text-stone focus:border-accent2"
          />
          <div role="radiogroup" aria-label={t("commentShow")} className="flex gap-0.5 self-start rounded-md bg-sand p-0.5">
            {(["text", "icon"] as const).map((show) => {
              const on = a.position && "at" in a.position && a.position.show === show;
              const Icon = show === "text" ? Type : MessageSquare;
              return (
                <button
                  key={show}
                  type="button"
                  role="radio"
                  aria-checked={!!on}
                  onClick={() => !on && props.onShow(show)}
                  className="flex items-center gap-1 rounded px-2 py-0.5 text-[12px] text-sage aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-sm"
                >
                  <Icon size={12} strokeWidth={1.8} /> {t(show === "text" ? "showAsText" : "showAsIcon")}
                </button>
              );
            })}
          </div>
        </>
      ) : a.text ? (
        <p className="line-clamp-4 border-l-2 border-dust pl-2 text-[12.5px] text-sage">
          {a.text}
        </p>
      ) : (
        a.kind !== "highlight" && (
          <p className="text-[12.5px] italic text-sage">
            {t(`kind_${a.kind}`)}
          </p>
        )
      )}
      {a.locator && (
        <p className="font-mono text-[11px] text-stone">{a.locator}</p>
      )}

      <div className="flex flex-wrap items-center gap-1">
        {props.ownTags.map((p) => (
          <TagBadge
            key={p}
            path={p}
            color={tagColor(p)}
            onRemove={() => props.onTags(props.ownTags.filter((x) => x !== p))}
            removeLabel={t("removeTag", { tag: tagLabel(p) })}
          />
        ))}
        {props.inheritedTags.map((p) => (
          <span
            key={p}
            title={t("inherited")}
            className="rounded-full border border-dashed border-dust px-2 py-px text-[0.85em] text-stone"
          >
            {tagLabel(p)}
          </span>
        ))}
      </div>
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          addTag();
        }}
      >
        <input
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          list="qipu-annotation-tags"
          placeholder={t("addTag")}
          className="min-w-0 flex-1 rounded-md border border-dust bg-surface px-2 py-1 text-[12.5px] outline-none placeholder:text-stone focus:border-accent2"
        />
        <datalist id="qipu-annotation-tags">
          {props.allTags.map((p) => (
            <option key={p} value={tagLabel(p)} />
          ))}
        </datalist>
      </form>

      {props.notes.length > 0 && (
        <div className="flex flex-col gap-0.5">
          {props.notes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => props.onOpenNote(n.id)}
              className="flex items-center gap-1.5 rounded px-1 py-0.5 text-left text-[12.5px] hover:bg-softer"
            >
              <PenLine size={12} className="shrink-0 text-kind-note" />
              <span className="truncate">{n.title}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-1 border-t border-sand pt-2">
        <button
          type="button"
          onClick={props.onNewNote}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] hover:bg-sand"
        >
          <PenLine size={13} strokeWidth={1.7} /> {t("note")}
        </button>
        {(a.kind === "highlight" || a.kind === "comment") && (
          <button
            type="button"
            onClick={props.onCopy}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] hover:bg-sand"
          >
            <Copy size={13} strokeWidth={1.7} /> {t("copy")}
          </button>
        )}
        <button
          type="button"
          onClick={props.onDelete}
          className="ml-auto flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] text-danger hover:bg-sand"
        >
          <Trash2 size={13} strokeWidth={1.7} /> {t("delete")}
        </button>
      </div>
    </FloatingPanel>
  );
}
