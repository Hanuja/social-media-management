import { useState } from 'react'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { CalendarClock, Ban, RefreshCw, AlertTriangle } from 'lucide-react'
import { postService, isPostAdmin } from '../../services/postService'
import { useAuth } from '../../context/AuthContext'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, Badge, Button, Modal, Input, Field,
  LoadingState, ErrorState, EmptyState, TableSkeleton, Pagination,
} from '../../components/common'
import { platformMeta, formatDateTime } from '../../lib/utils'

export default function ScheduledPosts() {
  const { user } = useAuth()
  const canManage = isPostAdmin(user)
  const [page, setPage] = useState(1)
  const [resched, setResched] = useState(null)
  const [cancelId, setCancelId] = useState(null)
  const [modeChange, setModeChange] = useState(null)
  const [busy, setBusy] = useState(null)

  const { data, loading, error, reload } = useFetch(
    () => postService.schedule({ page, limit: 15 }),
    {}, { deps: [page] },
  )

  const items = data?.items || []
  const total = data?.total || items.length

  const doReschedule = async () => {
    setBusy(resched.id)
    try {
      await postService.reschedule(resched.id, new Date(resched.scheduled_for).toISOString())
      toast.success('Post rescheduled')
      setResched(null); reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  const changeMode = async () => {
    setBusy(modeChange.id)
    try {
      await postService.setAutoPublish(modeChange.id, !modeChange.auto_publish)
      toast.success(modeChange.auto_publish ? 'Automatic publishing disabled' : 'Automatic publishing enabled')
      setModeChange(null)
      reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  const doCancel = async () => {
    setBusy(cancelId)
    try {
      await postService.cancelSchedule(cancelId)
      toast.success('Schedule cancelled')
      setCancelId(null); reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  return (
    <div>
      <PageHeader title="Scheduled Posts" subtitle="Planning dates are reminders. Automatic publishing requires an approved post, eligible accounts, and a configured server worker." />

      <Card>
        {loading ? <TableSkeleton rows={5} cols={5} />
          : error ? <ErrorState message={error.message} onRetry={reload} />
          : items.length === 0 ? <EmptyState title="Nothing scheduled" hint="Approved posts with a scheduled time will appear here." icon={CalendarClock} />
          : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-[10px] font-bold uppercase tracking-wider text-ink-2">
                    <th className="px-5 py-3">Post</th>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Scheduled For</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((s, i) => {
                    const meta = platformMeta(s.platform)
                    const Icon = meta.icon
                    const failed = s.status === 'failed'
                    return (
                      <motion.tr key={s.id || s.schedule_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}
                        className="border-b border-line/60 transition hover:bg-hover">
                        <td className="max-w-[300px] px-5 py-3.5">
                          <p className="truncate font-bold text-ink-1">{s.title || 'Untitled'}</p>
                          <p className="truncate text-[11px] text-ink-2">{s.account_name} · {(s.content || '').slice(0, 60)}</p>
                          {s.media_url && <img src={s.media_url} className="mt-2 h-12 w-12 rounded-lg object-cover" alt="" />}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-1">
                            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary text-surface"><Icon className="h-3 w-3" /></span>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-ink-2">{formatDateTime(s.scheduled_for)}</td>
                        <td className="px-4 py-3.5">
                          <Badge tone={failed ? 'red' : s.status === 'published' ? 'green' : 'blue'}>{s.status}</Badge>
                          <p className="mt-1 text-[11px] text-ink-2">{s.auto_publish ? 'Automatic publishing' : 'Planning only'}</p>
                          {s.error_message && <p className="mt-1 flex items-center gap-1 text-[10px] text-ink-1"><AlertTriangle className="h-3 w-3" />{s.error_message}</p>}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            {canManage && s.status === 'scheduled' && (
                              <>
                                {(s.auto_publish || (s.post_status === 'approved' && Number(s.eligible_destination_count) > 0 && new Date(s.scheduled_for) > new Date())) &&
                                  <Button size="sm" variant="outline" onClick={() => setModeChange(s)}>{s.auto_publish ? 'Disable auto' : 'Enable auto'}</Button>}
                                <button onClick={() => {
                                  const time = new Date(s.scheduled_for)
                                  const local = new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                                  setResched({ id: s.id, scheduled_for: local })
                                }} className="rounded-lg p-1.5 text-ink-2 hover:bg-hover hover:text-primary" aria-label="Reschedule"><RefreshCw className="h-4 w-4" /></button>
                                <button onClick={() => setCancelId(s.id)}
                                  className="rounded-lg p-1.5 text-ink-2 hover:bg-hover hover:text-ink-1" aria-label="Cancel schedule"><Ban className="h-4 w-4" /></button>
                              </>
                            )}
                          </div>
                        </td>
                      </motion.tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        <Pagination page={data?.page || page} limit={data?.limit || 15} total={total} onChange={setPage} />
      </Card>

      {/* Reschedule modal */}
      <Modal open={!!resched} onClose={() => setResched(null)} title="Reschedule post">
        <div className="space-y-4">
          <Field label="New date & time" required>
            <Input type="datetime-local" value={resched?.scheduled_for ? resched.scheduled_for.slice(0, 16) : ''}
              onChange={(e) => setResched({ ...resched, scheduled_for: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResched(null)}>Cancel</Button>
            <Button disabled={!resched?.scheduled_for} loading={busy === resched?.id} onClick={doReschedule}>Save</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!modeChange} onClose={() => { if (!busy) setModeChange(null) }} title={modeChange?.auto_publish ? 'Disable automatic publishing?' : 'Enable automatic publishing?'}>
        <p className="text-sm text-ink-2">{modeChange?.auto_publish
          ? 'The date stays on your calendar, but the worker will no longer publish it.'
          : `The worker may publish this approved post to ${modeChange?.eligible_destination_count} eligible destination(s) at the scheduled time. The server worker must be configured.`}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" disabled={!!busy} onClick={() => setModeChange(null)}>Cancel</Button>
          <Button loading={!!busy} onClick={changeMode}>Confirm</Button>
        </div>
      </Modal>
      {cancelId && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink-1/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-surface p-6 shadow-2xl">
            <h3 className="text-base font-bold text-ink-1">Cancel schedule?</h3>
            <p className="mt-2 text-sm text-ink-2">The post will be removed from the publishing queue. The draft remains editable.</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCancelId(null)}>Keep</Button>
              <Button variant="danger" loading={busy === cancelId} onClick={doCancel}>Cancel schedule</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
