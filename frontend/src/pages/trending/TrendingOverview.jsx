import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts'
import { Hash, Database, Layers, HeartHandshake, ArrowRight, Flame, Landmark, MapPin, History, Globe, ExternalLink } from 'lucide-react'
import { issuesService } from '../../services/issuesService'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, CardHeader, StatCard, Badge, LoadingState, ErrorState, EmptyState,
  chartTooltipStyle,
} from '../../components/common'
import { formatNumber, formatDate } from '../../lib/utils'
import {
  TrendFilters, useTrendQuery, SampleNote, NoLiveData, GrowthBadge, DataStatusBadge,
} from './components'
import DistrictMap from '../issues/DistrictMap'

const CHART_COLORS = ['#2563EB', '#06B6D4', '#16A36A', '#F59E0B', '#8B5CF6', '#DC4545']

export default function TrendingOverview() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const query = useTrendQuery(params)

  const overview = useFetch(() => issuesService.overview(query), {}, { deps: [params.toString()] })
  const d = overview.data

  const openDistrict = (slug) => navigate(`/detected?district=${encodeURIComponent(slug)}`)

  const enableDemo = () => {
    const next = new URLSearchParams(params)
    next.set('demo', '1')
    setParams(next, { replace: true })
  }

  const totalEngagement = (d?.platforms || []).reduce((s, p) => s + (Number(p.engagement) || 0), 0)
  const activeCategories = (d?.categories || []).filter((c) => c.posts > 0).length
  const realPosts = (d?.authenticity?.live || 0) + (d?.authenticity?.synced || 0)

  return (
    <div>
      <PageHeader
        title="Sri Lanka Public Issues & Trends"
        subtitle="Issue categories, trending hashtags and keywords — computed from actual collected public posts."
      />
      <TrendFilters params={params} setParams={setParams} />

      {overview.loading ? <Card><LoadingState label="Computing trends from collected posts…" /></Card>
        : overview.error ? <Card><ErrorState message={overview.error.message} onRetry={overview.reload} /></Card>
        : (
          <>
            {!d.data_available && <NoLiveData onEnableDemo={query.include_demo ? undefined : enableDemo} />}

            <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard icon={Database} label="Collected posts" value={formatNumber(d.sample_size)}
                sub={d.period?.label} tone="navy" />
              <StatCard icon={Hash} label="Top hashtags" value={d.top_hashtags?.length || 0}
                sub="extracted from post content" tone="flag" />
              <StatCard icon={Layers} label="Active issue categories" value={`${activeCategories} / 12`}
                sub="with matching posts" tone="green" />
              <StatCard icon={HeartHandshake} label="Total engagement" value={formatNumber(totalEngagement)}
                sub="likes + comments + shares" tone="amber" />
            </div>

            <Card className="mb-5 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[13px] font-bold text-ink-1">Data authenticity:</span>
                <span className="flex items-center gap-1.5 text-[12px] text-ink-2"><DataStatusBadge status="live" />{d.authenticity?.live || 0}</span>
                <span className="flex items-center gap-1.5 text-[12px] text-ink-2"><DataStatusBadge status="synced" />{d.authenticity?.synced || 0}</span>
                <span className="flex items-center gap-1.5 text-[12px] text-ink-2"><DataStatusBadge status="demo" />{d.authenticity?.demo || 0}</span>
                <span className="ml-auto"><SampleNote sampleSize={d.sample_size} period={d.period} includeDemo={d.include_demo} /></span>
              </div>
              {realPosts === 0 && (
                <p className="mt-2 text-[12px] font-semibold text-amber-700">
                  No LIVE/SYNCED posts collected yet — demo rows are never counted as real national trends.
                </p>
              )}
            </Card>

            {/* Issue categories — click through to matching posts */}
            <Card className="mb-5">
              <CardHeader title="Public issue categories" subtitle="Click a category to see its keywords, hashtags and collected posts"
                action={<Link to="/trending/categories" className="flex items-center gap-1 text-[13px] font-bold text-primary hover:underline">View all <ArrowRight className="h-3.5 w-3.5" /></Link>} />
              <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
                {(d.categories || []).map((c) => (
                  <Link key={c.id} to={`/trending/categories/${c.slug}?${params.toString()}`}
                    className="group rounded-xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:border-primary/50 hover:bg-active/40">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[14px] font-bold leading-snug text-ink-1 group-hover:text-primary">{c.name_en}</p>
                      <Badge tone={c.posts > 0 ? 'navy' : 'slate'}>{formatNumber(c.posts)} posts</Badge>
                    </div>
                    <p className="mt-1 text-[12px] text-ink-2">{c.name_ta}</p>
                    <p className="text-[12px] text-ink-2">{c.name_si}</p>
                  </Link>
                ))}
              </div>
            </Card>

            <div className="grid gap-5 xl:grid-cols-2">
              {/* Trending hashtags */}
              <Card>
                <CardHeader title="Trending hashtags" subtitle="From actual post content in the selected period"
                  action={<Link to={`/trending/hashtags?${params.toString()}`} className="flex items-center gap-1 text-[13px] font-bold text-primary hover:underline">Explorer <ArrowRight className="h-3.5 w-3.5" /></Link>} />
                {(d.top_hashtags || []).length === 0
                  ? <EmptyState icon={Flame} title="No hashtags in this period" hint="Hashtags appear here once collected posts contain them." />
                  : (
                    <div className="divide-y divide-line/60">
                      {d.top_hashtags.map((h, i) => (
                        <Link key={h.hashtag} to={`/trending/hashtags/${encodeURIComponent(h.hashtag)}?${params.toString()}`}
                          className="flex items-center gap-3 px-5 py-3 transition hover:bg-hover">
                          <span className="w-5 text-[12px] font-bold text-ink-2">{i + 1}</span>
                          <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-primary">#{h.hashtag}</span>
                          <span className="text-[12px] font-semibold text-ink-1">{formatNumber(h.posts)} posts</span>
                          <span className="hidden text-[12px] text-ink-2 sm:inline">{formatNumber(h.engagement)} eng.</span>
                          <GrowthBadge pct={h.growth_pct} isNew={h.is_new} />
                        </Link>
                      ))}
                    </div>
                  )}
              </Card>

              {/* Trending keywords */}
              <Card>
                <CardHeader title="Trending tracked keywords" subtitle="Ranked by matching collected posts" />
                {(d.top_keywords || []).length === 0
                  ? <EmptyState icon={Hash} title="No keyword activity" hint="Tracked keywords appear here when collected posts mention them." />
                  : (
                    <div className="divide-y divide-line/60">
                      {d.top_keywords.map((k, i) => (
                        <Link key={k.id} to={`/trending/keywords/${k.id}?${params.toString()}`}
                          className="flex items-center gap-3 px-5 py-3 transition hover:bg-hover">
                          <span className="w-5 text-[12px] font-bold text-ink-2">{i + 1}</span>
                          <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink-1">{k.keyword}</span>
                          {k.category_name && <Badge tone="slate" className="hidden sm:inline-flex">{k.category_name}</Badge>}
                          <span className="text-[12px] font-semibold text-primary">{formatNumber(k.posts)} posts</span>
                        </Link>
                      ))}
                    </div>
                  )}
              </Card>
            </div>

            {/* Collection volume + platform distribution */}
            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <Card>
                <CardHeader title="Collection volume" subtitle="Posts collected per day in the selected period" />
                <div className="h-64 p-4">
                  {(d.daily_posts || []).length === 0
                    ? <EmptyState title="No collection activity" hint="Daily volume appears once posts are collected." />
                    : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={d.daily_posts} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                          <defs>
                            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#2563EB" stopOpacity={0.25} />
                              <stop offset="100%" stopColor="#2563EB" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                          <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={{ stroke: '#E5E7EB' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                          <Tooltip contentStyle={chartTooltipStyle} />
                          <Area type="monotone" dataKey="posts" stroke="#2563EB" strokeWidth={2} fill="url(#trendFill)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                </div>
              </Card>
              <Card>
                <CardHeader title="Platform distribution" subtitle="Collected posts by source platform" />
                <div className="h-64 p-4">
                  {(d.platforms || []).length === 0
                    ? <EmptyState icon={Globe} title="No platform data" hint="Platform breakdown appears once posts are collected." />
                    : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={d.platforms} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                          <XAxis dataKey="platform" tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={{ stroke: '#E5E7EB' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                          <Tooltip contentStyle={chartTooltipStyle} />
                          <Bar dataKey="posts" radius={[6, 6, 0, 0]}>
                            {(d.platforms || []).map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                </div>
              </Card>
            </div>

            {/* District map */}
            <Card className="mt-5">
              <CardHeader title="District distribution — Sri Lanka" subtitle="25 districts plotted at real coordinates; marker size reflects reliably-located collected posts"
                action={<Badge tone="slate"><MapPin className="h-3 w-3" />{d.districts?.posts_with_district || 0} located posts</Badge>} />
              <div className="p-5">
                <DistrictMap districts={d.districts?.districts || []} onSelect={openDistrict} />
                <p className="mt-3 text-[11px] text-ink-2">{d.districts?.note}</p>
              </div>
            </Card>

            {/* Government updates + timeline */}
            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <Card>
                <CardHeader title="Government & official updates" subtitle="Verified public-source announcements — not social claims"
                  action={<Link to="/issues/government-updates" className="flex items-center gap-1 text-[13px] font-bold text-primary hover:underline">View all <ArrowRight className="h-3.5 w-3.5" /></Link>} />
                {(d.government_updates || []).length === 0
                  ? <EmptyState icon={Landmark} title="No official updates" hint="Government announcements with a real source URL appear here." />
                  : (
                    <div className="divide-y divide-line/60">
                      {d.government_updates.map((g) => (
                        <div key={g.id} className="px-5 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[14px] font-bold text-ink-1">{g.title}</p>
                            <DataStatusBadge status={g.data_status} />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[12px] text-ink-2">
                            <span className="font-semibold">{g.source_name}</span>
                            {g.published_date && <span>{formatDate(g.published_date)}</span>}
                            <a href={g.source_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-bold text-primary hover:underline">
                              Source <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </Card>
              <Card>
                <CardHeader title="Issue timeline" subtitle="Recorded events across issue categories" />
                {(d.timeline || []).length === 0
                  ? <EmptyState icon={History} title="No timeline events" hint="Timeline events appear as issues develop and are recorded." />
                  : (
                    <div className="divide-y divide-line/60">
                      {d.timeline.map((t) => (
                        <div key={t.id} className="flex items-start gap-3 px-5 py-3">
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-bold text-ink-1">{t.title}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-2">
                              {t.category_name && <Badge tone="slate">{t.category_name}</Badge>}
                              <span>{formatDate(t.event_at)}</span>
                              {t.source_url && <a href={t.source_url} target="_blank" rel="noreferrer" className="font-bold text-primary hover:underline">Source</a>}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </Card>
            </div>
          </>
        )}
    </div>
  )
}