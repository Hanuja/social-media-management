import { Link } from 'react-router-dom'
import { ArrowRight, FileEdit, Clock, CheckCircle2, Send, XCircle } from 'lucide-react'
import { Card, CardHeader, LoadingState } from '../common'
import { formatNumber } from '../../lib/utils'

export default function ContentOverview({ stats, byStatus = [], published, loading }) {
  const total = Number(stats?.total) || 0
  const items = [
    { key: 'draft', label: 'Drafts', icon: FileEdit, tone: 'slate' },
    { key: 'pending', label: 'Pending', icon: Clock, tone: 'amber' },
    { key: 'approved', label: 'Approved', icon: CheckCircle2, tone: 'green' },
    { key: 'published', label: 'Published', icon: Send, tone: 'navy' },
    { key: 'rejected', label: 'Rejected', icon: XCircle, tone: 'red' },
  ]
  const counts = Object.fromEntries((byStatus || []).map((s) => [s.status, Number(s.count)]))

  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="Content Pipeline"
        subtitle={`${formatNumber(total)} posts total`}
        action={<Link to="/posts" className="flex items-center gap-1.5 text-[14px] font-semibold text-[#2563EB] hover:underline">All posts <ArrowRight className="h-4 w-4" /></Link>}
      />
      <div className="flex-1 space-y-4 p-5">
        {loading && <LoadingState />}
        {!loading && items.map(({ key, label, icon: Icon, tone }) => {
          const count = counts[key] ?? (key === 'published' ? Number(published?.published) || 0 : 0)
          const pct = total ? Math.round((count / total) * 100) : 0
          return (
            <div key={key}>
              <div className="mb-1.5 flex items-center justify-between text-[14px]">
                <span className="flex items-center gap-2 font-medium text-[#111827]">
                  <Icon className="h-4 w-4 text-[#6B7280]" /> {label}
                </span>
                <span className="font-semibold text-[#111827]">{count} <span className="font-normal text-[#6B7280]">({pct}%)</span></span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    tone === 'amber' ? 'bg-amber-400' : tone === 'green' ? 'bg-[#16A36A]' : tone === 'red' ? 'bg-[#DC4545]' : tone === 'navy' ? 'bg-[#2563EB]' : 'bg-slate-400'
                  }`}
                  style={{ width: `${Math.max(pct, count ? 4 : 0)}%` }}
                />
              </div>
            </div>
          )
        })}
        {published && (
          <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-center">
            <p className="text-[20px] font-bold text-[#111827]">{formatNumber(published.likes ?? 0)}</p>
            <p className="text-[13px] font-medium text-[#6B7280]">Published likes</p>
          </div>
        )}
      </div>
    </Card>
  )
}
