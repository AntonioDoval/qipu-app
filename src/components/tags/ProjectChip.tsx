import { ProjectIcon } from '@/components/ui/icons';

/** A project as a button: a folder and square corners, so it is not taken for a tag (round, filled). */
export function ProjectChip({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={name}
      className="inline-flex min-w-0 max-w-full items-center gap-[5px] border border-dust py-px pl-1.5 pr-2 font-body text-[12px] leading-snug text-ink hover:border-stone"
    >
      <ProjectIcon size={13} className="shrink-0 text-sage" aria-hidden />
      <span className="truncate">{name}</span>
    </button>
  );
}
