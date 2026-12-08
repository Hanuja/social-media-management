// Shared UI primitives — buttons, cards, inputs, modals, tables, states.
import { forwardRef, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Inbox, AlertTriangle, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'

// ---------- Buttons ----------

const btnVariants = {
  primary: 'bg-[#2563EB] text-white hover:bg-[#1D4ED8] shadow-sm',
  secondary: 'bg-[#06B6D4] text-white hover:bg-[#0891B2] shadow-sm',
  flag: 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] hover:bg-[#DBEAFE] font-semibold',
  outline: 'border border-[#E5E7EB] bg-white text-[#111827] hover:border-[#60A5FA] hover:bg-[#F8FAFC]',
  ghost: 'text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#111827]',
  danger: 'bg-[#DC4545] text-white hover:bg-red-600',
}

export function Button({ variant = 'primary', size = 'md', loading, icon: Icon, className = '', children, disabled, ...props }) {
  const sizes = {
    sm: 'px-3.5 py-2 text-[14px]',
    md: 'px-4 py-2.5 text-[14px] sm:text-[15px]',
    lg: 'px-5 py-3 text-[15px]',
  }
  return (
    <motion.button
      whileTap={{ scale: 0.98 }}
      whileHover={{ y: -1 }}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${btnVariants[variant] || btnVariants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
      {children}
    </motion.button>
  )
}

// ---------- Cards ----------

export function Card({ className = '', children, hover = false }) {
  return (
    <div className={`rounded-2xl border border-[#E5E7EB] bg-white shadow-[var(--shadow-card)] ${hover ? 'transition-all duration-200 hover:-translate-y-0.5 hover:border-[#60A5FA]/60 hover:shadow-[var(--shadow-card-hover)]' : ''} ${className}`}>
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] px-6 py-4 ${className}`}>
      <div>
        <h3 className="text-[16px] sm:text-[18px] font-semibold leading-snug text-[#111827]">{title}</h3>
        {subtitle && <p className="mt-1 text-[13px] sm:text-[14px] leading-relaxed text-[#6B7280]">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

// ---------- Badge / chips ----------

export function Badge({ children, tone = 'slate', className = '' }) {
  const tones = {
    slate: 'bg-[#F8FAFC] text-[#6B7280] border-[#E5E7EB]',
    navy: 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]',
    flag: 'bg-[#ECFEFF] text-[#0891B2] border-[#A5F3FC]',
    green: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
    red: 'bg-rose-50 text-[#DC4545] border-rose-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    blue: 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[13px] font-medium ${tones[tone] || tones.slate} ${className}`}>
      {children}
    </span>
  )
}

// ---------- Form fields ----------

export function Field({ label, error, hint, required, children }) {
  return (
    <label className="block">
      {label && (
        <span className="mb-1.5 block text-[14px] font-semibold text-[#111827]">
          {label} {required && <span className="text-[#DC4545]">*</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1.5 block text-[13px] leading-snug text-[#6B7280]">{hint}</span>}
      {error && <span className="mt-1.5 block text-[13px] font-medium text-[#DC4545]">{error}</span>}
    </label>
  )
}

const inputCls =
  'w-full rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-[15px] leading-normal text-[#111827] placeholder:text-[#9CA3AF] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#60A5FA]/30'

export const Input = forwardRef(function Input({ className = '', ...props }, ref) {
  return <input ref={ref} className={`${inputCls} ${className}`} {...props} />
})

export const Textarea = forwardRef(function Textarea({ className = '', ...props }, ref) {
  return <textarea ref={ref} className={`${inputCls} min-h-[120px] resize-y ${className}`} {...props} />
})

export const Select = forwardRef(function Select({ className = '', children, ...props }, ref) {
  return (
    <select ref={ref} className={`${inputCls} appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%2214%22%20height%3D%2214%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%236B7280%22%20stroke-width%3D%222.2%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22/%3E%3C/svg%3E')] bg-[position:right_0.9rem_center] bg-no-repeat pr-10 ${className}`} {...props}>
      {children}
    </select>
  )
})

export function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-3"
    >
      <span className={`relative h-6 w-11 rounded-full transition-colors ${checked ? 'bg-[#2563EB]' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
      {label && <span className="text-[15px] font-medium text-[#111827]">{label}</span>}
    </button>
  )
}

// ---------- Modal / Confirm ----------

export function Modal({ open, onClose, title, subtitle, children, wide = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#111827]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={(e) => e.target === e.currentTarget && onClose?.()}
        >
          <motion.div
            ref={ref}
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#E5E7EB] bg-white shadow-2xl sm:rounded-2xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
          >
            <div className="flex items-start justify-between border-b border-[#E5E7EB] px-6 py-4">
              <div>
                <h3 className="text-[18px] font-bold text-[#111827]">{title}</h3>
                {subtitle && <p className="mt-1 text-[14px] text-[#6B7280]">{subtitle}</p>}
              </div>
              <button onClick={onClose} className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#111827]" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-5 text-[15px] text-[#111827]">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger = false, loading }) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-[15px] leading-relaxed text-[#6B7280]">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  )
}

// ---------- States ----------

export function Spinner({ className = 'h-5 w-5' }) {
  return <Loader2 className={`animate-spin text-[#2563EB] ${className}`} />
}

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-[15px] text-[#6B7280]">
      <Spinner /> {label}
    </div>
  )
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-xl bg-slate-200/70 ${className}`} />
}

export function TableSkeleton({ rows = 5, cols = 5 }) {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-3">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className={`h-10 flex-1 ${c === 0 ? 'max-w-[30%]' : ''}`} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ title = 'Nothing here yet', hint, action, icon: Icon = Inbox }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
        <Icon className="h-6 w-6" />
      </div>
      <div>
        <p className="text-[16px] font-semibold text-[#111827]">{title}</p>
        {hint && <p className="mx-auto mt-1.5 max-w-md text-[14px] leading-relaxed text-[#6B7280]">{hint}</p>}
      </div>
      {action}
    </div>
  )
}

export function ErrorState({ message = 'Something went wrong', onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-[#DC4545]">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <p className="text-[16px] font-semibold text-[#111827]">{message}</p>
      {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Retry</Button>}
    </div>
  )
}

// ---------- Pagination ----------

export function Pagination({ page, limit, total, onChange }) {
  const pages = Math.max(1, Math.ceil((total || 0) / limit))
  if (pages <= 1) return null
  const go = (p) => onChange(Math.min(pages, Math.max(1, p)))
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] px-5 py-3.5 text-[14px] text-[#6B7280]">
      <span>{total} record{total === 1 ? '' : 's'} · Page {page} of {pages}</span>
      <div className="flex items-center gap-1">
        <button onClick={() => go(page - 1)} disabled={page <= 1}
          className="rounded-lg p-2 hover:bg-[#F8FAFC] disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
        {Array.from({ length: Math.min(5, pages) }, (_, i) => {
          const p = Math.max(1, Math.min(pages - 4, page - 2)) + i
          if (p > pages) return null
          return (
            <button key={p} onClick={() => go(p)}
              className={`rounded-lg px-3 py-1.5 text-[14px] font-semibold ${p === page ? 'bg-[#2563EB] text-white' : 'text-[#111827] hover:bg-[#F8FAFC]'}`}>
              {p}
            </button>
          )
        })}
        <button onClick={() => go(page + 1)} disabled={page >= pages}
          className="rounded-lg p-2 hover:bg-[#F8FAFC] disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  )
}

// ---------- Misc ----------

export function Avatar({ name = '', src, size = 'md' }) {
  const sizes = { sm: 'h-9 w-9 text-[13px]', md: 'h-10 w-10 text-[14px]', lg: 'h-14 w-14 text-[18px]', xl: 'h-16 w-16 text-[20px]' }
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'
  if (src) return <img src={src} alt={name} className={`rounded-full object-cover ${sizes[size] || sizes.md}`} />
  return (
    <div className={`flex items-center justify-center rounded-full bg-[#2563EB] font-bold text-white ${sizes[size] || sizes.md}`}>
      {ini}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[26px] sm:text-[30px] font-bold leading-tight tracking-tight text-[#111827]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[15px] leading-relaxed text-[#6B7280]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  )
}

export function StatCard({ icon: Icon, label, value, sub, tone = 'navy', trend }) {
  const tones = {
    navy: 'bg-[#EFF6FF] text-[#2563EB]',
    flag: 'bg-[#ECFEFF] text-[#06B6D4]',
    green: 'bg-emerald-50 text-[#16A36A]',
    red: 'bg-rose-50 text-[#DC4545]',
    amber: 'bg-amber-50 text-amber-600',
    blue: 'bg-[#EFF6FF] text-[#2563EB]',
  }
  return (
    <Card hover className="p-5">
      <div className="flex items-start justify-between">
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${tones[tone] || tones.navy}`}>
          <Icon className="h-5 w-5" />
        </div>
        {trend}
      </div>
      <p className="mt-3.5 text-[26px] font-bold tracking-tight text-[#111827]">{value}</p>
      <p className="mt-1 text-[15px] font-medium text-[#111827]">{label}</p>
      {sub && <p className="mt-1 text-[13px] text-[#6B7280]">{sub}</p>}
    </Card>
  )
}

export const chartTooltipStyle = {
  borderRadius: 12,
  border: '1px solid #E5E7EB',
  backgroundColor: '#FFFFFF',
  color: '#111827',
  fontSize: 13,
  boxShadow: '0 8px 24px rgba(17, 24, 39, 0.08)',
}

export function ChartHatch({ id, color = '#60A5FA' }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill="#EFF6FF" />
      <line x1="0" y1="0" x2="0" y2="6" stroke={color} strokeWidth="2" strokeOpacity="0.45" />
    </pattern>
  )
}

export function PageTransition({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}
