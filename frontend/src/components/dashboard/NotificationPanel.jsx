import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bell } from 'lucide-react'
import toast from 'react-hot-toast'
import { notificationService } from '../../services/notificationService'
import { Card, CardHeader, Badge, EmptyState } from '../common'
import { timeAgo } from '../../lib/utils'

const TYPE_TONE = {
  monitoring: 'blue', approval: 'amber', schedule: 'navy', system: 'slate',
  sync: 'green', alert: 'red',
}

export default function NotificationPanel({ notifications = [], unread = 0, onChanged }) {
  const [busy, setBusy] = useState(null)

  const markRead = async (n) => {
    if (n.is_read) return
    setBusy(n.id)
    try {
      await notificationService.markRead({ id: n.id })
      onChanged?.()
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="Notifications"
        subtitle={unread ? `${unread} unread` : 'All caught up'}
        action={<Link to="/notifications" className="flex items-center gap-1.5 text-[14px] font-semibold text-[#2563EB] hover:underline">View all <ArrowRight className="h-4 w-4" /></Link>}
      />
      <div className="flex-1 space-y-1.5 overflow-y-auto p-3.5" style={{ maxHeight: 380 }}>
        {notifications.length === 0 && <EmptyState title="No notifications" />}
        {notifications.map((n) => (
          <button
            key={n.id}
            onClick={() => markRead(n)}
            className={`flex w-full items-start gap-3 rounded-xl px-3.5 py-3 text-left transition ${n.is_read ? 'opacity-65' : 'bg-[#EFF6FF]/60 hover:bg-[#EFF6FF]'}`}
          >
            <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.is_read ? 'bg-slate-300' : 'bg-[#2563EB]'}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-[15px] font-semibold text-[#111827]">{n.title}</p>
                <Badge tone={TYPE_TONE[n.type] || 'slate'} className="shrink-0">{n.type}</Badge>
              </div>
              <p className="mt-1 line-clamp-2 text-[14px] text-[#6B7280]">{n.message}</p>
              <p className="mt-1 text-[13px] text-[#6B7280]">{timeAgo(n.created_at)}</p>
            </div>
            {!n.is_read && <Bell className={`mt-1 h-4 w-4 shrink-0 ${busy === n.id ? 'animate-pulse text-[#2563EB]' : 'text-[#2563EB]'}`} />}
          </button>
        ))}
      </div>
    </Card>
  )
}
