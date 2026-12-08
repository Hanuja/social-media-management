import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { Plus, Search, Hash, Trash2, Pencil, TrendingUp } from 'lucide-react'
import { monitoringService } from '../../services/monitoringService'
import { leaderService } from '../../services/leaderService'
import { useFetch } from '../../hooks/useFetch'
import { useDebounce } from '../../hooks/useDebounce'
import {
  PageHeader, Card, Button, Badge, Input, Select, Field, Modal, Toggle,
  Pagination, LoadingState, ErrorState, EmptyState, TableSkeleton, ConfirmDialog,
} from '../../components/common'
import { formatNumber, formatDateTime } from '../../lib/utils'

export default function Keywords() {
  const [q, setQ] = useState('')
  const [leaderId, setLeaderId] = useState('')
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(false)
  const [editKw, setEditKw] = useState(null)
  const [deleteId, setDeleteId] = useState(null)
  const [busy, setBusy] = useState(null)
  const dq = useDebounce(q)

  const keywords = useFetch(
    () => monitoringService.keywords({ q: dq || undefined, leader_id: leaderId || undefined, page, limit: 15 }),
    {}, { deps: [dq, leaderId, page] },
  )
  const leaders = useFetch(() => leaderService.list({ limit: 100 }))

  const items = keywords.data?.items || []
  const total = keywords.data?.total || 0
  const leaderOptions = leaders.data?.items || []

  const toggle = async (k) => {
    setBusy(k.id)
    try {
      await monitoringService.updateKeyword(k.id, { is_active: !k.is_active })
      toast.success(k.is_active ? 'Tracking paused' : 'Tracking enabled')
      keywords.reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  const doDelete = async () => {
    setBusy(deleteId)
    try {
      await monitoringService.deleteKeyword(deleteId)
      toast.success('Keyword removed')
      setDeleteId(null); keywords.reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  const totalDetections = items.reduce((s, k) => s + (Number(k.detections) || 0), 0)

  return (
    <div>
      <PageHeader
        title="Keywords & Hashtags"
        subtitle={`${total} tracked terms · ${formatNumber(totalDetections)} detections on this page`}
        actions={<Button icon={Plus} onClick={() => { setEditKw(null); setModal(true) }}>Add Keyword</Button>}
      />

      <Card className="mb-5">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" />
            <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Search keywords…" className="pl-9" />
          </div>
          <Select value={leaderId} onChange={(e) => { setLeaderId(e.target.value); setPage(1) }} className="w-56">
            <option value="">All leaders</option>
            {leaderOptions.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </div>
      </Card>

      <Card>
        {keywords.loading ? <TableSkeleton rows={6} cols={5} />
          : keywords.error ? <ErrorState message={keywords.error.message} onRetry={keywords.reload} />
          : items.length === 0 ? <EmptyState title="No keywords tracked" hint="Add keywords or hashtags to monitor public conversations." action={<Button size="sm" icon={Plus} onClick={() => setModal(true)}>Add Keyword</Button>} />
          : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-[10px] font-bold uppercase tracking-wider text-ink-2">
                    <th className="px-5 py-3">Keyword</th>
                    <th className="px-4 py-3">Leader</th>
                    <th className="px-4 py-3">Detections</th>
                    <th className="px-4 py-3">Last Detected</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((k, i) => (
                    <motion.tr key={k.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}
                      className="border-b border-line/60 transition hover:bg-hover">
                      <td className="px-5 py-3.5">
                        <Link to={`/trending/keywords/${k.id}`} className="flex items-center gap-2 font-bold text-ink-1 hover:text-primary hover:underline" title="View collected posts for this keyword">
                          <Hash className="h-4 w-4 text-primary" /> {k.keyword}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-ink-2">{k.leader_name || '— all —'}</td>
                      <td className="px-4 py-3.5">
                        <span className="flex items-center gap-1 text-xs font-bold text-ink-1">
                          <TrendingUp className="h-3.5 w-3.5 text-primary" /> {formatNumber(k.detections)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-ink-2">{k.last_detected_at ? formatDateTime(k.last_detected_at) : 'Never'}</td>
                      <td className="px-4 py-3.5">
                        <Toggle checked={!!k.is_active} onChange={() => toggle(k)} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex justify-end gap-1">
                          <button onClick={() => { setEditKw(k); setModal(true) }} className="rounded-lg p-1.5 text-ink-2 hover:bg-hover hover:text-primary"><Pencil className="h-4 w-4" /></button>
                          <button onClick={() => setDeleteId(k.id)} className="rounded-lg p-1.5 text-ink-2 hover:bg-hover hover:text-ink-1"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        <Pagination page={keywords.data?.page || page} limit={keywords.data?.limit || 15} total={total} onChange={setPage} />
      </Card>

      <KeywordModal keyword={editKw} open={modal} leaders={leaderOptions} onClose={() => setModal(false)}
        onDone={() => { setModal(false); setEditKw(null); keywords.reload() }} />
      <ConfirmDialog open={!!deleteId} onClose={() => setDeleteId(null)} danger
        title="Delete keyword?" message="The keyword will stop being monitored. Historical detections are kept."
        confirmLabel="Delete" loading={busy === deleteId} onConfirm={doDelete} />
    </div>
  )
}

function KeywordModal({ keyword, open, leaders, onClose, onDone }) {
  const [keywordText, setKeywordText] = useState(keyword?.keyword || '')
  const [leaderId, setLeaderId] = useState(keyword?.leader_id ? String(keyword.leader_id) : '')
  const [active, setActive] = useState(keyword ? !!keyword.is_active : true)
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!keywordText.trim()) { toast.error('Enter a keyword'); return }
    setLoading(true)
    try {
      const payload = { keyword: keywordText.trim(), leader_id: leaderId || null, is_active: active }
      if (keyword) await monitoringService.updateKeyword(keyword.id, payload)
      else await monitoringService.createKeyword(payload)
      toast.success(keyword ? 'Keyword updated' : 'Keyword added')
      onDone()
    } catch (err) { toast.error(err.message) } finally { setLoading(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={keyword ? 'Edit Keyword' : 'Add Keyword'} subtitle="Terms to monitor across platforms">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Keyword or hashtag" required>
          <Input value={keywordText} onChange={(e) => setKeywordText(e.target.value)} placeholder="e.g. infrastructure or #YouthJobs" autoFocus />
        </Field>
        <Field label="Associate leader (optional)">
          <Select value={leaderId} onChange={(e) => setLeaderId(e.target.value)}>
            <option value="">General monitoring</option>
            {leaders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </Field>
        <Toggle checked={active} onChange={setActive} label="Active tracking" />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={loading}>{keyword ? 'Save' : 'Add keyword'}</Button>
        </div>
      </form>
    </Modal>
  )
}
