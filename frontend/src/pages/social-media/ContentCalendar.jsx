import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import listPlugin from '@fullcalendar/list'
import interactionPlugin from '@fullcalendar/interaction'
import { CalendarPlus, Clock, Pencil, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import {
  Badge, Button, Card, ConfirmDialog, Field, Input, Modal, PageHeader, Select, Textarea,
} from '../../components/common'
import { postService } from '../../services/postService'
import { socialAccountService } from '../../services/socialAccountService'
import { useFetch } from '../../hooks/useFetch'
import { formatDateTime, platformMeta } from '../../lib/utils'

const STATUS_META = {
  draft: { label: 'Draft', tone: 'slate', bg: '#F8FAFC', border: '#CBD5E1', text: '#475569' },
  pending: { label: 'Pending Approval', tone: 'amber', bg: '#FFFBEB', border: '#FCD34D', text: '#B45309' },
  scheduled: { label: 'Scheduled', tone: 'navy', bg: '#EFF6FF', border: '#60A5FA', text: '#1D4ED8' },
  published: { label: 'Published', tone: 'green', bg: '#ECFDF5', border: '#6EE7B7', text: '#047857' },
  failed: { label: 'Failed', tone: 'red', bg: '#FEF2F2', border: '#FCA5A5', text: '#B91C1C' },
}

const PLATFORMS = ['facebook', 'instagram', 'youtube', 'tiktok', 'linkedin']

export default function ContentCalendar() {
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState(null)
  const [editing, setEditing] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [platformFilter, setPlatformFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [busy, setBusy] = useState(false)

  // Create / Multi-schedule form state
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [selectedAccounts, setSelectedAccounts] = useState([])
  const [postStatus, setPostStatus] = useState('scheduled')
  const [slots, setSlots] = useState([''])

  // Edit form state
  const [editTitle, setEditTitle] = useState('')
  const [editContent, setEditContent] = useState('')
  const [editTime, setEditTime] = useState('')

  const { data, loading, error, reload } = useFetch(() => postService.schedule({}))
  const { data: allPosts } = useFetch(() => postService.list({ limit: 100 }))
  const { data: accountsData } = useFetch(() => socialAccountService.list({}))

  const accounts = (accountsData?.items || []).filter((a) => PLATFORMS.includes(a.platform))

  // Pre-fill scheduler if navigated from "Schedule Post at This Time"
  useEffect(() => {
    const scheduleAt = params.get('scheduleAt')
    const plat = params.get('platform')
    if (scheduleAt) {
      setSlots([scheduleAt.slice(0, 16)])
      if (plat && accounts.length) {
        const match = accounts.find((a) => a.platform === plat)
        if (match) setSelectedAccounts([String(match.id)])
      }
      setCreateOpen(true)
      setParams({}, { replace: true })
    }
  }, [params, accounts.length])

  const events = useMemo(() => {
    const scheduledItems = (data?.items || []).map((s) => ({
      ...s,
      event_status: s.status || s.post_status || 'scheduled',
      event_date: s.scheduled_for,
      is_scheduled: true,
    }))
    const draftItems = (allPosts?.items || [])
      .filter((p) => (p.status === 'draft' || p.status === 'pending') && !scheduledItems.some((s) => s.post_id === p.id))
      .map((p) => ({
        ...p,
        post_id: p.id,
        event_status: p.status,
        event_date: p.created_at,
        is_scheduled: false,
      }))

    return [...scheduledItems, ...draftItems]
      .filter((item) => {
        if (platformFilter && item.platform !== platformFilter) return false
        if (statusFilter && item.event_status !== statusFilter) return false
        return true
      })
      .map((item) => {
        const meta = platformMeta(item.platform)
        const st = STATUS_META[item.event_status] || STATUS_META.scheduled
        return {
          id: String(item.schedule_id || `post-${item.id}`),
          title: `${meta.label}: ${item.title || (item.content || '').slice(0, 36) || 'Untitled'}`,
          start: item.event_date,
          backgroundColor: st.bg,
          borderColor: st.border,
          textColor: st.text,
          editable: item.is_scheduled && item.event_status === 'scheduled',
          extendedProps: { ...item, platformLabel: meta.label, statusMeta: st },
        }
      })
  }, [data, allPosts, platformFilter, statusFilter])

  const openNewForDate = (dateStr) => {
    const base = dateStr.includes('T') ? dateStr.slice(0, 16) : `${dateStr.slice(0, 10)}T09:00`
    setTitle('')
    setContent('')
    setPostStatus('scheduled')
    setSlots([base])
    if (accounts.length && selectedAccounts.length === 0) {
      setSelectedAccounts([String(accounts[0].id)])
    }
    setCreateOpen(true)
  }

  const handleEventDrop = async (info) => {
    const props = info.event.extendedProps
    const schedId = props.schedule_id || props.id
    if (!props.is_scheduled || !schedId) {
      info.revert()
      return
    }
    try {
      await postService.reschedule(schedId, info.event.start.toISOString())
      toast.success(`Rescheduled to ${formatDateTime(info.event.start)} (Asia/Colombo)`)
      reload()
    } catch (e) {
      info.revert()
      toast.error(e.message || 'Could not reschedule post')
    }
  }

  const handleCreateSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim() || !content.trim()) {
      toast.error('Title and caption are required')
      return
    }
    const targetAccounts = selectedAccounts.length ? selectedAccounts : [null]
    const validSlots = slots.filter(Boolean)
    if (postStatus === 'scheduled' && validSlots.length === 0) {
      toast.error('Select at least one schedule date & time')
      return
    }

    setBusy(true)
    try {
      let created = 0
      for (const accId of targetAccounts) {
        if (postStatus === 'scheduled') {
          for (const slot of validSlots) {
            await postService.create({
              title: title.trim(),
              content: content.trim(),
              account_id: accId ? Number(accId) : null,
              status: 'draft',
              scheduled_for: new Date(slot).toISOString(),
            })
            created++
          }
        } else {
          await postService.create({
            title: title.trim(),
            content: content.trim(),
            account_id: accId ? Number(accId) : null,
            status: postStatus,
          })
          created++
        }
      }
      toast.success(`Created ${created} calendar item${created === 1 ? '' : 's'}`)
      setCreateOpen(false)
      reload()
    } catch (err) {
      toast.error(err.message || 'Failed to schedule post')
    } finally {
      setBusy(false)
    }
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!selected) return
    setBusy(true)
    try {
      const postId = selected.post_id || selected.id
      await postService.update(postId, { title: editTitle, content: editContent })
      if (selected.is_scheduled && editTime) {
        await postService.reschedule(selected.schedule_id || selected.id, new Date(editTime).toISOString())
      }
      toast.success('Post updated')
      setEditing(false)
      setSelected(null)
      reload()
    } catch (err) {
      toast.error(err.message || 'Update failed')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      if (deleteTarget.is_scheduled && deleteTarget.schedule_id) {
        await postService.cancelSchedule(deleteTarget.schedule_id)
      }
      await postService.remove(deleteTarget.post_id || deleteTarget.id)
      toast.success('Post deleted')
      setDeleteTarget(null)
      setSelected(null)
      reload()
    } catch (err) {
      toast.error(err.message || 'Delete failed')
    } finally {
      setBusy(false)
    }
  }

  const toggleAccount = (id) => {
    setSelectedAccounts((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Content Calendar"
        subtitle="Plan, drag-and-drop reschedule, and publish across Facebook, Instagram, YouTube, TikTok & LinkedIn (Asia/Colombo)"
        actions={
          <Button icon={CalendarPlus} onClick={() => openNewForDate(new Date().toISOString())}>
            Schedule Post
          </Button>
        }
      />

      {/* Filters & Status Legend */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {Object.entries(STATUS_META).map(([k, m]) => (
              <Badge key={k} tone={m.tone}>{m.label}</Badge>
            ))}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Select value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)} className="w-44">
              <option value="">All Platforms</option>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>{platformMeta(p).label}</option>
              ))}
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
              <option value="">All Statuses</option>
              {Object.entries(STATUS_META).map(([k, m]) => (
                <option key={k} value={k}>{m.label}</option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      <Card className="content-calendar min-w-0 p-3 sm:p-5">
        {loading && <p className="py-16 text-center text-[15px] text-[#6B7280]">Loading calendar…</p>}
        {error && <p className="py-16 text-center text-[15px] text-[#DC4545]">{error.message}</p>}
        {!loading && !error && (
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek',
            }}
            events={events}
            eventClick={(info) => {
              const p = info.event.extendedProps
              setSelected(p)
              setEditTitle(p.title || '')
              setEditContent(p.content || '')
              setEditTime(p.scheduled_for ? new Date(p.scheduled_for).toISOString().slice(0, 16) : '')
              setEditing(false)
            }}
            eventDrop={handleEventDrop}
            height="auto"
            nowIndicator
            editable
            selectable
            select={(info) => openNewForDate(info.startStr)}
          />
        )}
      </Card>

      {/* Event Details / Edit Modal */}
      <Modal
        open={!!selected}
        onClose={() => { setSelected(null); setEditing(false) }}
        title={editing ? 'Edit Scheduled Post' : (selected?.title || 'Scheduled Post')}
        subtitle={selected ? `${selected.platformLabel} · ${selected.account_name || 'Unassigned account'}` : ''}
        wide
      >
        {selected && !editing && (
          <div className="space-y-4">
            <p className="whitespace-pre-wrap rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-[15px] leading-relaxed text-[#111827]">
              {selected.content || 'No caption provided.'}
            </p>
            {selected.media_url && <img src={selected.media_url} className="max-h-56 w-full rounded-xl object-cover" alt="" />}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Scheduled Time', formatDateTime(selected.event_date)],
                ['Calendar Status', selected.statusMeta?.label || selected.event_status],
                ['Post Pipeline', selected.post_status || selected.status],
                ['Account Handle', selected.handle || '—'],
              ].map(([l, v]) => (
                <div key={l} className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                  <p className="text-[13px] font-medium text-[#6B7280]">{l}</p>
                  <p className="mt-1 text-[14px] font-semibold capitalize text-[#111827]">{v}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <Button variant="danger" size="sm" icon={Trash2} onClick={() => setDeleteTarget(selected)}>
                Delete Post
              </Button>
              <Button variant="outline" size="sm" icon={Pencil} onClick={() => setEditing(true)}>
                Edit / Reschedule
              </Button>
            </div>
          </div>
        )}

        {selected && editing && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <Field label="Post Title" required>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
            </Field>
            <Field label="Post Caption" required>
              <Textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} required />
            </Field>
            {selected.is_scheduled && (
              <Field label="Schedule Date & Time (Asia/Colombo)">
                <Input type="datetime-local" value={editTime} onChange={(e) => setEditTime(e.target.value)} />
              </Field>
            )}
            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
              <Button type="submit" loading={busy}>Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Create / Multiple Post Scheduling Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Schedule New Post"
        subtitle="Select one or more platforms and publishing times (Asia/Colombo)"
        wide
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <Field label="Select Platforms / Accounts">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {accounts.map((a) => {
                const checked = selectedAccounts.includes(String(a.id))
                const meta = platformMeta(a.platform)
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => toggleAccount(String(a.id))}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                      checked ? 'border-[#2563EB] bg-[#EFF6FF] text-[#111827]' : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div>
                      <p className="text-[14px] font-semibold text-[#111827]">{meta.label} · {a.account_name}</p>
                      <p className="text-[13px] text-[#6B7280]">{a.handle || a.status}</p>
                    </div>
                    <Badge tone={checked ? 'navy' : 'slate'}>{checked ? 'Selected' : 'Select'}</Badge>
                  </button>
                )
              })}
              {accounts.length === 0 && (
                <p className="text-[14px] text-[#6B7280]">No connected accounts yet — post will be saved to pipeline.</p>
              )}
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Post Title" required>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Clean Energy Briefing" required />
            </Field>
            <Field label="Post Status">
              <Select value={postStatus} onChange={(e) => setPostStatus(e.target.value)}>
                <option value="scheduled">Scheduled</option>
                <option value="draft">Draft</option>
                <option value="pending">Pending Approval</option>
              </Select>
            </Field>
          </div>

          <Field label="Caption / Message" required>
            <Textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write your post content…" required />
          </Field>

          {postStatus === 'scheduled' && (
            <Field label="Schedule Date & Time Slots (Multiple allowed)" hint="Times use Asia/Colombo timezone.">
              <div className="space-y-2">
                {slots.map((slot, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    <Input
                      type="datetime-local"
                      value={slot}
                      onChange={(e) => setSlots((prev) => prev.map((s, i) => (i === idx ? e.target.value : s)))}
                    />
                    {slots.length > 1 && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}>
                        Remove
                      </Button>
                    )}
                  </div>
                ))}
                <Button type="button" variant="flag" size="sm" icon={Plus} onClick={() => setSlots((prev) => [...prev, prev[prev.length - 1] || ''])}>
                  Add Another Time Slot
                </Button>
              </div>
            </Field>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={busy}>Save to Calendar</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        danger
        loading={busy}
        title="Delete scheduled post?"
        message="This removes the post from the content calendar. This action cannot be undone."
        confirmLabel="Delete Post"
      />
    </div>
  )
}
