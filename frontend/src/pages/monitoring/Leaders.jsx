import { useState } from 'react'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { Plus, Search, UserX, Eye, Pencil, Trash2, ExternalLink } from 'lucide-react'
import { leaderService } from '../../services/leaderService'
import { useFetch } from '../../hooks/useFetch'
import { useDebounce } from '../../hooks/useDebounce'
import {
  PageHeader, Card, Button, Badge, Input, Select, Field, Modal,
  Pagination, LoadingState, ErrorState, EmptyState, TableSkeleton, Avatar, Toggle, ConfirmDialog,
} from '../../components/common'
import { formatNumber, formatDateTime } from '../../lib/utils'

const EMPTY = { name: '', party: '', position: '', country: 'India', avatar_url: '', profile_url: '' }

export default function Leaders() {
  const [q, setQ] = useState('')
  const [party, setParty] = useState('')
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(null) // 'create' | leader object
  const [detail, setDetail] = useState(null)
  const [deleteId, setDeleteId] = useState(null)
  const [busy, setBusy] = useState(null)
  const dq = useDebounce(q)

  const { data, loading, error, reload } = useFetch(
    () => leaderService.list({ q: dq || undefined, party: party || undefined, page, limit: 12 }),
    {}, { deps: [dq, party, page] },
  )

  const items = data?.items || []
  const total = data?.total || 0
  const parties = [...new Set((data?.by_party || []).map((p) => p.party))]

  const toggleActive = async (l) => {
    setBusy(l.id)
    try {
      await leaderService.update(l.id, { is_active: !l.is_active })
      toast.success(l.is_active ? 'Monitoring disabled' : 'Monitoring enabled')
      reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  const doDelete = async () => {
    setBusy(deleteId)
    try {
      await leaderService.remove(deleteId)
      toast.success('Leader removed')
      setDeleteId(null); reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  return (
    <div>
      <PageHeader
        title="Tracked Political Leaders"
        subtitle={`${total} leaders under monitoring`}
        actions={<Button icon={Plus} onClick={() => setModal('create')}>Add Leader</Button>}
      />

      <Card className="mb-5 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" />
            <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Search leaders, parties, positions…" className="pl-9" />
          </div>
          <Select value={party} onChange={(e) => { setParty(e.target.value); setPage(1) }} className="w-52">
            <option value="">All parties</option>
            {parties.map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
        </div>
      </Card>

      {loading ? <Card><TableSkeleton rows={5} cols={4} /></Card>
        : error ? <Card><ErrorState message={error.message} onRetry={reload} /></Card>
        : items.length === 0 ? <Card><EmptyState title="No leaders found" hint="Add a political leader to start tracking their public mentions." action={<Button size="sm" icon={Plus} onClick={() => setModal('create')}>Add Leader</Button>} /></Card>
        : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((l, i) => {
              const total = Number(l.detected_posts) || 0
              const pos = Number(l.positive_posts) || 0
              const neg = Number(l.negative_posts) || 0
              const posPct = total ? Math.round((pos / total) * 100) : 0
              return (
                <motion.div key={l.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                  <Card hover className={`flex h-full flex-col p-5 ${!l.is_active ? 'opacity-70' : ''}`}>
                    <div className="flex items-start gap-3">
                      <Avatar name={l.name} src={l.avatar_url} size="lg" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-ink-1">{l.name}</p>
                        <p className="truncate text-xs text-ink-2">{l.position || 'Public figure'}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {l.party && <Badge tone="flag">{l.party}</Badge>}
                          <Badge tone={l.is_active ? 'green' : 'slate'}>{l.is_active ? 'Monitoring' : 'Paused'}</Badge>
                        </div>
                      </div>
                    </div>

                    {l.profile_url && (
                      <a href={l.profile_url} target="_blank" rel="noreferrer"
                        className="mt-3 flex items-center gap-1 text-[11px] font-bold text-ink-1 hover:underline">
                        <ExternalLink className="h-3 w-3" /> Public profile
                      </a>
                    )}

                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      {[
                        ['Posts', formatNumber(total)],
                        ['Positive', `${posPct}%`],
                        ['Negative', formatNumber(neg)],
                      ].map(([lb, v]) => (
                        <div key={lb} className="rounded-xl bg-background px-2 py-2">
                          <p className="text-sm font-extrabold text-ink-1">{v}</p>
                          <p className="text-[9px] font-bold uppercase tracking-wide text-ink-2">{lb}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
                      <Toggle checked={!!l.is_active} onChange={() => toggleActive(l)} />
                      <div className="flex gap-1">
                        <button onClick={() => setDetail(l.id)} className="rounded-lg p-2 text-ink-2 hover:bg-hover hover:text-primary" title="Details"><Eye className="h-4 w-4" /></button>
                        <button onClick={() => setModal(l)} className="rounded-lg p-2 text-ink-2 hover:bg-hover hover:text-primary" title="Edit"><Pencil className="h-4 w-4" /></button>
                        <button onClick={() => setDeleteId(l.id)} className="rounded-lg p-2 text-ink-2 hover:bg-hover hover:text-ink-1" title="Delete"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        )}
      <Pagination page={data?.page || page} limit={data?.limit || 12} total={total} onChange={setPage} />

      <LeaderFormModal leader={modal === 'create' ? null : modal} open={!!modal} onClose={() => setModal(null)} onDone={() => { setModal(null); reload() }} />
      <LeaderDetail id={detail} onClose={() => setDetail(null)} />
      <ConfirmDialog open={!!deleteId} onClose={() => setDeleteId(null)} danger
        title="Remove leader?" message="The leader and their keyword associations will be removed. Detected posts are kept but unlinked."
        confirmLabel="Remove" loading={busy === deleteId} onConfirm={doDelete} />
    </div>
  )
}

function LeaderFormModal({ leader, open, onClose, onDone }) {
  const [form, setForm] = useState(leader ? { ...EMPTY, ...leader } : EMPTY)
  const [loading, setLoading] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      if (leader) await leaderService.update(leader.id, form)
      else await leaderService.create(form)
      toast.success(leader ? 'Leader updated' : 'Leader added')
      onDone()
    } catch (err) { toast.error(err.message) } finally { setLoading(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={leader ? 'Edit Leader' : 'Add Leader'} subtitle="Political figure to monitor" wide>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required><Input value={form.name} onChange={set('name')} placeholder="e.g. Aarav Sharma" /></Field>
        <Field label="Political party"><Input value={form.party || ''} onChange={set('party')} placeholder="e.g. National Unity Party" /></Field>
        <Field label="Position"><Input value={form.position || ''} onChange={set('position')} placeholder="e.g. Prime Minister" /></Field>
        <Field label="Country"><Input value={form.country || ''} onChange={set('country')} /></Field>
        <Field label="Profile image URL"><Input value={form.avatar_url || ''} onChange={set('avatar_url')} placeholder="https://…" /></Field>
        <Field label="Public profile URL"><Input value={form.profile_url || ''} onChange={set('profile_url')} placeholder="https://…" /></Field>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={loading}>{leader ? 'Save changes' : 'Add leader'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function LeaderDetail({ id, onClose }) {
  const { data, loading } = useFetch(
    () => id ? leaderService.show(id) : Promise.resolve(null),
    {}, { immediate: !!id, deps: [id] },
  )
  const l = data?.data || data
  if (!id) return null

  return (
    <Modal open={!!id} onClose={onClose} title={l?.name || 'Leader details'} subtitle={l ? `${l.position || ''} · ${l.party || ''}` : ''} wide>
      {loading && <LoadingState />}
      {l && (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar name={l.name} src={l.avatar_url} size="lg" />
            <div>
              <p className="font-bold text-ink-1">{l.name}</p>
              <p className="text-xs text-ink-2">{l.position} · {l.party} · {l.country}</p>
              <Badge tone={l.is_active ? 'green' : 'slate'} className="mt-1">{l.is_active ? 'Monitoring active' : 'Paused'}</Badge>
            </div>
          </div>

          {l.platform_breakdown?.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-2">Platform breakdown</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {l.platform_breakdown.map((p) => (
                  <div key={p.platform} className="rounded-xl bg-background p-3 text-center">
                    <p className="text-sm font-extrabold capitalize text-ink-1">{p.platform}</p>
                    <p className="text-[10px] text-ink-2">{formatNumber(p.posts)} posts · {formatNumber(p.engagement)} eng.</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-2">Tracked keywords</p>
            {l.keywords?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {l.keywords.map((k) => <Badge key={k.keyword} tone={k.is_active ? 'navy' : 'slate'}>#{k.keyword}</Badge>)}
              </div>
            ) : <p className="text-xs text-ink-2">No keywords linked yet — add them under Keywords & Hashtags.</p>}
          </div>

          <p className="text-[11px] text-ink-2">Added {formatDateTime(l.created_at)}</p>
        </div>
      )}
    </Modal>
  )
}
