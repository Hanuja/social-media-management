import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ExternalLink, Heart, MessageCircle, Share2, Eye, Hash, Tag, Layers, Copy, Archive,
} from 'lucide-react'
import { Card, Badge, Select } from '../../components/common'
import { platformMeta, SENTIMENT_META, formatNumber, timeAgo, formatDateTime } from '../../lib/utils'
import { RichContent, DataStatusBadge } from '../trending/components'

export const REVIEW_STATUS_META = {
  new: { label: 'New', tone: 'blue' },
  reviewed: { label: 'Reviewed', tone: 'navy' },
  relevant: { label: 'Relevant', tone: 'green' },
  irrelevant: { label: 'Irrelevant', tone: 'slate' },
  archived: { label: 'Archived', tone: 'slate' },
  verified: { label: 'Verified', tone: 'green' },
  flagged: { label: 'Flagged', tone: 'amber' },
  dismissed: { label: 'Dismissed', tone: 'red' },
}

export const REVIEW_STATUS_OPTIONS = [
  ['new', 'New'], ['reviewed', 'Reviewed'], ['relevant', 'Relevant'],
  ['irrelevant', 'Irrelevant'], ['archived', 'Archived'],
]

// Unavailable metrics render as an em dash, never a fabricated zero.
export function metric(n) {
  return n === null || n === undefined ? '—' : formatNumber(n)
}

export function ReviewStatusBadge({ status }) {
  const m = REVIEW_STATUS_META[status] || REVIEW_STATUS_META.new
  return <Badge tone={m.tone}>{m.label}</Badge>
}

// Clickable matched entities: hashtags → hashtag detail, categories → category detail,
// keywords → the detected feed filtered by that term (all lead to real collected posts).
export function MatchChips({ post, compact = false }) {
  const tags = post.matched_hashtags || []
  const keywords = post.matched_keywords || []
  const categories = post.matched_categories || []
  if (!tags.length && !keywords.length && !categories.length) return null
  const limit = compact ? 4 : 100
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {categories.slice(0, limit).map((c) => (
        <Link key={`c${c.id}`} to={`/trending/categories/${c.slug}`}>
          <Badge tone="navy"><Layers className="h-3 w-3" />{c.name}</Badge>
        </Link>
      ))}
      {tags.slice(0, limit).map((t) => (
        <Link key={`t${t}`} to={`/trending/hashtags/${encodeURIComponent(t)}`}>
          <Badge tone="flag"><Hash className="h-3 w-3" />{t}</Badge>
        </Link>
      ))}
      {keywords.slice(0, limit).map((k) => (
        <Link key={`k${k}`} to={`/detected?q=${encodeURIComponent(k)}`}>
          <Badge tone="slate"><Tag className="h-3 w-3" />{k}</Badge>
        </Link>
      ))}
    </div>
  )
}

export function EngagementRow({ post }) {
  return (
    <div className="flex items-center gap-4 text-[11px] font-semibold text-ink-2">
      <span className="flex items-center gap-1" title="Likes"><Heart className="h-3.5 w-3.5 text-ink-1" />{metric(post.likes)}</span>
      <span className="flex items-center gap-1" title="Comments"><MessageCircle className="h-3.5 w-3.5 text-ink-1" />{metric(post.comments)}</span>
      <span className="flex items-center gap-1" title="Shares"><Share2 className="h-3.5 w-3.5 text-primary" />{metric(post.shares)}</span>
      <span className="flex items-center gap-1" title="Views / impressions"><Eye className="h-3.5 w-3.5 text-ink-2" />{metric(post.impressions ?? post.views)}</span>
    </div>
  )
}

// One detected post card with provenance, matched entities, review status and quick actions.
export function DetectedPostCard({ post: p, index = 0, onStatus, busy }) {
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
              <Link to={`/detected/${p.id}`} className="text-sm font-bold text-ink-1 hover:text-primary hover:underline">
                {p.author_name || p.author_handle || 'Unknown author'}
              </Link>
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
            <ReviewStatusBadge status={p.status} />
          </div>
        </div>

        <div className="mt-3"><RichContent content={p.content} /></div>

        <div className="mt-3"><MatchChips post={p} compact /></div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-2">
          <span>Published <span className="font-semibold text-ink-1">{formatDateTime(p.published_at)}</span></span>
          <span>Collected {timeAgo(p.detected_at)}</span>
          {p.language && <span className="uppercase">{p.language}</span>}
          {p.district && <span>{p.district}</span>}
          {p.is_duplicate_of && <Badge tone="amber"><Copy className="h-3 w-3" />Duplicate</Badge>}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <EngagementRow post={p} />
          {p.post_url ? (
            <a href={p.post_url} target="_blank" rel="noreferrer"
              className="flex items-center gap-1 text-[11px] font-bold text-primary hover:underline">
              Open original post <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <span className="text-[10px] font-bold uppercase text-ink-2">URL unavailable</span>
          )}
        </div>

        {onStatus && (
          <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
            <span className="text-[11px] font-bold text-ink-2">Review:</span>
            <Select value={p.status} disabled={busy} onChange={(e) => onStatus(p, e.target.value)}
              className="!py-1.5 !text-[12px] max-w-[160px]">
              {REVIEW_STATUS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
            <Link to={`/detected/${p.id}`} className="ml-auto text-[11px] font-bold text-primary hover:underline">
              Details →
            </Link>
          </div>
        )}
      </Card>
    </motion.div>
  )
}

export function ArchiveButton({ onClick, busy }) {
  return (
    <button onClick={onClick} disabled={busy}
      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-1.5 text-[12px] font-bold text-ink-2 transition hover:border-primary/50 hover:text-primary disabled:opacity-50">
      <Archive className="h-3.5 w-3.5" /> Archive
    </button>
  )
}