import { useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import toast from 'react-hot-toast'
import { Bell, CheckCheck, Filter } from 'lucide-react'
import { notificationService } from '../../services/notificationService'
import { useFetch } from '../../hooks/useFetch'
import { PageHeader, Card, Badge, Button, Select, Pagination, LoadingState, ErrorState, EmptyState } from '../../components/common'
import { timeAgo } from '../../lib/utils'

const TYPE_TONE = { monitoring: 'blue', approval: 'amber', schedule: 'navy', system: 'slate', sync: 'green', alert: 'red' }
const CATS = { monitoring: ['monitoring', 'alert', 'sync'], approval: ['approval'] }

export default function Notifications() {
  const [params, setParams] = useSearchParams()
  const cat = params.get('cat') || ''
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)

  const { data, loading, error, reload } = useFetch(
    () => notificationService.list({ page, limit: 20, unread: unreadOnly ? 1 : undefined }),
    {}, { deps: [unreadOnly, page] },
  )

  let items = data?.items || []
  if (cat) {
    const allowed = CATS[cat] || [cat]
    items = items.filter((n) => allowed.includes(n.type))
  }
  if (type) items = items.filter((n) => n.type === type)

  const unread = data?.unread_count ?? 0

  const markRead = async (n) => {
    if (n.is_read) return
    try { await notificationService.markRead({ id: n.id }); reload() } catch (e) { toast.error(e.message) }
  }
  const markAll = async () => {
    try { await notificationService.markAllRead(); toast.success('All marked as read'); reload() } catch (e) { toast.error(e.message) }
  }

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle={`${unread} unread notification${unread === 1 ? '' : 's'}`}
        actions={<Button variant="outline" icon={CheckCheck} onClick={markAll} disabled={!unread}>Mark all read</Button>}
      />

      {/* Category tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[['', 'All'], ['monitoring', 'Monitoring Alerts'], ['approval', 'Approval Alerts']].map(([k, l]) => (
          <Link key={k} to={k ? `/notifications?cat=${k}` : '/notifications'} aria-current={cat === k ? 'page' : undefined}
            className={`rounded-xl px-4 py-2 text-[14px] font-semibold transition ${cat === k ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]' : 'bg-white border border-[#E5E7EB] text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#111827]'}`}>
            {l}
          </Link>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-[#E5E7EB] p-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#6B7280]">
            <Filter className="h-4 w-4" /> Filters
          </div>
          <Select value={type} onChange={(e) => setType(e.target.value)} className="w-48">
            <option value="">All types</option>
            {['monitoring', 'approval', 'schedule', 'system', 'sync', 'alert'].map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
          </Select>
          <label className="flex items-center gap-2 text-[14px] font-semibold text-[#6B7280]">
            <input type="checkbox" checked={unreadOnly} onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1) }} className="h-4 w-4 accent-[#2563EB]" />
            Unread only
          </label>
        </div>

        {loading ? <LoadingState />
          : error ? <ErrorState message={error.message} onRetry={reload} />
          : items.length === 0 ? <EmptyState title="No notifications" hint="Monitoring alerts, approvals and system events will appear here." icon={Bell} />
          : (
            <div className="divide-y divide-[#E5E7EB]">
              {items.map((n, i) => (
                <motion.button
                  key={n.id}
                  initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}
                  onClick={() => markRead(n)}
                  className={`flex w-full items-start gap-4 px-5 py-4 group text-left transition hover:bg-[#F8FAFC] ${n.is_read ? '' : 'bg-[#EFF6FF]/40'}`}
                >
                  <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${n.is_read ? 'bg-[#E5E7EB]' : 'bg-[#2563EB] ring-4 ring-[#EFF6FF]'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[16px] font-semibold text-[#111827]">{n.title}</p>
                      <Badge tone={TYPE_TONE[n.type] || 'slate'} className="capitalize">{n.type}</Badge>
                    </div>
                    <p className="mt-1 text-[15px] leading-relaxed text-[#6B7280] group-hover:text-[#111827]">{n.message}</p>
                    <p className="mt-1.5 text-[13px] text-[#6B7280]">{timeAgo(n.created_at)} · {n.is_read ? 'Read' : 'Unread'}</p>
                  </div>
                  {n.link && <span className="shrink-0 text-[14px] font-semibold text-[#2563EB]">Open →</span>}
                </motion.button>
              ))}
            </div>
          )}
        <Pagination page={data?.page || page} limit={data?.limit || 20} total={data?.total || 0} onChange={setPage} />
      </Card>
    </div>
  )
}
