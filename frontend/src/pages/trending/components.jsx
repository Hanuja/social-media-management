import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ExternalLink, Heart, MessageCircle, Share2, Eye, TrendingUp, TrendingDown,
  Sparkles, Database, FlaskConical,
} from 'lucide-react'
import { Card, Badge, Select, Toggle } from '../../components/common'
import { platformMeta, SENTIMENT_META, formatNumber, timeAgo, formatDateTime } from '../../lib/utils'

export const DATA_STATUS_META = {
  live: { label: 'LIVE', tone: 'green' },
  synced: { label: 'SYNCED', tone: 'blue' },
  demo: { label: 'DEMO', tone: 'amber' },
  unavailable: { label: 'UNAVAILABLE', tone: 'slate' },
}

export function DataStatusBadge({ status }) {
  const m = DATA_STATUS_META[status] || DATA_STATUS_META.unavailable
  return <Badge tone={m.tone}>{m.label}</Badge>
}

export function GrowthBadge({ pct, isNew }) {
  if (isNew) return <Badge tone="flag"><Sparkles className="h-3 w-3" />New</Badge>
  if (pct === null || pct === undefined) return <Badge tone="slate">no prior data</Badge>
  const up = pct >= 0
  return (
    <Badge tone={up ? 'green' : 'red'}>
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {up ? '+' : '−'}{Math.abs(pct)}%
    </Badge>
  )
}

// Classification computed from real period-over-period counts (see backend TrendingService::classifyTrend).
export const TREND_META = {
  trending: { label: 'Trending', tone: 'green' },
  rising: { label: 'Rising', tone: 'blue' },
  stable: { label: 'Stable', tone: 'slate' },
  declining: { label: 'Declining', tone: 'amber' },
  insufficient: { label: 'Insufficient Data', tone: 'slate' },
}

export function TrendBadge({ trend }) {
  const m = TREND_META[trend] || TREND_META.insufficient
  return <Badge tone={m.tone}>{m.label}</Badge>
}

export const RANGE_OPTIONS = [
  ['today', 'Today'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'],
  ['90d', 'Last 90 days'], ['this_month', 'This month'],
]

export const PLATFORM_OPTIONS = ['facebook', 'instagram', 'youtube', 'tiktok', 'linkedin', 'x']

// Range / platform / demo toggle shared by every trending page, persisted in the URL.
export function TrendFilters({ params, setParams }) {
  const range = params.get('range') || '30d'
  const platform = params.get('platform') || ''
  const includeDemo = params.get('demo') === '1'
  const update = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setParams(next, { replace: true })
  }
  return (
    <Card className="mb-5 p-4">
      <div className="flex flex-wrap items-center gap-4">
        <Select value={range} onChange={(e) => update('range', e.target.value === '30d' ? '' : e.target.value)} className="w-44">
          {RANGE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select value={platform} onChange={(e) => update('platform', e.target.value)} className="w-44">
          <option value="">All platforms</option>
          {PLATFORM_OPTIONS.map((p) => <option key={p} value={p}>{platformMeta(p).label}</option>)}
        </Select>
        <Toggle checked={includeDemo} onChange={(v) => update('demo', v ? '1' : '')} label="Include demo data" />
        {includeDemo && <Badge tone="amber"><FlaskConical className="h-3 w-3" />Demo rows included — not live trends</Badge>}
      </div>
    </Card>
  )
}

export function useTrendQuery(params) {
  return {
    range: params.get('range') || '30d',
    platform: params.get('platform') || undefined,
    include_demo: params.get('demo') === '1' ? 1 : undefined,
  }
}

export function SampleNote({ sampleSize, period, includeDemo }) {
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-2">
      <Database className="h-3.5 w-3.5" />
      Based on <span className="font-bold text-ink-1">{formatNumber(sampleSize || 0)}</span> collected posts
      {period?.from && <> · {period.from} → {period.to}</>}
      {includeDemo && <span className="font-semibold text-amber-700"> · includes clearly-labeled demo rows</span>}
    </p>
  )
}

export function NoLiveData({ onEnableDemo }) {
  return (
    <Card className="mb-5 border-amber-200 bg-amber-50/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[15px] font-bold text-ink-1">No live collected posts in this period</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
            Trend statistics are computed only from real collected posts. Nothing has been collected yet for this
            window, so live trends are <span className="font-bold">UNAVAILABLE</span> — we never fabricate numbers.
          </p>
        </div>
        {onEnableDemo && (
          <button onClick={onEnableDemo} className="rounded-xl border border-amber-300 bg-white px-4 py-2 text-[13px] font-bold text-amber-700 hover:bg-amber-100">
            Preview with demo data
          </button>
        )}
      </div>
    </Card>
  )
}

// Renders post content with every hashtag linking to its detail page (the core clickable flow).
export function RichContent({ content, clamp = true }) {
  const parts = (content || '').split(/(#[\p{L}\p{M}\p{N}_]+)/gu)
  return (
    <p className={`whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2 ${clamp ? 'line-clamp-5' : ''}`}>
      {parts.map((part, i) =>
        part.startsWith('#') && part.length > 1 ? (
          <Link key={i} to={`/trending/hashtags/${encodeURIComponent(part.slice(1).toLowerCase())}`}
            className="font-semibold text-primary hover:underline">{part}</Link>
        ) : part,
      )}
    </p>
  )
}

// One original collected post with full provenance: platform, author, URL, timestamps, engagement, authenticity.
export function PostCard({ post: p, index = 0 }) {
  const meta = platformMeta(p.platform)
  const Icon = meta.icon
  const sent = SENTIMENT_META[p.sentiment] || SENTIMENT_META.neutral
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }}>
      <Card hover className="flex h-full flex-col p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2">
              <p className="text-sm font-bold text-ink-1">{p.author_name || p.author_handle || 'Unknown author'}</p>
              <span className="text-[10px] text-ink-2">{meta.label}{p.source_name ? ` · ${p.source_name}` : ''}</span>
            </div>
            {p.leader_name && (
              <p className="mt-0.5 text-[11px] font-semibold text-primary">
                {p.leader_name}{p.leader_party ? ` (${p.leader_party})` : ''}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <DataStatusBadge status={p.data_status} />
            <Badge tone={null} className={sent.classes}>{sent.label}</Badge>
          </div>
        </div>

        <div className="mt-3"><RichContent content={p.content} /></div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-2">
          <span>Published <span className="font-semibold text-ink-1">{formatDateTime(p.published_at)}</span></span>
          <span>Collected {timeAgo(p.detected_at)}</span>
          {p.language && <span className="uppercase">{p.language}</span>}
          {p.district && <span>{p.district}</span>}
          {p.category_name && <Badge tone="navy">{p.category_name}</Badge>}
        </div>

        <div className="mt-3 flex items-center gap-4 border-t border-line pt-3 text-[11px] font-semibold text-ink-2">
          <span className="flex items-center gap-1" title="Likes"><Heart className="h-3.5 w-3.5 text-ink-1" />{formatNumber(p.likes)}</span>
          <span className="flex items-center gap-1" title="Comments"><MessageCircle className="h-3.5 w-3.5 text-ink-1" />{formatNumber(p.comments)}</span>
          <span className="flex items-center gap-1" title="Shares"><Share2 className="h-3.5 w-3.5 text-primary" />{formatNumber(p.shares)}</span>
          <span className="flex items-center gap-1" title="Impressions"><Eye className="h-3.5 w-3.5 text-ink-2" />{formatNumber(p.impressions)}</span>
          {p.post_url ? (
            <a href={p.post_url} target="_blank" rel="noreferrer"
              className="ml-auto flex items-center gap-1 font-bold text-primary hover:underline">
              Open original post <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <span className="ml-auto text-[10px] font-bold uppercase text-ink-2">URL unavailable</span>
          )}
        </div>
      </Card>
    </motion.div>
  )
}

export function PostGrid({ posts }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {posts.map((p, i) => <PostCard key={p.id} post={p} index={i} />)}
    </div>
  )
}