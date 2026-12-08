import { useId, useLayoutEffect, useRef, useState } from 'react'
import { FaFacebook, FaInstagram, FaLinkedin, FaTiktok, FaYoutube } from 'react-icons/fa6'
import { Globe2, LoaderCircle, X } from 'lucide-react'
import { formatNumber } from '../../lib/utils'

export const PLATFORMS = {
  facebook: ['Facebook', FaFacebook, '#0866ff', '#eff6ff', 'Facebook Pages'],
  instagram: ['Instagram', FaInstagram, '#c02368', '#fff1f7', 'Instagram professional accounts'],
  youtube: ['YouTube', FaYoutube, '#e00000', '#fff1f1', 'YouTube channels'],
  tiktok: ['TikTok', FaTiktok, '#18181b', '#f3f4f6', 'TikTok accounts'],
  linkedin: ['LinkedIn', FaLinkedin, '#0a66c2', '#eff6ff', 'LinkedIn member profiles'],
}

export const platformName = (platform) => PLATFORMS[platform]?.[0] || platform
export const audienceName = (platform) => platform === 'youtube' ? 'Subscribers' : 'Followers'
export const contentName = (platform) => ['youtube', 'tiktok'].includes(platform) ? 'Videos' : 'Posts'
export const shortName = (platform) => ({ facebook: 'Reels', instagram: 'Reels', youtube: 'Shorts' })[platform]
export const hasMetrics = (account) => account.is_demo || (account.has_identity && account.last_synced_at)
export const canSync = (account) => !account.is_demo && account.has_identity && (
  account.status === 'connected' || (account.status === 'expired' && account.can_refresh)
)
export const canDisconnect = (account) => !account.is_demo && account.has_identity && ['connected', 'expired', 'error', 'pending'].includes(account.status)
export const panelClass = 'min-w-0 rounded-2xl border border-line bg-white shadow-card'

const statuses = {
  connected: ['Connected', 'bg-green-50 text-green-800'],
  disconnected: ['Disconnected', 'bg-slate-100 text-slate-700'],
  expired: ['Authorization expired', 'bg-amber-50 text-amber-800'],
  error: ['Connection error', 'bg-red-50 text-red-800'],
  pending: ['Awaiting connection', 'bg-amber-50 text-amber-800'],
  demo: ['Demo', 'bg-blue-50 text-blue-800'],
}

export function AccountStatus({ account }) {
  const [label, style] = statuses[account.is_demo ? 'demo' : account.status] || ['Unknown', 'bg-slate-100 text-slate-700']
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] leading-tight font-semibold ${style}`}>
    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />{label}
  </span>
}

export function BrandIcon({ platform, small = false }) {
  const [, Icon, color, backgroundColor] = PLATFORMS[platform] || ['', Globe2, '#2563eb', '#eff6ff']
  return <span style={{ color, backgroundColor }} className={`inline-grid shrink-0 place-items-center rounded-xl ${small ? 'size-8' : 'size-11'} motion-safe:transition-transform motion-safe:group-hover:scale-105`} aria-hidden="true">
    <Icon className={small ? 'size-4' : 'size-5'} />
  </span>
}

export function Avatar({ account }) {
  const [failed, setFailed] = useState(false)
  const src = account.profile_image_url
  const initials = (account.account_name || platformName(account.platform)).trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('')
  return src && !failed ? (
    <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(true)} className="size-10 shrink-0 rounded-full bg-blue-50 object-cover ring-1 ring-line" />
  ) : <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-50 text-xs font-bold uppercase text-primary ring-1 ring-blue-100">{initials}</span>
}

export function Metric({ label, value }) {
  return <div className="min-w-0 rounded-xl bg-blue-50 px-2.5 py-2.5">
    <dt className="break-words text-[11px] font-medium text-ink-2">{label}</dt>
    <dd className={`mt-1 leading-tight ${value == null ? 'text-[11px] font-medium text-ink-2' : 'text-sm font-bold tabular-nums text-ink-1'}`}>
      {value == null ? 'Unavailable' : formatNumber(value)}
    </dd>
  </div>
}

export function AccountButton({ icon: Icon, variant = 'outline', busy, className = '', children, disabled, ...props }) {
  const color = variant === 'primary' ? 'border-primary bg-primary text-white hover:bg-blue-700'
    : variant === 'danger' ? 'border-red-700 bg-red-700 text-white hover:bg-red-800'
      : 'border-line bg-white text-ink-1 hover:border-blue-200 hover:bg-blue-50'
  return <button type="button" {...props} disabled={disabled || busy} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${color} ${className}`}>
    {busy ? <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" /> : Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}{children}
  </button>
}

export function AccountDialog({ title, subtitle, drawer = false, locked = false, onClose, children }) {
  const dialog = useRef(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const element = dialog.current
    const previous = document.activeElement
    element.showModal()
    element.querySelector('[data-dialog-focus]')?.focus()
    return () => {
      element.close()
      previous?.focus()
    }
  }, [])
  return <dialog
    ref={dialog} aria-labelledby={titleId}
    className={drawer ? 'account-drawer' : 'account-modal'}
    onCancel={(event) => { event.preventDefault(); if (!locked) onClose() }}
    onClick={(event) => {
      if (event.target !== event.currentTarget || locked) return
      const rect = dialog.current.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose()
    }}
  >
    <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-white px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <h2 id={titleId} tabIndex={-1} data-dialog-focus className="break-words text-base font-bold text-ink-1">{title}</h2>
        {subtitle && <p className="mt-1 text-xs leading-relaxed text-ink-2">{subtitle}</p>}
      </div>
      <AccountButton icon={X} aria-label="Close" disabled={locked} className="shrink-0 px-2!" onClick={onClose} />
    </header>
    <div className="min-w-0 p-5 sm:p-6">{children}</div>
  </dialog>
}

export function AccountSkeleton({ className = '' }) {
  return <div className={`rounded-lg bg-blue-50 motion-safe:animate-pulse ${className}`} aria-hidden="true" />
}
