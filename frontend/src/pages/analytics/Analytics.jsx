import { useSearchParams } from 'react-router-dom'
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts'
import { dashboardService } from '../../services/dashboardService'
import { useFetch } from '../../hooks/useFetch'
import { PageHeader, Card, CardHeader, Badge, LoadingState, ErrorState, EmptyState, Select, chartTooltipStyle, ChartHatch } from '../../components/common'
import { platformMeta, SENTIMENT_META, formatNumber } from '../../lib/utils'

const SENTIMENT_COLORS = { positive: 'var(--color-primary)', neutral: 'var(--color-ink-2)', negative: 'url(#analytics-negative)' }
const GROWTH_SERIES = [
  { key: 'followers', name: 'Followers', stroke: 'var(--color-primary)' },
  { key: 'posts', name: 'Posts', stroke: 'var(--color-ink-2)', dash: '7 4' },
  { key: 'engagement', name: 'Engagement', stroke: 'var(--color-ink-1)', dash: '2 3' },
]

export default function Analytics() {
  const [params, setParams] = useSearchParams()
  const platforms = ['facebook', 'instagram', 'youtube', 'tiktok', 'linkedin']
  const preferred = params.get('platform')
  const preset = params.get('range')
  const platform = platforms.includes(preferred) ? preferred : ''
  const range = ['7d', '30d', '90d'].includes(preset) ? preset : '30d'
  const { data, loading, error, reload } = useFetch(dashboardService.analytics,
    { range, platform: platform || undefined }, { deps: [range, platform] })
  const pending = loading || (data && (data.platform !== (platform || null) || data.period?.range !== range))

  const daily = (data?.daily_posts || []).map((d) => ({ day: d.day?.slice(5), posts: Number(d.posts) }))
  const sentiment = (data?.sentiment_trend || []).map((d) => ({
    day: d.day?.slice(5), positive: Number(d.positive), neutral: Number(d.neutral), negative: Number(d.negative),
  }))
  const platformEng = (data?.engagement_by_platform || []).map((p) => ({
    name: platformMeta(p.platform).label, raw: p.platform, posts: Number(p.posts),
    Likes: Number(p.likes), Comments: Number(p.comments), Shares: Number(p.shares), Impressions: Number(p.impressions),
  }))

  const sentimentTotals = sentiment.reduce((a, d) => ({
    positive: a.positive + d.positive, neutral: a.neutral + d.neutral, negative: a.negative + d.negative,
  }), { positive: 0, neutral: 0, negative: 0 })
  const sentimentPie = Object.entries(sentimentTotals).filter(([, v]) => v > 0)
    .map(([k, v]) => ({ name: k[0].toUpperCase() + k.slice(1), value: v, color: SENTIMENT_COLORS[k] }))

  const publishing = (data?.platform_growth || []).reduce((acc, r) => {
    const m = acc[r.month] || (acc[r.month] = {})
    m[r.metric_key] = Number(r.metric_value)
    return acc
  }, {})
  const publishRows = Object.entries(publishing).map(([month, m]) => ({ month, ...m }))

  return (
    <div>
      <PageHeader
        title="Social Media Analytics"
        subtitle="Detection trends, sentiment, engagement & publishing performance"
        actions={
          <div className="flex flex-wrap gap-2">
            <Select aria-label="Platform" value={platform} onChange={(e) => setParams({ platform: e.target.value, range })} className="w-40">
              <option value="">All platforms</option>
              {platforms.map((p) => <option key={p} value={p}>{platformMeta(p).label}</option>)}
            </Select>
            <div role="group" aria-label="Date range" className="flex rounded-xl border border-line bg-surface p-1">
              {['7d', '30d', '90d'].map((preset) => (
                <button key={preset} type="button" aria-pressed={range === preset} onClick={() => setParams({ platform, range: preset })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${range === preset ? 'bg-active text-ink-1' : 'text-ink-2 hover:bg-hover hover:text-ink-1'}`}>
                  {preset}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {pending ? <Card><LoadingState label="Crunching analytics…" /></Card>
        : error ? <Card><ErrorState message={error.message} onRetry={reload} /></Card>
        : (
          <div className="space-y-6">
            {/* KPI strip */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                ['Posts detected', daily.reduce((s, d) => s + d.posts, 0)],
                ['Positive mentions', sentimentTotals.positive],
                ['Negative mentions', sentimentTotals.negative],
                ['Platforms active', new Set(platformEng.map((p) => p.raw)).size],
              ].map(([l, v]) => (
                <Card key={l} className="p-4 text-center">
                  <p className="text-2xl font-extrabold text-ink-1">{formatNumber(v)}</p>
                  <p className="mt-0.5 text-xs font-semibold text-ink-2">{l}</p>
                </Card>
              ))}
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader title="Post Detection Trend" subtitle="Public posts detected per day" />
                <div className="h-72 p-4">
                  {daily.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={daily} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="anPosts" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--color-light)" stopOpacity={0.5} /><stop offset="100%" stopColor="var(--color-light)" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                        <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} allowDecimals={false} />
                        <Tooltip contentStyle={chartTooltipStyle} cursor={{ stroke: 'var(--color-ink-2)' }} />
                        <Area type="monotone" dataKey="posts" stroke="var(--color-primary)" strokeWidth={2.5} fill="url(#anPosts)" name="Posts" />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : <EmptyState title="No data" />}
                </div>
              </Card>

              <Card>
                <CardHeader title="Sentiment Distribution" subtitle="Positive / neutral / negative split" />
                <div className="flex h-72 items-center p-4">
                  {sentimentPie.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <defs><ChartHatch id="analytics-negative" fill="var(--color-surface)" /></defs>
                        <Pie data={sentimentPie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                          {sentimentPie.map((s) => <Cell key={s.name} fill={s.color} stroke={s.name === 'Negative' ? 'var(--color-ink-1)' : 'var(--color-surface)'} />)}
                        </Pie>
                        <Tooltip contentStyle={chartTooltipStyle} cursor={{ stroke: 'var(--color-ink-2)' }} />
                        <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : <EmptyState title="No sentiment data" />}
                </div>
              </Card>

              <Card>
                <CardHeader title="Engagement Performance" subtitle="Likes, comments, shares & impressions by platform" />
                <div className="h-72 p-4">
                  {platformEng.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={platformEng} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'var(--color-hover)' }} />
                        <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                        <defs><ChartHatch id="analytics-shares" /></defs>
                        <Bar dataKey="Likes" stackId="e" fill="var(--color-primary)" />
                        <Bar dataKey="Comments" stackId="e" fill="var(--color-light)" stroke="var(--color-primary)" />
                        <Bar dataKey="Shares" stackId="e" fill="url(#analytics-shares)" stroke="var(--color-primary)" />
                        <Bar dataKey="Impressions" stackId="e" fill="var(--color-ink-2)" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : <EmptyState title="No engagement data" />}
                </div>
              </Card>

              <Card>
                <CardHeader title="Platform Snapshots" subtitle="Latest monthly values within the selected date range" />
                <div className="h-72 p-4">
                  {publishRows.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={publishRows} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                        <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={chartTooltipStyle} cursor={{ stroke: 'var(--color-ink-2)' }} />
                        <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                        {GROWTH_SERIES.map(({ key, name, stroke, dash }) => (
                          <Area key={key} type="monotone" dataKey={key} name={name} stroke={stroke} strokeDasharray={dash} strokeLinecap="round" fill="none" strokeWidth={3} legendType="line" connectNulls />
                        ))}
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : <EmptyState title="No snapshots yet" hint="Analytics snapshots populate via scheduled sync jobs." />}
                </div>
              </Card>
            </div>

            {/* Publishing performance table */}
            <Card>
              <CardHeader title="Publishing Performance" subtitle="Posts & engagement by platform" />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-[10px] font-bold uppercase tracking-wider text-ink-2">
                      <th className="px-5 py-3">Platform</th>
                      <th className="px-4 py-3 text-right">Posts</th>
                      <th className="px-4 py-3 text-right">Likes</th>
                      <th className="px-4 py-3 text-right">Comments</th>
                      <th className="px-4 py-3 text-right">Shares</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.published_by_platform?.map((p) => (
                      <tr key={p.platform} className="border-b border-line/60">
                        <td className="px-5 py-3 font-bold text-ink-1">{platformMeta(p.platform).label}</td>
                        <td className="px-4 py-3 text-right text-ink-2">{formatNumber(p.posts)}</td>
                        <td className="px-4 py-3 text-right text-ink-2">{formatNumber(p.likes)}</td>
                        <td className="px-4 py-3 text-right text-ink-2">{formatNumber(p.comments)}</td>
                        <td className="px-4 py-3 text-right text-ink-2">{formatNumber(p.shares)}</td>
                      </tr>
                    ))}
                    {!data?.published_by_platform?.length && (
                      <tr><td colSpan={5} className="px-5 py-8 text-center text-sm text-ink-2">No confirmed publications in the selected range.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
    </div>
  )
}
