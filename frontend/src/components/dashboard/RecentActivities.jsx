import { motion } from 'framer-motion'
import { Card, CardHeader, EmptyState } from '../common'
import { timeAgo } from '../../lib/utils'
import { LogIn, PenSquare, Radar, Trash2, Settings, Bell } from 'lucide-react'

const ACTION_ICON = {
  'auth.login': LogIn, 'auth.logout': LogIn, 'auth.login_failed': LogIn,
  'post.create': PenSquare, 'post.update': PenSquare, 'post.delete': Trash2,
  'leader.add': Radar, 'leader.update': Radar, 'leader.delete': Trash2,
  'keyword.add': Radar, 'keyword.update': Radar, 'keyword.delete': Radar,
  'account.sync': Radar, 'account.connect': Radar, 'account.disconnect': Radar,
  'settings.update': Settings, 'notification.mark_read': Bell,
  'monitoring.sync': Radar, 'campaign.create': PenSquare,
}

export default function RecentActivities({ activities = [] }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader title="Recent Admin Activity" subtitle="Audit trail" />
      <div className="flex-1 space-y-1.5 overflow-y-auto p-4" style={{ maxHeight: 380 }}>
        {activities.length === 0 && <EmptyState title="No activity yet" />}
        {activities.map((a, i) => {
          const Icon = ACTION_ICON[a.action] || PenSquare
          return (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className="flex items-start gap-3 rounded-xl px-3 py-2.5 transition hover:bg-[#F8FAFC]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium text-[#111827]">{a.description || a.action}</p>
                <p className="mt-0.5 text-[13px] text-[#6B7280]">
                  {a.admin_name || 'System'} · {timeAgo(a.created_at)}
                </p>
              </div>
            </motion.div>
          )
        })}
      </div>
    </Card>
  )
}
