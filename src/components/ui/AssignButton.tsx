interface AssignButtonProps {
  assignedTo: string | null;
  onClick: () => void;
}

export function AssignButton({ assignedTo, onClick }: AssignButtonProps) {
  const assigned = assignedTo !== null;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-10 rounded-md border bg-elevated px-4 text-[13px] font-medium whitespace-nowrap transition-[border-color,color,background-color,transform] duration-(--duration-fast) ease-out active:scale-[0.98] motion-reduce:active:scale-100 ${
        assigned ? 'border-accent text-accent hover:bg-accent/8' : 'border-line text-fg hover:border-fg-muted hover:bg-line/40'
      }`}
    >
      {/* Keyed, so the new label fades in when the state changes. */}
      <span key={assigned ? 'assigned' : 'unassigned'} className="inline-block animate-fade-in motion-reduce:animate-none">
        {assigned ? (
          <>
            Assigned to {assignedTo} <span aria-hidden="true">✓</span>
          </>
        ) : (
          'Assign to Me'
        )}
      </span>
    </button>
  );
}
