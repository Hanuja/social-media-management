import {
  Facebook, Instagram, Youtube, Linkedin, Twitter, Music2, Globe, AtSign,
} from 'lucide-react'

// ---------- Number / date formatting ----------

export function formatNumber(n) {
  const v = Number(n) || 0
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M'
  if (v >= 10_000) return (v / 1_000).toFixed(1).replace(/\.0$/, '') + 'K'
  if (v >= 1_000) return (v / 1_000).toFixed(2).replace(/0$/, '').replace(/\.$/, '') + 'K'
  return v.toLocaleString()
}

export function formatFull(n) {
  return (Number(n) || 0).toLocaleString()
}

export function timeAgo(dateStr) {
  if (!dateStr) return '—'
  const then = new Date(dateStr).getTime()
  if (Number.isNaN(then)) return '—'
  const diff = Date.now() - then
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days}d ago`
  return new Date(then).toLocaleDateString()
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

export function formatDate(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// ---------- Domain helpers ----------

const platformColor = 'var(--color-primary)'
export const PLATFORM_META = {
  facebook:  { label: 'Facebook',  color: platformColor, icon: Facebook },
  instagram: { label: 'Instagram', color: platformColor, icon: Instagram },
  youtube:   { label: 'YouTube',   color: platformColor, icon: Youtube },
  tiktok:    { label: 'TikTok',    color: platformColor, icon: Music2 },
  linkedin:  { label: 'LinkedIn',  color: platformColor, icon: Linkedin },
  x:         { label: 'X',         color: platformColor, icon: Twitter },
  twitter:   { label: 'X',         color: platformColor, icon: Twitter },
}

export function platformMeta(platform) {
  return PLATFORM_META[platform] || { label: platform || 'Unknown', color: platformColor, icon: Globe }
}

export const SENTIMENT_META = {
  positive: { label: 'Positive', classes: 'bg-active text-ink-1 border-line', dot: 'bg-primary' },
  negative: { label: 'Negative', classes: 'bg-hover text-ink-1 border-line',         dot: 'bg-ink-2' },
  neutral:  { label: 'Neutral',  classes: 'bg-background text-ink-2 border-line',     dot: 'bg-ink-2' },
}

export const POST_STATUS_META = {
  new:       { label: 'New',       classes: 'bg-hover text-ink-1 border-line' },
  verified:  { label: 'Verified',  classes: 'bg-active text-ink-1 border-line' },
  flagged:   { label: 'Flagged',   classes: 'bg-hover text-ink-1 border-line' },
  dismissed: { label: 'Dismissed', classes: 'bg-background text-ink-2 border-line' },
}

export const CONTENT_STATUS_META = {
  draft:     { label: 'Draft',     classes: 'bg-background text-ink-2 border-line' },
  pending:   { label: 'Pending',   classes: 'bg-hover text-ink-1 border-line' },
  approved:  { label: 'Approved',  classes: 'bg-active text-ink-1 border-line' },
  rejected:  { label: 'Rejected',  classes: 'bg-hover text-ink-1 border-line' },
  published: { label: 'Published', classes: 'bg-hover text-primary border-line' },
}

export const ACTIVITY_ICONS = {
  'auth.login': 'login', 'auth.logout': 'logout', 'auth.login_failed': 'login',
}

export function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'
}
