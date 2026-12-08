import { useState } from 'react'
import { motion } from 'framer-motion'
import { AtSign, ExternalLink, Info } from 'lucide-react'
import { monitoringService } from '../../services/monitoringService'
import { leaderService } from '../../services/leaderService'
import { dashboardService } from '../../services/dashboardService'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, Badge, Select, Pagination,
  LoadingState, ErrorState, EmptyState,
} from '../../components/common'
import { platformMeta, SENTIMENT_META, formatNumber, timeAgo } from '../../lib/utils'

// Mention monitoring = detected public posts filtered to tracked
// leaders/keywords. Coverage note shown honestly in UI.
export default function Mentions() {
  const [leaderId, setLeaderId] = useState('')
  const [keywordId, setKeywordId] = useState('')
  const [platform, setPlatform] = useState('')
  const [page, setPage] = useState(1)

  const leaders = useFetch(() => leaderService.list({ limit: 100 }))
  const keywords = useFetch(() => dashboardService.keywords())

  const feed = useFetch(
    () => monitoringService.detectedPosts({
      leader_id: leaderId || undefined,
      keyword_id: keywordId || undefined,
      platform: platform || undefined,
      page, limit: 12,
    }),
    {}, { deps: [leaderId, keywordId, platform, page] },
  )

  const items = feed.data?.items || []
  const total = feed.data?.total || 0

  return (
    <div>
      <PageHeader title="Mention Monitoring" subtitle="Public mentions of tracked leaders and keywords" />

      <div className="mb-5 flex items-start gap-2 rounded-2xl border border-line bg-hover px-4 py-3 text-xs text-ink-1">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Mentions are collected only through authorized platform APIs and approved providers.
          This feed does not claim complete coverage of all social media mentions.
        </p>
      </div>

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Select value={leaderId} onChange={(e) => { setLeaderId(e.target.value); setPage(1) }}>
            <option value="">All leaders</option>
            {(leaders.data?.items || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
          <Select value={keywordId} onChange={(e) => { setKeywordId(e.target.value); setPage(1) }}>
            <option value="">All keywords</option>
            {(keywords.data?.items || []).map((k) => <option key={k.id} value={k.id}>#{k.keyword}</option>)}
          </Select>
          <Select value={platform} onChange={(e) => { setPlatform(e.target.value); setPage(1) }}>
            <option value="">All platforms</option>
            {['facebook', 'instagram', 'youtube', 'tiktok', 'linkedin', 'x'].map((p) => <option key={p} value={p}>{platformMeta(p).label}</option>)}
          </Select>
        </div>
      </Card>

      {feed.loading ? <Card><LoadingState label="Scanning mentions…" /></Card>
        : feed.error ? <Card><ErrorState message={feed.error.message} onRetry={feed.reload} /></Card>
        : items.length === 0 ? <Card><EmptyState title="No mentions found" hint="Mentions matching your filters will appear here." icon={AtSign} /></Card>
        : (
          <div className="space-y-3">
            {items.map((p, i) => {
              const meta = platformMeta(p.platform)
              const Icon = meta.icon
              const sent = SENTIMENT_META[p.sentiment] || SENTIMENT_META.neutral
              return (
                <motion.div key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                  <Card hover className="flex items-start gap-4 p-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-surface">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-ink-1">{p.author_name || p.author_handle || 'Unknown'}</p>
                        <Badge tone="slate">{meta.label}</Badge>
                        <Badge tone={null} className={sent.classes}>{sent.label}</Badge>
                        <span className="text-[10px] text-ink-2">{timeAgo(p.published_at || p.detected_at)}</span>
                      </div>
                      <p className="mt-1.5 line-clamp-3 text-[13px] text-ink-2">{p.content}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-ink-2">
                        {p.leader_name && <span className="font-semibold text-primary">re: {p.leader_name}</span>}
                        {p.keyword && <Badge tone="flag">#{p.keyword}</Badge>}
                        <span>♥ {formatNumber(p.likes)} · 💬 {formatNumber(p.comments)} · ↗ {formatNumber(p.shares)}</span>
                        {p.post_url && (
                          <a href={p.post_url} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 font-bold text-ink-1 hover:underline">
                            Open <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        )}
      <div className="mt-5"><Pagination page={feed.data?.page || page} limit={feed.data?.limit || 12} total={total} onChange={setPage} /></div>
    </div>
  )
}
