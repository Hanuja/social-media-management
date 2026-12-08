import { motion } from 'framer-motion'
import { Inbox, AlertTriangle } from 'lucide-react'

export function Card({ className = '', children, hover = false }) {
  return (
    <div
      className={`rounded-2xl border border-line/80 bg-surface shadow-card ${
        hover ? 'transition-shadow hover:shadow-card-hover' : ''
      } ${className}`}
    >
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, action }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
      <div>
        <h3 className="text-sm font-bold text-ink-1">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-ink-2">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function Badge({ children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${className}`}>
      {children}
    </span>
  )
}

export function Spinner({ className = 'h-5 w-5' }) {
  return <div className={`animate-spin rounded-full border-2 border-line border-t-primary ${className}`} />
}

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-sm text-ink-2">
      <Spinner /> {label}
    </div>
  )
}

export function EmptyState({ title = 'Nothing here yet', hint }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-hover text-ink-1">
        <Inbox className="h-5 w-5" />
      </div>
      <p className="text-sm font-semibold text-ink-2">{title}</p>
      {hint && <p className="max-w-xs text-xs text-ink-2">{hint}</p>}
    </div>
  )
}

export function ErrorState({ message = 'Something went wrong', onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-hover text-ink-1">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <p className="text-sm font-semibold text-ink-2">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-surface ring-1 ring-inset ring-primary transition hover:bg-hover hover:text-ink-1 active:bg-active"
        >
          Retry
        </button>
      )}
    </div>
  )
}

export function SectionLoader({ lines = 3 }) {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: lines }).map((_, i) => (
        <motion.div
          key={i}
          className="h-12 animate-pulse rounded-xl bg-background"
          initial={{ opacity: 0.4 }}
          animate={{ opacity: [0.4, 0.8, 0.4] }}
          transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </div>
  )
}
