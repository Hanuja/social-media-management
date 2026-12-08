import { Link } from 'react-router-dom'
import { ArrowRight, CalendarClock } from 'lucide-react'
import { Card, CardHeader, Badge, EmptyState } from '../common'
import { platformMeta, formatDateTime } from '../../lib/utils'

export default function UpcomingPosts({ posts = [] }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="Upcoming Scheduled Posts"
        subtitle="Next in the publishing queue"
        action={<Link to="/scheduled" className="flex items-center gap-1.5 text-[14px] font-semibold text-[#2563EB] hover:underline">Schedule <ArrowRight className="h-4 w-4" /></Link>}
      />
      <div className="flex-1 space-y-3 p-4">
        {posts.length === 0 && <EmptyState title="Nothing scheduled" hint="Approved posts scheduled for publishing will appear here." />}
        {posts.map((s) => {
          const meta = platformMeta(s.platform)
          const Icon = meta.icon
          return (
            <div key={s.id} className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] p-3.5 transition hover:border-[#60A5FA]">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: meta.color }}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-[#111827]">{s.title || s.content?.slice(0, 60) || 'Untitled post'}</p>
                <p className="mt-0.5 text-[13px] text-[#6B7280]">{s.account_name} · {meta.label} · {formatDateTime(s.scheduled_for)}</p>
              </div>
              <Badge tone="navy"><CalendarClock className="h-3.5 w-3.5" /> {s.status}</Badge>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
