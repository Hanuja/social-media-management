import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts'
import { dashboardService } from '../../services/dashboardService'
import { leaderService } from '../../services/leaderService'
import { useFetch } from '../../hooks/useFetch'
import { PageHeader, Card, CardHeader, Badge, LoadingState, ErrorState, EmptyState, Avatar, chartTooltipStyle } from '../../components/common'
import { formatNumber, SENTIMENT_META } from '../../lib/utils'
import { Trophy } from 'lucide-react'


export default function LeaderPerformance() {
  const analytics = useFetch(() => dashboardService.analytics({ days: 60 }))
  const leaders = useFetch(() => leaderService.list({ limit: 50 }))

  const top = (analytics.data?.top_leaders || []).map((l, i) => ({
    rank: i + 1, name: l.name, party: l.party,
    posts: Number(l.posts), engagement: Number(l.engagement),
  }))

  const all = (leaders.data?.items || []).map((l) => ({
    ...l,
    detected: Number(l.detected_posts) || 0,
    pos: Number(l.positive_posts) || 0,
    neg: Number(l.negative_posts) || 0,
  })).sort((a, b) => b.detected - a.detected)

  const loading = analytics.loading || leaders.loading
  const error = analytics.error || leaders.error

  return (
    <div>
      <PageHeader title="Leader Performance" subtitle="Engagement and sentiment footprint per tracked leader" />
      {loading ? <Card><LoadingState label="Loading performance…" /></Card>
        : error ? <Card><ErrorState message={error.message} onRetry={() => { analytics.reload(); leaders.reload() }} /></Card>
        : (
          <div className="space-y-6">
            <Card>
              <CardHeader title="Top Leaders by Engagement" subtitle="Last 60 days" />
              <div className="p-5">
                {top.length ? (
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={top} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 10, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} />
                        <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-ink-1)', fontWeight: 600 }} tickLine={false} axisLine={false} width={110} />
                        <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'var(--color-hover)' }} />
                        <Bar dataKey="engagement" fill="var(--color-primary)" radius={[0, 6, 6, 0]} name="Engagement" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : <EmptyState title="No engagement data" />}
              </div>
            </Card>

            <Card>
              <CardHeader title="All Tracked Leaders" subtitle="Detection counts and sentiment" />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-[10px] font-bold uppercase tracking-wider text-ink-2">
                      <th className="px-5 py-3">Leader</th>
                      <th className="px-4 py-3">Party</th>
                      <th className="px-4 py-3 text-right">Detected Posts</th>
                      <th className="px-4 py-3 text-right">Positive</th>
                      <th className="px-4 py-3 text-right">Negative</th>
                      <th className="px-4 py-3">Sentiment</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {all.map((l) => {
                      const posPct = l.detected ? Math.round((l.pos / l.detected) * 100) : 0
                      const negPct = l.detected ? Math.round((l.neg / l.detected) * 100) : 0
                      return (
                        <tr key={l.id} className="border-b border-line/60 transition hover:bg-hover">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={l.name} src={l.avatar_url} size="sm" />
                              <div>
                                <p className="font-bold text-ink-1">{l.name}</p>
                                <p className="text-[10px] text-ink-2">{l.position}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3"><Badge tone="flag">{l.party || '—'}</Badge></td>
                          <td className="px-4 py-3 text-right font-bold text-ink-1">{formatNumber(l.detected)}</td>
                          <td className="px-4 py-3 text-right text-primary font-semibold">{formatNumber(l.pos)}</td>
                          <td className="px-4 py-3 text-right text-ink-1 font-semibold">{formatNumber(l.neg)}</td>
                          <td className="px-4 py-3">
                            <div className="flex h-1.5 w-24 overflow-hidden rounded-full bg-background">
                              <div className="bg-primary" style={{ width: `${posPct}%` }} />
                              <div className="bg-ink-2" style={{ width: `${negPct}%` }} />
                            </div>
                          </td>
                          <td className="px-4 py-3"><Badge tone={l.is_active ? 'green' : 'slate'}>{l.is_active ? 'Active' : 'Paused'}</Badge></td>
                        </tr>
                      )
                    })}
                    {!all.length && <tr><td colSpan={7} className="px-5 py-8 text-center text-sm text-ink-2">No leaders tracked.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
    </div>
  )
}
