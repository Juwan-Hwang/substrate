/**
 * @substrate-platform/ui — React components ported from Zephyr.
 * Uses shadcn/ui patterns (cva + Radix Slot) for variant management.
 */

import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react';

export type PrimitiveProps = {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

type DivProps = Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className' | 'style'>;

/** Join class names, skipping empty values (avoids stray whitespace in the DOM). */
function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

// ── Button (shadcn/ui pattern: cva + Radix Slot) ───────────────────

export const buttonVariants = cva('btn', {
  variants: {
    variant: {
      ghost: 'btn-ghost',
      accent: 'btn-accent',
      danger: 'btn-danger',
      warning: 'btn-warning',
      success: 'btn-success',
      primary: 'btn-primary',
    },
    size: {
      default: '',
      sm: 'btn-sm',
      lg: 'btn-lg',
      icon: 'btn-icon',
    },
  },
  defaultVariants: {
    variant: 'ghost',
    size: 'default',
  },
});

export type ButtonProps = PrimitiveProps &
  Omit<ComponentPropsWithoutRef<'button'>, 'children' | 'className' | 'style'> &
  VariantProps<typeof buttonVariants> & {
    /** Render the single child element instead of a `<button>` (Radix Slot). */
    asChild?: boolean;
    /** Marks the button as busy: sets `aria-busy` and disables interaction. */
    busy?: boolean;
  };

/** Variant names accepted by {@link Button}. */
export type ButtonVariant = VariantProps<typeof buttonVariants>['variant'];

export const Button = ({
  children,
  className,
  variant,
  size,
  asChild = false,
  disabled,
  busy,
  type,
  ...props
}: ButtonProps) => {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      type={asChild ? undefined : (type ?? 'button')}
      className={buttonVariants({ variant, size, className })}
      disabled={disabled || busy || undefined}
      aria-busy={busy || undefined}
      {...props}
    >
      {children}
    </Comp>
  );
};

export type BoxProps = PrimitiveProps & DivProps;

export const Box = ({ children, className, style, ...props }: BoxProps) => (
  <div className={className} style={style} {...props}>
    {children}
  </div>
);

export const Stack = ({ children, className, style, ...props }: BoxProps) => (
  <div
    className={className}
    style={{ display: 'flex', flexDirection: 'column', ...style }}
    {...props}
  >
    {children}
  </div>
);

/** Props accepted by {@link GlassCard}. */
export type GlassCardProps = BoxProps;

export const GlassCard = ({ children, className, style, ...props }: GlassCardProps) => (
  <div className={cx('substrate-glass-card', className)} style={style} {...props}>
    {children}
  </div>
);

type SwitchBaseProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  disabled?: boolean;
  name?: string;
  id?: string;
};

/**
 * A switch must have an accessible name (WCAG 4.1.2) — enforced by the type:
 * pass a visible `label`, an `aria-label`, or an `aria-labelledby` id.
 */
export type SwitchProps = SwitchBaseProps &
  (
    | { label: ReactNode; 'aria-label'?: never; 'aria-labelledby'?: never }
    | { 'aria-label': string; label?: never; 'aria-labelledby'?: never }
    | { 'aria-labelledby': string; label?: never; 'aria-label'?: never }
  );

export const Switch = ({
  checked,
  onChange,
  className,
  disabled,
  name,
  id,
  label,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: SwitchProps) => (
  <label className={cx('substrate-ios-switch', className)}>
    <input
      type="checkbox"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      checked={checked}
      disabled={disabled}
      name={name}
      id={id}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span className="substrate-switch-slider" aria-hidden="true" />
    {label !== undefined && <span className="substrate-switch-label">{label}</span>}
  </label>
);

export type BadgeProps = PrimitiveProps & {
  variant?: 'default' | 'accent' | 'danger' | 'warning' | 'success';
};

export const Badge = ({ children, className, variant = 'default' }: BadgeProps) => (
  <span className={cx('substrate-badge', `substrate-badge-${variant}`, className)}>{children}</span>
);
