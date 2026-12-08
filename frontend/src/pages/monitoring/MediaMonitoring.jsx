import { useState } from 'react'
import { motion } from 'framer-motion'
import { Image as ImageIcon, Film, Info, ExternalLink } from 'lucide-react'
import { monitoringService } from '../../services/monitoringService'
import { leaderService } from '../../services/leaderService'
import { dashboardService } from '../../services/dashboardService'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, Badge, Select, Pagination,
  LoadingState, ErrorState, EmptyState,
} from '../../components/common'
import { platformMeta, SENTIMENT_META, formatNumber, timeAgo } from '../../lib/utils'

// Media monitoring surfaces detected posts; thumbnails render when the
// platform API provides a media URL (post_url or media fields).
export default function MediaMonitoring() {
  const [leaderId, setLeaderId] = useState('')
  const [platform, setPlatform] = useState('')
  const [page, setPage] = useState(1)

  const leaders = useFetch(() => leaderService.list({ limit: 100 }))
  const feed = useFetch(
    () => monitoringService.detectedPosts({
      leader_id: leaderId || undefined,
      platform: platform || undefined,
      page, limit: 12,
    }),
    {}, { deps: [leaderId, platform, page] },
  )

  const items = feed.data?.items || []
  const total = feed.data?.total || 0
  const withMedia = items.filter((p) => p.post_url || p.media_url)

  return (
    <div>
      <PageHeader title="Media Monitoring" subtitle="Public image & video references to tracked leaders" />

      <div className="mb-5 flex items-start gap-2 rounded-2xl border border-line bg-hover px-4 py-3 text-xs text-ink-1">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Media previews appear only when platform APIs expose them under authorized permissions.
          Some platforms restrict access to post media — unavailable thumbnails are shown honestly.
        </p>
      </div>

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select value={leaderId} onChange={(e) => { setLeaderId(e.target.value); setPage(1) }}>
            <option value="">All leaders</option>
            {(leaders.data?.items || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
          <Select value={platform} onChange={(e) => { setPlatform(e.target.value); setPage(1) }}>
            <option value="">All platforms</option>
            {['facebook', 'instagram', 'youtube', 'tiktok', 'linkedin', 'x'].map((p) => <option key={p} value={p}>{platformMeta(p).label}</option>)}
          </Select>
        </div>
      </Card>

      {feed.loading ? <Card><LoadingState label="Scanning media…" /></Card>
        : feed.error ? <Card><ErrorState message={feed.error.message} onRetry={feed.reload} /></Card>
        : items.length === 0 ? <Card><EmptyState title="No media references" hint="Detected posts with media attachments will appear here." icon={ImageIcon} /></Card>
        : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((p, i) => {
              const meta = platformMeta(p.platform)
              const Icon = meta.icon
              const sent = SENTIMENT_META[p.sentiment] || SENTIMENT_META.neutral
              const isVideo = /youtube|tiktok/.test(p.platform)
              return (
                <motion.div key={p.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                  <Card hover className="flex h-full flex-col overflow-hidden">
                    {/* Thumbnail area */}
                    <div className="relative flex h-40 items-center justify-center bg-hover">
                      {p.media_url || p.image_url ? (
                        <img src={p.media_url || p.image_url} alt="" className="h-full w-full object-cover" />
                      ) : p.post_url && /youtube|tiktok/.test(p.platform) ? (
                        <div className="flex flex-col items-center gap-2 text-ink-2">
                          <Film className="h-10 w-10" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">Video post</span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-ink-2">
                          <ImageIcon className="h-10 w-10" />
                          <span className="text-[10px] font-bold uppercase tracking-wider">Media preview unavailable</span>
                        </div>
                      )}
                      <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-lg bg-surface/90 px-2 py-1 text-[10px] font-bold text-ink-1 backdrop-blur">
                        <span className="flex h-4 w-4 items-center justify-center rounded bg-primary text-surface"><Icon className="h-2.5 w-2.5" /></span>
                        {meta.label}
                      </div>
                      <Badge tone={null} className={`absolute right-3 top-3 ${sent.classes}`}>{sent.label}</Badge>
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <p className="text-sm font-bold text-ink-1">{p.author_name || p.author_handle || 'Unknown'}</p>
                      {p.leader_name && <p className="mt-0.5 text-[11px] font-semibold text-primary">re: {p.leader_name}</p>}
                      <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-ink-2">{p.content}</p>
                      <div className="mt-auto flex items-center justify-between pt-3 text-[11px] text-ink-2">
                        <span>{timeAgo(p.published_at || p.detected_at)} · ♥{formatNumber(p.likes)}</span>
                        {p.post_url && (
                          <a href={p.post_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-bold text-ink-1 hover:underline">
                            View <ExternalLink className="h-3 w-3" />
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
