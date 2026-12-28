// The square cards of the + Add windows (Creations, Sources, Bibliography): an icon, a name and a
// short line, centred, three in a row (on a phone, too narrow for squares, three cards of one height).

export function ChoiceCards({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-3 gap-2">{children}</div>;
}

export function ChoiceCard(props: { icon: React.ReactNode; label: string; hint: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      className="flex min-w-0 flex-col items-center gap-1.5 rounded-lg border border-dust bg-surface px-2 pb-2 pt-4 text-center hover:border-accent2 hover:bg-softer disabled:opacity-60 sm:aspect-square sm:pt-[34px]"
    >
      <span className="shrink-0">{props.icon}</span>
      <span className="text-[14px] font-medium leading-tight">{props.label}</span>
      <span className="font-body text-[12px] leading-snug text-sage">{props.hint}</span>
    </button>
  );
}
