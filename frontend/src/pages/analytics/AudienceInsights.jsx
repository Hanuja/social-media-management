import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts'
import { dashboardService } from '../../services/dashboardService'
import { socialAccountService } from '../../services/socialAccountService'
import { useFetch } from '../../hooks/useFetch'
import { PageHeader, Card, CardHeader, LoadingState, ErrorState, EmptyState, StatCard, Badge, chartTooltipStyle, ChartHatch } from '../../components/common'
import AudienceActivitySection from '../../components/dashboard/AudienceActivitySection'
import { formatNumber, platformMeta } from '../../lib/utils'
import { UsersRound, TrendingUp, Info } from 'lucide-react'


export default function AudienceInsights() {
  const accounts = useFetch(() => socialAccountService.list({}))
  const analytics = useFetch(() => dashboardService.analytics({ days: 30 }))

  const loading = accounts.loading || analytics.loading
  const error = accounts.error || analytics.error

  const byPlatform = (accounts.data?.items || []).reduce((acc, a) => {
    const p = acc[a.platform] || (acc[a.platform] = { platform: a.platform, accounts: 0, followers: 0, posts: 0 })
    p.accounts++; p.followers += Number(a.followers_count) || 0; p.posts += Number(a.posts_count) || 0
    return acc
  }, {})
  const rows = Object.values(byPlatform).map((p) => ({ ...p, name: platformMeta(p.platform).label })).sort((a, b) => b.followers - a.followers)

  const totalFollowers = rows.reduce((s, r) => s + r.followers, 0)
  const totalAccounts = accounts.data?.totals?.connected ?? rows.reduce((s, r) => s + r.accounts, 0)

  const engagementRows = (analytics.data?.engagement_by_platform || []).map((p) => ({
    name: platformMeta(p.platform).label,
    followers: rows.find((r) => r.platform === p.platform)?.followers || 0,
    engagement: Number(p.likes) + Number(p.comments) + Number(p.shares),
  }))

  return (
    <div>
      <PageHeader title="When Are Your Followers Online?" subtitle="Audience activity patterns, best posting times, and follower reach across connected platforms" />

      <div className="mb-6">
        <AudienceActivitySection />
      </div>

      <div className="mb-5 flex items-start gap-2 rounded-2xl border border-line bg-hover px-4 py-3 text-xs text-ink-1">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Audience demographics are only available where platform APIs expose them. Follower counts come from connected account metadata.</p>
      </div>

      {loading ? <Card><LoadingState /></Card>
        : error ? <Card><ErrorState message={error.message} onRetry={() => { accounts.reload(); analytics.reload() }} /></Card>
        : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard icon={UsersRound} label="Connected Accounts" value={formatNumber(totalAccounts)} tone="navy" />
              <StatCard icon={TrendingUp} label="Total Followers" value={formatNumber(totalFollowers)} tone="flag" />
              <StatCard icon={UsersRound} label="Platforms" value={formatNumber(rows.length)} tone="blue" />
              <StatCard icon={TrendingUp} label="Avg. per Account" value={formatNumber(totalAccounts ? Math.round(totalFollowers / totalAccounts) : 0)} tone="green" />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader title="Followers by Platform" />
                <div className="h-72 p-4">
                  {rows.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={rows} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} tickFormatter={formatNumber} />
                        <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'var(--color-hover)' }} />
                        <Bar dataKey="followers" fill="var(--color-primary)" radius={[6, 6, 0, 0]} name="Followers" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : <EmptyState title="No follower data" />}
                </div>
              </Card>
              <Card>
                <CardHeader title="Engagement vs Reach" subtitle="30-day engagement against follower base" />
                <div className="h-72 p-4">
                  {engagementRows.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={engagementRows} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--color-ink-2)' }} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'var(--color-hover)' }} />
                        <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                        <defs><ChartHatch id="audience-engagement" /></defs>
                        <Bar dataKey="followers" fill="var(--color-primary)" name="Followers" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="engagement" fill="url(#audience-engagement)" stroke="var(--color-primary)" name="Engagement" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : <EmptyState title="No engagement data" />}
                </div>
              </Card>
            </div>

            <Card>
              <CardHeader title="Account Reach" />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-[10px] font-bold uppercase tracking-wider text-ink-2">
                      <th className="px-5 py-3">Platform</th>
                      <th className="px-4 py-3 text-right">Accounts</th>
                      <th className="px-4 py-3 text-right">Followers</th>
                      <th className="px-4 py-3 text-right">Posts</th>
                      <th className="px-4 py-3">Share of Reach</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.platform} className="border-b border-line/60">
                        <td className="px-5 py-3 font-bold text-ink-1">{r.name}</td>
                        <td className="px-4 py-3 text-right text-ink-2">{r.accounts}</td>
                        <td className="px-4 py-3 text-right font-semibold text-ink-1">{formatNumber(r.followers)}</td>
                        <td className="px-4 py-3 text-right text-ink-2">{formatNumber(r.posts)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-background">
                              <div className="h-full bg-primary" style={{ width: `${totalFollowers ? (r.followers / totalFollowers) * 100 : 0}%` }} />
                            </div>
                            <span className="text-[10px] font-bold text-ink-2">{totalFollowers ? Math.round((r.followers / totalFollowers) * 100) : 0}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!rows.length && <tr><td colSpan={5} className="px-5 py-8 text-center text-sm text-ink-2">No accounts connected.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
    </div>
  )
}
