import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Landmark, Plus, ExternalLink, Trash2, Search, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { issuesService } from '../../services/issuesService'
import { detectedPostService } from '../../services/detectedPostService'
import { useFetch } from '../../hooks/useFetch'
import { useDebounce } from '../../hooks/useDebounce'
import {
  PageHeader, Card, CardHeader, Badge, Button, Input, Textarea, Select, Field, Modal, ConfirmDialog,
  Pagination, LoadingState, ErrorState, EmptyState,
} from '../../components/common'
import { formatDate } from '../../lib/utils'
import { DataStatusBadge } from '../trending/components'

const EMPTY = { title: '', summary: '', source_name: '', source_url: '', category_id: '', published_date: '' }

export default function GovernmentUpdates() {
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const dq = useDebounce(q)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const meta = useFetch(() => detectedPostService.filters())
  const list = useFetch(
    () => issuesService.governmentUpdates({ q: dq || undefined, category_id: category || undefined, page, limit: 10 }),
    {}, { deps: [dq, category, page] },
  )
  const items = list.data?.items || []
  const total = list.data?.total || 0

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async () => {
    if (!form.title.trim()) { toast.error('Title is required'); return }
    if (!form.source_name.trim()) { toast.error('Source name is required'); return }
    if (!/^https:\/\/.+/.test(form.source_url.trim())) { toast.error('A real https source URL is required'); return }
    setSaving(true)
    try {
      await issuesService.createGovernmentUpdate({
        title: form.title.trim(), summary: form.summary.trim() || null,
        source_name: form.source_name.trim(), source_url: form.source_url.trim(),
        category_id: form.category_id || null, published_date: form.published_date || null,
      })
      toast.success('Official update added')
      setOpen(false); setForm(EMPTY); list.reload()
    } catch (e) {
      toast.error(e.message || 'Could not add update')
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await issuesService.deleteGovernmentUpdate(deleteId)
      toast.success('Update removed')
      setDeleteId(null); list.reload()
    } catch (e) {
      toast.error(e.message || 'Could not remove update')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Government & Official Updates"
        subtitle="Verified announcements from government and public sources — clearly distinguished from social media claims."
        actions={<Button icon={Plus} onClick={() => setOpen(true)}>Add official update</Button>}
      />

      <Card className="mb-5 border-blue-200 bg-blue-50/50 p-4">
        <p className="flex items-start gap-2 text-[13px] leading-relaxed text-ink-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          Every entry here must link to a real official source URL. These are government/public-source statements,
          not public opinion — they are never mixed into social trend counts.
        </p>
      </Card>

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" />
            <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Search title, summary or source…" className="pl-9" />
          </div>
          <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }}>
            <option value="">All categories</option>
            {(meta.data?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
          </Select>
        </div>
      </Card>

      {list.loading ? <Card><LoadingState label="Loading official updates…" /></Card>
        : list.error ? <Card><ErrorState message={list.error.message} onRetry={list.reload} /></Card>
        : items.length === 0 ? (
          <Card><EmptyState icon={Landmark} title="No official updates yet"
            hint="Add government or public-source announcements with a real source URL. Nothing is fabricated."
            action={<Button variant="outline" icon={Plus} onClick={() => setOpen(true)}>Add official update</Button>} /></Card>
        ) : (
          <div className="space-y-4">
            {items.map((g) => (
              <Card key={g.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-bold text-ink-1">{g.title}</h3>
                      <DataStatusBadge status={g.data_status} />
                      {g.category_name && (
                        <Link to={`/trending/categories/${g.category_slug}`}><Badge tone="navy">{g.category_name}</Badge></Link>
                      )}
                    </div>
                    {g.summary && <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2">{g.summary}</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-2">
                      <span className="font-semibold text-ink-1">{g.source_name}</span>
                      {g.published_date && <span>Published {formatDate(g.published_date)}</span>}
                      <a href={g.source_url} target="_blank" rel="noreferrer"
                        className="flex items-center gap-1 font-bold text-primary hover:underline">
                        Official source <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                  <button onClick={() => setDeleteId(g.id)} className="rounded-lg p-2 text-ink-2 transition hover:bg-rose-50 hover:text-[#DC4545]" aria-label="Delete update">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}

      <div className="mt-5">
        <Pagination page={list.data?.page || page} limit={list.data?.limit || 10} total={total} onChange={setPage} />
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add official update" subtitle="Government / public-source announcement with a real source URL" wide>
        <div className="space-y-4">
          <Field label="Title" required><Input value={form.title} onChange={set('title')} placeholder="e.g. Ministry announces new welfare scheme" /></Field>
          <Field label="Summary"><Textarea value={form.summary} onChange={set('summary')} placeholder="Short factual summary of the announcement…" className="min-h-[90px]" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Source name" required><Input value={form.source_name} onChange={set('source_name')} placeholder="e.g. Ministry of Finance" /></Field>
            <Field label="Published date"><Input type="date" value={form.published_date} onChange={set('published_date')} /></Field>
          </div>
          <Field label="Source URL" required hint="Must be a real https link to the official announcement.">
            <Input value={form.source_url} onChange={set('source_url')} placeholder="https://www.gov.lk/…" />
          </Field>
          <Field label="Issue category">
            <Select value={form.category_id} onChange={set('category_id')}>
              <option value="">Uncategorized</option>
              {(meta.data?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
            </Select>
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={saving} onClick={submit}>Add update</Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog open={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={confirmDelete}
        title="Remove official update?" message="This will permanently remove the update from the official records."
        confirmLabel="Remove" danger loading={deleting} />
    </div>
  )
}