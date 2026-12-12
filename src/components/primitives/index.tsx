import React, { useEffect } from 'react';
import { Loader2, X } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[#2F75C3] dark:bg-[#2F71E3] text-white hover:opacity-90 border border-transparent',
    secondary:
      'bg-[#0A0A0C] text-white dark:bg-white dark:text-[#070708] hover:opacity-90 border border-transparent',
    outline:
      'bg-[#F7F8FA] dark:bg-[#141418] text-[#0A0A0C] dark:text-white border border-black/15 dark:border-white/15 hover:border-[#2F71E3]',
    ghost:
      'bg-transparent text-[#5F6368] dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/[0.06] hover:text-[#0A0A0C] dark:hover:text-white border border-transparent',
    danger:
      'bg-transparent text-rose-600 dark:text-rose-400 border border-rose-500/40 hover:bg-rose-500/10',
  };

  const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-xs font-medium',
    lg: 'px-5 py-2.5 text-sm font-medium',
  };

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F71E3] ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const Input: React.FC<InputProps> = ({ label, id, className = '', ...rest }) => {
  const field = (
    <input
      id={id}
      className={`w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3.5 py-2 text-sm text-[#0A0A0C] dark:text-white placeholder:text-[#5F6368] dark:placeholder:text-neutral-500 focus:outline-none focus:border-[#2F71E3] ${className}`}
      {...rest}
    />
  );

  if (!label) return field;
  return (
    <label htmlFor={id} className="block space-y-1.5">
      <span className="block text-xs font-medium text-[#5F6368] dark:text-neutral-400">{label}</span>
      {field}
    </label>
  );
};

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
}

export const Textarea: React.FC<TextareaProps> = ({ label, id, className = '', ...rest }) => {
  const field = (
    <textarea
      id={id}
      className={`w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3.5 py-2 text-sm text-[#0A0A0C] dark:text-white placeholder:text-[#5F6368] dark:placeholder:text-neutral-500 focus:outline-none focus:border-[#2F71E3] ${className}`}
      {...rest}
    />
  );

  if (!label) return field;
  return (
    <label htmlFor={id} className="block space-y-1.5">
      <span className="block text-xs font-medium text-[#5F6368] dark:text-neutral-400">{label}</span>
      {field}
    </label>
  );
};

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export const Select: React.FC<SelectProps> = ({ label, id, className = '', children, ...rest }) => {
  const field = (
    <select
      id={id}
      className={`rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3 py-2 text-xs text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#2F71E3] ${className}`}
      {...rest}
    >
      {children}
    </select>
  );

  if (!label) return field;
  return (
    <label htmlFor={id} className="block space-y-1.5">
      <span className="block text-xs font-medium text-[#5F6368] dark:text-neutral-400">{label}</span>
      {field}
    </label>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <section
    className={`rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#0D0D10] p-5 sm:p-6 ${className}`}
  >
    {children}
  </section>
);

export const StatusIndicator: React.FC<{
  tone: 'success' | 'warning' | 'error' | 'info' | 'neutral';
  label: string;
  showDot?: boolean;
  className?: string;
  testId?: string;
}> = ({ tone, label, showDot = true, className = '', testId }) => {
  const textTone: Record<typeof tone, string> = {
    success: 'text-emerald-700 dark:text-emerald-300',
    warning: 'text-amber-700 dark:text-amber-300',
    error: 'text-rose-700 dark:text-rose-300',
    info: 'text-[#2F75C3] dark:text-[#60A5FA]',
    neutral: 'text-[#5F6368] dark:text-neutral-400',
  };
  const dotTone: Record<typeof tone, string> = {
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    error: 'bg-rose-500',
    info: 'bg-[#2F71E3]',
    neutral: 'bg-neutral-400',
  };

  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${textTone[tone]} ${className}`}
    >
      {showDot && <span aria-hidden="true" className={`w-2 h-2 rounded-full shrink-0 ${dotTone[tone]}`} />}
      <span>{label}</span>
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}> = ({ open, title, subtitle, onClose, children, maxWidthClass = 'max-w-lg' }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <div
        className={`w-full ${maxWidthClass} rounded-2xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#0D0D10] p-6 shadow-2xl ag-animate-in max-h-[88vh] overflow-y-auto`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-black/10 dark:border-white/[0.08] pb-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0A0A0C] dark:text-white">{title}</h2>
            {subtitle && (
              <p className="text-xs text-[#5F6368] dark:text-neutral-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 rounded-lg text-[#5F6368] dark:text-neutral-400 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="rounded-xl border border-dashed border-black/15 dark:border-white/15 px-6 py-8 text-center space-y-2">
    <p className="text-sm font-medium text-[#0A0A0C] dark:text-white">{title}</p>
    <p className="text-xs text-[#5F6368] dark:text-neutral-400 max-w-md mx-auto">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading workspace data...' }) => (
  <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#5F6368] dark:text-neutral-400">
    <Loader2 className="w-4 h-4 animate-spin text-[#2F71E3]" />
    <span>{label}</span>
  </div>
);

export const Toast: React.FC<{
  message: string | null;
  tone?: 'info' | 'success' | 'error';
  onDismiss?: () => void;
}> = ({ message, tone = 'info', onDismiss }) => {
  if (!message) return null;
  const borderTone =
    tone === 'error'
      ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200'
      : tone === 'success'
        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200'
        : 'border-[#2F71E3]/40 bg-[#2F71E3]/10 text-[#0A0A0C] dark:text-white';
  return (
    <div
      role="status"
      className={`rounded-xl border px-4 py-2.5 text-xs flex items-center justify-between gap-3 ${borderTone}`}
    >
      <span>{message}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="font-medium underline shrink-0 cursor-pointer">
          Dismiss
        </button>
      )}
    </div>
  );
};
