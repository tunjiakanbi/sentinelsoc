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
      className={`h-10 rounded-md border bg-elevated px-4 text-[13px] font-medium whitespace-nowrap transition-all duration-[120ms] ease-out ${
        assigned ? 'border-accent text-accent' : 'border-line text-fg hover:border-fg-muted'
      }`}
    >
      {assigned ? (
        <>
          Assigned to {assignedTo} <span aria-hidden="true">✓</span>
        </>
      ) : (
        'Assign to Me'
      )}
    </button>
  );
}
