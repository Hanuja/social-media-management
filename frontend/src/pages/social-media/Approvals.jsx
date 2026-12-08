import { useState } from 'react'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { CheckCircle2, XCircle, Eye, MessageSquareWarning, History } from 'lucide-react'
import { effectivePostCopy, isPostAdmin, postMedia, postService, postTargets } from '../../services/postService'
import { useFetch } from '../../hooks/useFetch'
import { useAuth } from '../../context/AuthContext'
import { PostCopy, PostMediaGallery } from '../../components/PostContent'
import {
  PageHeader, Card, Badge, Button, Modal, Textarea,
  LoadingState, ErrorState, EmptyState, Avatar,
} from '../../components/common'
import { platformMeta, CONTENT_STATUS_META, formatDateTime, formatNumber } from '../../lib/utils'

const TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' },
]

export default function Approvals() {
  const { user } = useAuth()
  const [tab, setTab] = useState('pending')
  const [actionPost, setActionPost] = useState(null) // {post, action}
  const [comment, setComment] = useState('')
  const [viewPost, setViewPost] = useState(null)
  const [busy, setBusy] = useState(false)

  const { data, loading, error, reload } = useFetch(
    () => postService.approvals({ status: tab === 'all' ? undefined : tab }),
    {}, { deps: [tab] },
  )

  const items = data?.items || []

  const submit = async () => {
    setBusy(true)
    try {
      if (actionPost.action === 'approved') await postService.approve(actionPost.post.id, comment || undefined)
      else await postService.reject(actionPost.post.id, comment || undefined)
      toast.success(`Post ${actionPost.action}`)
      setActionPost(null); setComment(''); reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }

  return (
    <div>
      <PageHeader title="Post Approvals" subtitle="Review content before it enters the publishing pipeline" />

      <div className="mb-5 flex gap-1.5">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${tab === t.key ? 'bg-active text-ink-1' : 'bg-surface text-ink-2 hover:bg-hover hover:text-ink-1'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {loading ? <Card><LoadingState label="Loading approvals…" /></Card>
        : error ? <Card><ErrorState message={error.message} onRetry={reload} /></Card>
        : items.length === 0 ? <Card><EmptyState title={`No ${tab === 'all' ? '' : tab} posts`} hint="Posts submitted for approval will appear here." icon={CheckCircle2} /></Card>
        : (
          <div className="grid gap-4 lg:grid-cols-2">
            {items.map((p, i) => {
              const meta = platformMeta(p.platform)
              const Icon = meta.icon
              const st = CONTENT_STATUS_META[p.status] || CONTENT_STATUS_META.draft
              return (
                <motion.div key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                  <Card hover className="flex h-full flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={p.author_name || p.author_email || '?'} size="sm" />
                        <div>
                          <p className="text-sm font-bold text-ink-1">{p.title || 'Untitled post'}</p>
                          <p className="text-[11px] text-ink-2">by {p.author_name || '—'} · {formatDateTime(p.submitted_at || p.created_at)}</p>
                        </div>
                      </div>
                      <Badge tone={null} className={st.classes}>{st.label}</Badge>
                    </div>

                    <p className="mt-3 line-clamp-4 whitespace-pre-wrap rounded-xl bg-background p-3 text-xs leading-relaxed text-ink-2">{p.content}</p>

                    <div className="mt-3"><PostMediaGallery media={postMedia(p)} /></div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-ink-2">
                      <span className="flex items-center gap-1.5 rounded-lg bg-background px-2 py-1 font-semibold">
                        <span className="flex h-4 w-4 items-center justify-center rounded bg-primary text-surface"><Icon className="h-2.5 w-2.5" /></span>
                        {meta.label} · {p.account_name || 'no account'}
                      </span>
                      {p.campaign_name && <Badge tone="flag">{p.campaign_name}</Badge>}
                    </div>

                    {p.approvals?.length > 0 && (
                      <div className="mt-3 rounded-xl border border-line p-2.5">
                        <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-ink-2"><History className="h-3 w-3" /> History</p>
                        {p.approvals.slice(0, 3).map((a, j) => (
                          <p key={j} className="text-[11px] text-ink-2">
                            <span className={`font-bold ${a.action === 'approved' ? 'text-primary' : 'text-ink-1'}`}>{a.action}</span>
                            {' '}by {a.admin_name || 'admin'} · {formatDateTime(a.created_at)}
                            {a.comment && <span className="text-ink-2"> — “{a.comment}”</span>}
                          </p>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                      {p.status === 'pending' && isPostAdmin(user) ? (
                        <>
                          <Button size="sm" icon={CheckCircle2} onClick={() => { setActionPost({ post: p, action: 'approved' }); setComment('') }}>Approve</Button>
                          <Button size="sm" variant="danger" icon={XCircle} onClick={() => { setActionPost({ post: p, action: 'rejected' }); setComment('') }}>Reject</Button>
                        </>
                      ) : (
                        <Badge tone={p.status === 'approved' ? 'green' : 'red'}>{p.status}</Badge>
                      )}
                      <Button size="sm" variant="ghost" icon={Eye} onClick={() => setViewPost(p)}>Details</Button>
                    </div>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        )}

      {/* Approve / reject modal */}
      <Modal open={!!actionPost} onClose={() => setActionPost(null)}
        title={actionPost?.action === 'approved' ? 'Approve post' : 'Reject post'}
        subtitle={actionPost?.post?.title}>
        <div className="space-y-4">
          <div className="rounded-xl bg-background p-3 text-xs text-ink-2 line-clamp-4">{actionPost?.post?.content}</div>
          <Textarea
            placeholder={actionPost?.action === 'rejected' ? 'Reason for rejection (optional)…' : 'Comment (optional)…'}
            value={comment} onChange={(e) => setComment(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActionPost(null)}>Cancel</Button>
            <Button
              variant={actionPost?.action === 'rejected' ? 'danger' : 'primary'}
              loading={busy} onClick={submit}
              icon={actionPost?.action === 'approved' ? CheckCircle2 : XCircle}
            >
              {actionPost?.action === 'approved' ? 'Approve' : 'Reject'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Details modal */}
      <Modal open={!!viewPost} onClose={() => setViewPost(null)} title={viewPost?.title || 'Post details'} wide>
        {viewPost && (
          <div className="space-y-4">
            <PostMediaGallery media={postMedia(viewPost)} />
            <div className="rounded-xl bg-background p-4"><PostCopy copy={effectivePostCopy(viewPost)} placeholder="No caption" /></div>
            {postTargets(viewPost).map((target) => (
              <details key={target.account_id} className="rounded-xl border border-line p-3">
                <summary className="cursor-pointer text-xs font-bold text-ink-1">{platformMeta(target.platform).label} · {target.account_name || target.handle}</summary>
                <div className="mt-2"><PostCopy copy={effectivePostCopy(viewPost, target)} placeholder="No caption" /></div>
              </details>
            ))}
            {viewPost.approvals?.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-2">Approval history</p>
                <div className="space-y-2">
                  {viewPost.approvals.map((a, i) => (
                    <div key={i} className="flex items-start gap-3 rounded-xl border border-line p-3">
                      <Avatar name={a.admin_name || '?'} size="sm" />
                      <div>
                        <p className="text-xs font-bold text-ink-1">{a.admin_name || 'Admin'} — <span className={a.action === 'approved' ? 'text-primary' : 'text-ink-1'}>{a.action}</span></p>
                        {a.comment && <p className="mt-0.5 text-xs text-ink-2">{a.comment}</p>}
                        <p className="mt-0.5 text-[10px] text-ink-2">{formatDateTime(a.created_at)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
