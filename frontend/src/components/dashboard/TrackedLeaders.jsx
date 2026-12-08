import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, MessageSquareWarning, ThumbsUp, ThumbsDown } from 'lucide-react'
import { Card, CardHeader, Badge, Avatar, LoadingState, EmptyState } from '../common'
import { formatNumber } from '../../lib/utils'

export default function TrackedLeaders({ leaders = [], loading }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="Tracked Leaders"
        subtitle="Sentiment footprint overview"
        action={<Link to="/leaders" className="flex items-center gap-1.5 text-[14px] font-semibold text-[#2563EB] hover:underline">Manage <ArrowRight className="h-4 w-4" /></Link>}
      />
      <div className="flex-1 space-y-3 p-4">
        {loading && <LoadingState />}
        {!loading && leaders.length === 0 && <EmptyState title="No leaders tracked" hint="Add political leaders to begin monitoring." />}
        {!loading && leaders.map((l, i) => {
          const total = Number(l.detected_posts) || 0
          const pos = Number(l.positive_posts) || 0
          const neg = Number(l.negative_posts) || 0
          const posPct = total ? Math.round((pos / total) * 100) : 0
          const negPct = total ? Math.round((neg / total) * 100) : 0
          return (
            <motion.div
              key={l.id}
              initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-center gap-3.5 rounded-2xl border border-[#E5E7EB] p-3.5 transition hover:border-[#60A5FA]"
            >
              <Avatar name={l.name} src={l.avatar_url} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-[15px] font-semibold text-[#111827]">{l.name}</p>
                  {l.party && <Badge tone="navy">{l.party}</Badge>}
                </div>
                <p className="mt-0.5 truncate text-[13px] text-[#6B7280]">{l.position || 'Public figure'}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[13px] font-medium">
                  <span className="flex items-center gap-1 text-[#16A36A]"><ThumbsUp className="h-3.5 w-3.5" />{pos}</span>
                  <span className="flex items-center gap-1 text-[#DC4545]"><ThumbsDown className="h-3.5 w-3.5" />{neg}</span>
                  <span className="flex items-center gap-1 text-[#6B7280]"><MessageSquareWarning className="h-3.5 w-3.5" />{formatNumber(total)} posts</span>
                </div>
              </div>
              <div className="w-20">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="bg-[#16A36A]" style={{ width: `${posPct}%` }} />
                  <div className="bg-[#DC4545]" style={{ width: `${negPct}%` }} />
                </div>
                <p className="mt-1.5 text-center text-[13px] font-semibold text-[#6B7280]">{posPct}% pos</p>
              </div>
            </motion.div>
          )
        })}
      </div>
    </Card>
  )
}
