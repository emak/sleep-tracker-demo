import type { ComponentProps, ReactNode } from 'react';

export const FORM_CONTROL_CLASS = 'mt-1 w-full rounded border border-slate-300 px-3 py-2';
export const SUBMIT_BUTTON_CLASS =
  'rounded bg-slate-900 text-white px-4 py-2 disabled:opacity-50';
export const ERROR_MESSAGE_CLASS = 'text-red-600 text-sm';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm text-ink-muted">{label}</span>
      {children}
    </label>
  );
}

export function FormInput({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      {...props}
      className={`${FORM_CONTROL_CLASS}${className ? ` ${className}` : ''}`}
    />
  );
}

export function FormSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      {...props}
      className={`${FORM_CONTROL_CLASS}${className ? ` ${className}` : ''}`}
    />
  );
}

export function FormTextarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      {...props}
      className={`${FORM_CONTROL_CLASS}${className ? ` ${className}` : ''}`}
    />
  );
}

export function ErrorMessage({
  error,
  className = '',
}: {
  error: string | null;
  className?: string;
}) {
  if (!error) return null;
  return <p className={`${ERROR_MESSAGE_CLASS}${className ? ` ${className}` : ''}`}>{error}</p>;
}

export function SubmitButton({
  children,
  className,
  type = 'submit',
  ...props
}: ComponentProps<'button'>) {
  return (
    <button
      {...props}
      type={type}
      className={`${SUBMIT_BUTTON_CLASS}${className ? ` ${className}` : ''}`}
    >
      {children}
    </button>
  );
}
