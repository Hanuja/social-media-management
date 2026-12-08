import { useState } from 'react'
import { motion } from 'framer-motion'
import { ExternalLink, Eye, Heart, MessageCircle, Share2, BarChart3 } from 'lucide-react'
import { postService } from '../../services/postService'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, Badge, Button, Select,
  LoadingState, ErrorState, EmptyState, TableSkeleton, Pagination, Modal,
} from '../../components/common'
import { platformMeta, formatDateTime, formatNumber } from '../../lib/utils'

export default function PublishedPosts() {
  const [platform, setPlatform] = useState('')
  const [page, setPage] = useState(1)
  const [view, setView] = useState(null)

  const { data, loading, error, reload } = useFetch(
    () => postService.published({ platform: platform || undefined, page, limit: 12 }),
    {}, { deps: [platform, page] },
  )

  const items = data?.items || []
  const total = data?.total || 0

  return (
    <div>
      <PageHeader title="Published Posts" subtitle="Content that has gone live, with engagement metrics" />

      <Card className="mb-5 p-4">
        <Select value={platform} onChange={(e) => { setPlatform(e.target.value); setPage(1) }} className="w-48">
          <option value="">All platforms</option>
          {['facebook', 'instagram', 'youtube', 'tiktok', 'linkedin', 'x'].map((p) => (
            <option key={p} value={p}>{platformMeta(p).label}</option>
          ))}
        </Select>
      </Card>

      <Card>
        {loading ? <TableSkeleton rows={6} cols={5} />
          : error ? <ErrorState message={error.message} onRetry={reload} />
          : items.length === 0 ? <EmptyState title="No published posts" hint="Posts published through connected accounts will appear here." />
          : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-[10px] font-bold uppercase tracking-wider text-ink-2">
                    <th className="px-5 py-3">Post</th>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Published</th>
                    <th className="px-4 py-3">Engagement</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p, i) => {
                    const meta = platformMeta(p.platform)
                    const Icon = meta.icon
                    return (
                      <motion.tr key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}
                        className="border-b border-line/60 transition hover:bg-hover">
                        <td className="max-w-[300px] px-5 py-3.5">
                          <p className="truncate font-bold text-ink-1">{p.title || 'Published post'}</p>
                          <p className="truncate text-[11px] text-ink-2">{(p.content || '').replace(/\n/g, ' ').slice(0, 70)}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-1">
                            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary text-surface"><Icon className="h-3 w-3" /></span>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-ink-2">{formatDateTime(p.published_at)}</td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3 text-[11px] font-semibold text-ink-2">
                            <span className="flex items-center gap-1"><Heart className="h-3 w-3 text-ink-1" />{formatNumber(p.likes)}</span>
                            <span className="flex items-center gap-1"><MessageCircle className="h-3 w-3 text-ink-1" />{formatNumber(p.comments)}</span>
                            <span className="flex items-center gap-1"><Share2 className="h-3 w-3 text-primary" />{formatNumber(p.shares)}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            {p.post_url && (
                              <a href={p.post_url} target="_blank" rel="noreferrer"
                                className="rounded-lg p-1.5 text-ink-2 hover:bg-hover hover:text-primary" title="View original post">
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            )}
                            <button onClick={() => setView(p)} className="rounded-lg p-1.5 text-ink-2 hover:bg-hover hover:text-primary" title="Details"><Eye className="h-4 w-4" /></button>
                          </div>
                        </td>
                      </motion.tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        <Pagination page={data?.page || page} limit={data?.limit || 12} total={total} onChange={setPage} />
      </Card>

      <Modal open={!!view} onClose={() => setView(null)} title="Published post" subtitle={view ? `${platformMeta(view.platform).label} · ${formatDateTime(view.published_at)}` : ''} wide>
        {view && (
          <div className="space-y-4">
            <p className="whitespace-pre-wrap rounded-xl bg-background p-4 text-sm leading-relaxed text-ink-1">{view.content || view.title}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Likes', formatNumber(view.likes)], ['Comments', formatNumber(view.comments)],
                ['Shares', formatNumber(view.shares)], ['Impressions', formatNumber(view.impressions)],
              ].map(([l, v]) => (
                <div key={l} className="rounded-xl bg-background p-3 text-center">
                  <p className="text-lg font-extrabold text-ink-1">{v}</p>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-ink-2">{l}</p>
                </div>
              ))}
            </div>
            {view.post_url && (
              <a href={view.post_url} target="_blank" rel="noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-bold text-surface ring-1 ring-inset ring-primary transition hover:bg-hover hover:text-ink-1 active:bg-active">
                <ExternalLink className="h-4 w-4" /> View original post
              </a>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
