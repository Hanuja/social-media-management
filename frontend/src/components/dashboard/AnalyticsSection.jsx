import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend,
} from 'recharts'
import { dashboardService } from '../../services/dashboardService'
import { useFetch } from '../../hooks/useFetch'
import { Card, CardHeader, LoadingState, ErrorState, EmptyState } from '../common'

const tooltipStyle = {
  borderRadius: 12, border: '1px solid #E5E7EB', fontSize: 13,
  boxShadow: '0 8px 24px rgba(17,24,39,0.08)',
}

export default function AnalyticsSection() {
  const [days, setDays] = useState(30)
  const { data, loading, error, reload } = useFetch(
    () => dashboardService.analytics({ days }),
    {}, { deps: [days] },
  )

  const daily = (data?.daily_posts || []).map((d) => ({
    day: d.day?.slice(5), posts: Number(d.posts),
  }))
  const sentiment = (data?.sentiment_trend || []).map((d) => ({
    day: d.day?.slice(5),
    positive: Number(d.positive), neutral: Number(d.neutral), negative: Number(d.negative),
  }))
  const platformEng = (data?.engagement_by_platform || []).map((p) => ({
    name: p.platform, posts: Number(p.posts),
    Likes: Number(p.likes), Comments: Number(p.comments), Shares: Number(p.shares),
  }))
  const topLeaders = (data?.top_leaders || []).map((l) => ({
    name: l.name?.split(' ')[0], engagement: Number(l.engagement), party: l.party,
  }))

  if (loading) return <Card><LoadingState label="Loading analytics…" /></Card>
  if (error) return <Card><ErrorState message={error.message} onRetry={reload} /></Card>

  const empty = !daily.length && !platformEng.length

  return (
    <Card>
      <CardHeader
        title="Analytics"
        subtitle="Detection trends, sentiment & engagement"
        action={
          <div className="flex items-center gap-2">
            {[7, 30, 60].map((d) => (
              <button key={d} onClick={() => setDays(d)}
                className={`rounded-lg px-3 py-1.5 text-[14px] font-semibold transition ${days === d ? 'bg-[#2563EB] text-white' : 'bg-[#F8FAFC] text-[#6B7280] hover:text-[#111827]'}`}>
                {d}d
              </button>
            ))}
            <Link to="/analytics" className="ml-2 flex items-center gap-1.5 text-[14px] font-semibold text-[#2563EB] hover:underline">
              Full report <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        }
      />

      {empty ? (
        <EmptyState title="Not enough data yet" hint="Analytics appear once posts are detected and published." />
      ) : (
        <div className="grid gap-6 p-6 xl:grid-cols-2">
          <div>
            <p className="mb-3 text-[15px] font-semibold text-[#111827]">Public Post Detection Trend</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={daily} margin={{ top: 5, right: 8, left: -14, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gPosts" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#60A5FA" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#EFF6FF" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="posts" stroke="#2563EB" strokeWidth={2.5} fill="url(#gPosts)" name="Posts" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <p className="mb-3 text-[15px] font-semibold text-[#111827]">Sentiment Trend</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sentiment} margin={{ top: 5, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 13 }} iconSize={10} />
                  <Area type="monotone" dataKey="positive" stackId="1" stroke="#16A36A" fill="#16A36A" fillOpacity={0.7} name="Positive" />
                  <Area type="monotone" dataKey="neutral" stackId="1" stroke="#94A3B8" fill="#CBD5E1" fillOpacity={0.6} name="Neutral" />
                  <Area type="monotone" dataKey="negative" stackId="1" stroke="#DC4545" fill="#DC4545" fillOpacity={0.7} name="Negative" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <p className="mb-3 text-[15px] font-semibold text-[#111827]">Engagement by Platform</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={platformEng} margin={{ top: 5, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#F8FAFC' }} />
                  <Legend wrapperStyle={{ fontSize: 13 }} iconSize={10} />
                  <Bar dataKey="Likes" stackId="e" fill="#2563EB" />
                  <Bar dataKey="Comments" stackId="e" fill="#60A5FA" />
                  <Bar dataKey="Shares" stackId="e" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <p className="mb-3 text-[15px] font-semibold text-[#111827]">Top Leaders by Engagement</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topLeaders} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 13, fill: '#111827', fontWeight: 600 }} tickLine={false} axisLine={false} width={88} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#F8FAFC' }} />
                  <Bar dataKey="engagement" fill="#2563EB" radius={[0, 6, 6, 0]} name="Engagement" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
