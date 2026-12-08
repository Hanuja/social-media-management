import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, ExternalLink, Heart, MessageCircle, Share2, Eye, Copy, Archive,
  StickyNote, History, Image as ImageIcon, Link2, ShieldCheck, Send, Radar,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { detectedPostService } from '../../services/detectedPostService'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, CardHeader, Badge, Button, Select, Textarea, LoadingState, ErrorState, EmptyState,
} from '../../components/common'
import { platformMeta, SENTIMENT_META, formatNumber, formatDateTime, timeAgo } from '../../lib/utils'
import { RichContent, DataStatusBadge } from '../trending/components'
import {
  MatchChips, ReviewStatusBadge, REVIEW_STATUS_OPTIONS, metric, DetectedPostCard,
} from './components'

export default function PostDetails() {
  const { id } = useParams()
  const [status, setStatus] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [noteSaving, setNoteSaving] = useState(false)

  const post = useFetch(() => detectedPostService.item(id), {}, { deps: [id] })
  const related = useFetch(() => detectedPostService.related(id, { limit: 4 }), {}, { deps: [id] })
  const p = post.data

  const applyStatus = async (value) => {
    setSaving(true)
    try {
      await detectedPostService.updateStatus(id, value)
      toast.success(`Marked ${value}`)
      setStatus('')
      post.reload()
    } catch (e) {
      toast.error(e.message || 'Could not update status')
    } finally {
      setSaving(false)
    }
  }

  const addNote = async () => {
    if (!note.trim()) { toast.error('Write a note first'); return }
    setNoteSaving(true)
    try {
      await detectedPostService.addNote(id, note.trim())
      toast.success('Note added')
      setNote('')
      post.reload()
    } catch (e) {
      toast.error(e.message || 'Could not add note')
    } finally {
      setNoteSaving(false)
    }
  }

  if (post.loading) return <Card><LoadingState label="Loading post details…" /></Card>
  if (post.error) return <Card><ErrorState message={post.error.message} onRetry={post.reload} /></Card>
  if (!p) return <Card><EmptyState title="Post not found" /></Card>

  const meta = platformMeta(p.platform)
  const Icon = meta.icon
  const sent = SENTIMENT_META[p.sentiment] || SENTIMENT_META.neutral
  const history = p.engagement_history || []

  return (
    <div>
      <Link to="/detected" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-bold text-ink-2 hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to Detected Posts
      </Link>
      <PageHeader
        title={p.author_name || p.author_handle || 'Detected post'}
        subtitle={`${meta.label}${p.source_name ? ` · ${p.source_name}` : ''} · collected ${timeAgo(p.detected_at)}`}
        actions={
          <>
            <DataStatusBadge status={p.data_status} />
            <ReviewStatusBadge status={p.status} />
            {p.post_url && (
              <a href={p.post_url} target="_blank" rel="noreferrer">
                <Button icon={ExternalLink}>Open original post</Button>
              </a>
            )}
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Main column */}
        <div className="space-y-5 xl:col-span-2">
          <Card className="p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-ink-1">{p.author_name || p.author_handle || 'Unknown author'}</p>
                <p className="text-[12px] text-ink-2">
                  {meta.label}{p.leader_name ? ` · ${p.leader_name}${p.leader_party ? ` (${p.leader_party})` : ''}` : ''}
                </p>
              </div>
              <Badge tone={null} className={sent.classes}>{sent.label}</Badge>
            </div>

            <div className="mt-4"><RichContent content={p.content} clamp={false} /></div>

            <div className="mt-4"><MatchChips post={p} /></div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-4 text-[12px] text-ink-2">
              <span>Published <span className="font-semibold text-ink-1">{formatDateTime(p.published_at)}</span></span>
              <span>Collected <span className="font-semibold text-ink-1">{formatDateTime(p.detected_at)}</span></span>
              {p.language && <span>Language <span className="font-semibold uppercase text-ink-1">{p.language}</span></span>}
              {p.district && <span>District <span className="font-semibold text-ink-1">{p.district}</span></span>}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-5 border-t border-line pt-4 text-[13px] font-semibold text-ink-2">
              <span className="flex items-center gap-1.5"><Heart className="h-4 w-4 text-ink-1" />{metric(p.likes)} likes</span>
              <span className="flex items-center gap-1.5"><MessageCircle className="h-4 w-4 text-ink-1" />{metric(p.comments)} comments</span>
              <span className="flex items-center gap-1.5"><Share2 className="h-4 w-4 text-primary" />{metric(p.shares)} shares</span>
              <span className="flex items-center gap-1.5"><Eye className="h-4 w-4 text-ink-2" />{metric(p.impressions ?? p.views)} views</span>
            </div>

            {p.post_url ? (
              <a href={p.post_url} target="_blank" rel="noreferrer"
                className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-hover/40 px-4 py-3 text-[13px] font-semibold text-primary hover:border-primary/50">
                <Link2 className="h-4 w-4 shrink-0" />
                <span className="truncate">{p.post_url}</span>
                <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0" />
              </a>
            ) : (
              <p className="mt-4 rounded-xl border border-line bg-hover/40 px-4 py-3 text-[12px] font-semibold uppercase text-ink-2">
                Original URL unavailable for this post
              </p>
            )}
          </Card>

          {/* Media */}
          {(p.media || []).length > 0 && (
            <Card>
              <CardHeader title="Media" subtitle="Preview from the collected post (as permitted by the platform)" />
              <div className="grid gap-3 p-5 sm:grid-cols-2">
                {p.media.map((m, i) => (
                  <a key={i} href={m.url} target="_blank" rel="noreferrer" className="group relative overflow-hidden rounded-xl border border-line">
                    <img src={m.preview_url || m.url} alt="Post media" className="h-44 w-full object-cover transition group-hover:scale-105"
                      onError={(e) => { e.currentTarget.style.display = 'none' }} />
                    <span className="absolute left-2 top-2"><Badge tone="navy"><ImageIcon className="h-3 w-3" />{m.media_type}</Badge></span>
                  </a>
                ))}
              </div>
            </Card>
          )}

          {/* Engagement history */}
          <Card>
            <CardHeader title="Collection history" subtitle="Engagement snapshots captured each time this post was collected" />
            {history.length === 0 ? <EmptyState icon={History} title="No snapshots yet" hint="Snapshots appear after repeated detection runs." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-line text-left text-[11px] uppercase text-ink-2">
                      <th className="px-5 py-2.5 font-bold">Captured</th>
                      <th className="px-3 py-2.5 font-bold">Likes</th>
                      <th className="px-3 py-2.5 font-bold">Comments</th>
                      <th className="px-3 py-2.5 font-bold">Shares</th>
                      <th className="px-3 py-2.5 font-bold">Views</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {history.map((h, i) => (
                      <tr key={i}>
                        <td className="px-5 py-2.5 text-ink-2">{formatDateTime(h.captured_at)}</td>
                        <td className="px-3 py-2.5 font-semibold text-ink-1">{metric(h.likes)}</td>
                        <td className="px-3 py-2.5 font-semibold text-ink-1">{metric(h.comments)}</td>
                        <td className="px-3 py-2.5 font-semibold text-ink-1">{metric(h.shares)}</td>
                        <td className="px-3 py-2.5 font-semibold text-ink-1">{metric(h.views)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Related posts */}
          <Card>
            <CardHeader title="Related detected posts" subtitle="Sharing hashtags, keywords or categories" />
            {related.loading ? <LoadingState label="Finding related posts…" />
              : (related.data?.items || []).length === 0 ? <EmptyState icon={Radar} title="No related posts" hint="No other collected posts share this post's matches." />
              : <div className="grid gap-4 p-5 lg:grid-cols-2">{related.data.items.map((rp, i) => <DetectedPostCard key={rp.id} post={rp} index={i} />)}</div>}
          </Card>
        </div>

        {/* Sidebar: review + provenance */}
        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-ink-1"><ShieldCheck className="h-4 w-4 text-primary" /> Admin review</h3>
            <p className="mt-1 text-[12px] text-ink-2">Current status: <ReviewStatusBadge status={p.status} /></p>
            <div className="mt-3 flex gap-2">
              <Select value={status || p.status} onChange={(e) => setStatus(e.target.value)} className="flex-1">
                {REVIEW_STATUS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
              <Button size="sm" loading={saving} disabled={!status || status === p.status} onClick={() => applyStatus(status)}>Save</Button>
            </div>
            <div className="mt-3">
              <Button variant="outline" size="sm" icon={Archive} loading={saving} disabled={p.status === 'archived'}
                onClick={() => applyStatus('archived')} className="w-full">Archive post</Button>
            </div>
            {p.reviewed_at && (
              <p className="mt-3 text-[11px] text-ink-2">Last reviewed {formatDateTime(p.reviewed_at)}</p>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-ink-1"><StickyNote className="h-4 w-4 text-primary" /> Internal notes</h3>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a private review note…" className="mt-3 min-h-[80px] text-[13px]" />
            <Button size="sm" icon={Send} loading={noteSaving} onClick={addNote} className="mt-2 w-full">Add note</Button>
            <div className="mt-4 space-y-3">
              {(p.notes || []).length === 0 ? <p className="text-[12px] text-ink-2">No notes yet.</p> : (p.notes || []).map((n) => (
                <div key={n.id} className="rounded-xl border border-line bg-hover/30 p-3">
                  <p className="whitespace-pre-wrap text-[13px] text-ink-1">{n.note}</p>
                  <p className="mt-1 text-[11px] text-ink-2">{n.admin_name || 'Admin'} · {formatDateTime(n.created_at)}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-ink-1"><History className="h-4 w-4 text-primary" /> Review history</h3>
            <div className="mt-3 space-y-2">
              {(p.review_history || []).length === 0 ? <p className="text-[12px] text-ink-2">No status changes recorded.</p> : (p.review_history || []).map((h, i) => (
                <div key={i} className="flex items-center gap-2 text-[12px]">
                  <Badge tone="slate">{h.from_status || '—'}</Badge>
                  <span className="text-ink-2">→</span>
                  <Badge tone="navy">{h.to_status}</Badge>
                  <span className="ml-auto text-[11px] text-ink-2">{timeAgo(h.created_at)}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-[15px] font-bold text-ink-1">Source & authenticity</h3>
            <dl className="mt-3 space-y-2 text-[12px]">
              <div className="flex justify-between gap-3"><dt className="text-ink-2">Data status</dt><dd><DataStatusBadge status={p.data_status} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-2">Platform</dt><dd className="font-semibold text-ink-1">{meta.label}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-2">Source account</dt><dd className="font-semibold text-ink-1">{p.source_account_name || p.source_name || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-2">External post ID</dt><dd className="max-w-[160px] truncate font-mono text-[11px] text-ink-1" title={p.external_post_id}>{p.external_post_id || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-2">Original URL</dt><dd className="font-semibold text-ink-1">{p.post_url ? 'Available' : 'Unavailable'}</dd></div>
              {p.is_duplicate_of && (
                <div className="flex justify-between gap-3"><dt className="text-ink-2">Duplicate of</dt>
                  <dd><Link to={`/detected/${p.is_duplicate_of}`} className="font-semibold text-primary hover:underline">Post #{p.is_duplicate_of}</Link></dd></div>
              )}
              {p.duplicate_count > 0 && (
                <div className="flex justify-between gap-3"><dt className="text-ink-2">Duplicates flagged</dt><dd className="font-semibold text-ink-1">{p.duplicate_count}</dd></div>
              )}
            </dl>
            {p.data_status === 'demo' && (
              <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-amber-50 p-2.5 text-[11px] font-semibold text-amber-700">
                <Copy className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Demo record — not a real collected post. Never counted as live data.
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}