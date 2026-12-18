'use client';

import { useTransition } from 'react';

/** A button that asks "are you sure?" and then runs a server action. */
export function ConfirmButton({
  action,
  confirm,
  label,
  className = 'btn btn-small',
}: {
  action: () => Promise<void>;
  confirm?: string;
  label: string;
  className?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(() => action());
      }}
    >
      {label}
    </button>
  );
}
