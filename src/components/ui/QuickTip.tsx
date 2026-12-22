// A small label that shows under an icon button almost at once (the browser's own tooltip takes
// about a second). The button inside keeps its aria-label and must not set `title`, or both show.

export function QuickTip({ label, children, align = 'center', wide = false }: { label: string; children: React.ReactNode; align?: 'left' | 'center' | 'right'; wide?: boolean }) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none invisible absolute top-full z-50 mt-1.5 rounded-md bg-ink px-2 py-0.5 text-[11.5px] text-paper opacity-0 transition-[opacity,visibility] delay-0 duration-75 group-hover/tip:visible group-hover/tip:opacity-100 group-hover/tip:delay-150 group-has-[:focus-visible]/tip:visible group-has-[:focus-visible]/tip:opacity-100 group-has-[[aria-expanded=true]]/tip:!invisible ${
          wide ? 'w-52 whitespace-normal' : 'whitespace-nowrap'
        } ${align === 'left' ? 'left-0' : align === 'right' ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}
      >
        {label}
      </span>
    </span>
  );
}
