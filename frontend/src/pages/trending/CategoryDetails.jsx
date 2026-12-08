import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import {
  ArrowLeft, Layers, Languages, Hash, FileText, HeartHandshake, Globe,
  Landmark, History, CalendarRange, MapPin, ExternalLink,
} from 'lucide-react'
import { issuesService } from '../../services/issuesService'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, CardHeader, StatCard, Badge, Pagination, LoadingState, ErrorState, EmptyState,
  chartTooltipStyle,
} from '../../components/common'
import { formatNumber, formatDate, platformMeta } from '../../lib/utils'
import {
  TrendFilters, useTrendQuery, SampleNote, NoLiveData, PostGrid, DataStatusBadge,
} from './components'

const LANG_LABEL = { en: 'English', ta: 'தமிழ்', si: 'සිංහල' }

export default function CategoryDetails() {
  const { slug } = useParams()
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const query = useTrendQuery(params)

  const data = useFetch(
    () => issuesService.category({ ...query, slug }),
    {}, { deps: [slug, params.toString()] },
  )
  const feed = useFetch(
    () => issuesService.posts({ ...query, slug, page, limit: 10 }),
    {}, { deps: [slug, params.toString(), page] },
  )
  const d = data.data
  const c = d?.category
  const stats = d?.stats || {}
  const posts = feed.data?.posts?.items || []
  const terms = d?.terms?.keywords || []

  const enableDemo = () => {
    const next = new URLSearchParams(params)
    next.set('demo', '1')
    setParams(next, { replace: true })
    setPage(1)
  }

  return (
    <div>
      <Link to={`/trending/categories?${params.toString()}`} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-bold text-ink-2 hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to Issue Categories
      </Link>
      <PageHeader
        title={c?.name_en || 'Category'}
        subtitle={c ? `${c.name_ta} · ${c.name_si}` : ''}
      />
      <TrendFilters params={params} setParams={setParams} />

      {data.loading ? <Card><LoadingState label="Loading category intelligence…" /></Card>
        : data.error ? <Card><ErrorState message={data.error.message} onRetry={data.reload} /></Card>
        : (
          <>
            {(stats.posts || 0) === 0 && <NoLiveData onEnableDemo={query.include_demo ? undefined : enableDemo} />}

            {c?.description && (
              <Card className="mb-5 p-4">
                <p className="text-[13px] leading-relaxed text-ink-2">{c.description}</p>
                <div className="mt-2"><SampleNote sampleSize={stats.posts} period={d.period} includeDemo={d.include_demo} /></div>
              </Card>
            )}

            <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard icon={FileText} label="Matching posts" value={formatNumber(stats.posts || 0)} sub={d.period?.label} tone="navy" />
              <StatCard icon={HeartHandshake} label="Engagement" value={formatNumber(stats.engagement || 0)} sub="likes + comments + shares" tone="flag" />
              <StatCard icon={Globe} label="Platforms" value={(stats.platforms || []).length}
                sub={(stats.platforms || []).map((p) => platformMeta(p).label).join(', ') || 'no posts yet'} tone="green" />
              <StatCard icon={History} label="Last activity" value={stats.last_seen ? formatDate(stats.last_seen) : '—'}
                sub={stats.first_seen ? `first seen ${formatDate(stats.first_seen)}` : 'no posts in period'} tone="amber" />
            </div>

            <Card className="mb-5">
              <CardHeader title="Multilingual matching terms" subtitle="Collected posts are matched to this category using these English / Tamil / Sinhala terms" />
              <div className="flex flex-wrap gap-2 p-5">
                {terms.length === 0 ? <span className="text-[13px] text-ink-2">No dictionary terms configured.</span>
                  : terms.map((t, i) => (
                    <Badge key={i} tone={t.language === 'en' ? 'slate' : t.language === 'ta' ? 'navy' : 'flag'}>
                      <Languages className="h-3 w-3" />{t.keyword}
                      <span className="text-[10px] opacity-70">{LANG_LABEL[t.language] || t.language}</span>
                    </Badge>
                  ))}
              </div>
            </Card>

            {/* Daily volume + top hashtags */}
            <div className="mb-5 grid gap-5 xl:grid-cols-2">
              <Card>
                <CardHeader title="Collection volume" subtitle="Matching posts collected per day in this period" />
                <div className="h-56 p-4">
                  {(d.daily_posts || []).length === 0
                    ? <EmptyState title="No collection activity" hint="Daily volume appears once matching posts are collected." />
                    : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={d.daily_posts} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                          <defs>
                            <linearGradient id="catFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#2563EB" stopOpacity={0.25} />
                              <stop offset="100%" stopColor="#2563EB" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                          <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={{ stroke: '#E5E7EB' }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                          <Tooltip contentStyle={chartTooltipStyle} />
                          <Area type="monotone" dataKey="posts" stroke="#2563EB" strokeWidth={2} fill="url(#catFill)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                </div>
              </Card>
              <Card>
                <CardHeader title="Related hashtags & keywords" subtitle="Extracted from matching post content — click to explore" />
                <div className="p-5">
                  {(d.top_hashtags || []).length === 0 && (d.matched_keywords || []).length === 0
                    ? <EmptyState icon={Hash} title="No terms in this period" hint="Hashtags and keywords appear once matching posts are collected." />
                    : (
                      <>
                        <div className="flex flex-wrap gap-2">
                          {(d.top_hashtags || []).map((h) => (
                            <Link key={h.tag} to={`/trending/hashtags/${encodeURIComponent(h.tag)}?${params.toString()}`}>
                              <Badge tone="navy" className="hover:bg-active"><Hash className="h-3 w-3" />{h.tag}
                                <span className="text-[10px] opacity-70">{formatNumber(h.posts)}</span>
                              </Badge>
                            </Link>
                          ))}
                        </div>
                        {(d.matched_keywords || []).length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-line/60 pt-3">
                            {d.matched_keywords.map((k, i) => (
                              <Link key={i} to={`/detected?q=${encodeURIComponent(k.keyword)}`}>
                                <Badge tone="slate" className="hover:bg-active">{k.keyword}
                                  <span className="text-[10px] opacity-70">{LANG_LABEL[k.language] || k.language} · {formatNumber(k.posts)}</span>
                                </Badge>
                              </Link>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                </div>
              </Card>
            </div>

            {/* Meetings + government updates */}
            <div className="mb-5 grid gap-5 xl:grid-cols-2">
              <Card>
                <CardHeader title="Public meetings" subtitle="Recorded meetings related to this issue"
                  action={<Link to="/trending/meetings" className="text-[13px] font-bold text-primary hover:underline">View all</Link>} />
                {(d.meetings || []).length === 0
                  ? <EmptyState icon={CalendarRange} title="No recorded meetings" hint="Meetings are only shown when verified details exist — we never invent them." />
                  : (
                    <div className="divide-y divide-line/60">
                      {d.meetings.map((m) => (
                        <div key={m.id} className="px-5 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[13px] font-bold text-ink-1">{m.title}</p>
                            <DataStatusBadge status={m.data_status} />
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12px] text-ink-2">
                            {m.meeting_date && <span>{formatDate(m.meeting_date)}</span>}
                            {m.location && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{m.location}</span>}
                            {m.organizer && <span>{m.organizer}</span>}
                            {m.source_url && <a href={m.source_url} target="_blank" rel="noreferrer" className="font-bold text-primary hover:underline">Source</a>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </Card>
              <Card>
                <CardHeader title="Government & official updates" subtitle="Verified announcements — not social claims"
                  action={<Link to="/issues/government-updates" className="text-[13px] font-bold text-primary hover:underline">View all</Link>} />
                {(d.government_updates || []).length === 0
                  ? <EmptyState icon={Landmark} title="No official updates" hint="Government announcements with a real source URL appear here." />
                  : (
                    <div className="divide-y divide-line/60">
                      {d.government_updates.map((g) => (
                        <div key={g.id} className="px-5 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[13px] font-bold text-ink-1">{g.title}</p>
                            <DataStatusBadge status={g.data_status} />
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12px] text-ink-2">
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
            </div>

            {/* Timeline */}
            {(d.timeline || []).length > 0 && (
              <Card className="mb-5">
                <CardHeader title="Issue timeline" subtitle="Recorded events for this category" />
                <div className="divide-y divide-line/60">
                  {d.timeline.map((t) => (
                    <div key={t.id} className="flex items-start gap-3 px-5 py-3">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold text-ink-1">{t.title}</p>
                        {t.description && <p className="mt-0.5 text-[12px] text-ink-2">{t.description}</p>}
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-2">
                          <Badge tone="slate">{t.event_type}</Badge>
                          <span>{formatDate(t.event_at)}</span>
                          {t.source_url && <a href={t.source_url} target="_blank" rel="noreferrer" className="font-bold text-primary hover:underline">Source</a>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <Card className="mb-4 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[16px] font-bold text-ink-1">
                  <Layers className="h-4 w-4 text-primary" /> Collected posts about {c?.name_en}
                </h3>
                <span className="text-[12px] text-ink-2">{formatNumber(feed.data?.posts?.total || 0)} matching posts</span>
              </div>
            </Card>

            {feed.loading ? <Card><LoadingState label="Loading category posts…" /></Card>
              : feed.error ? <Card><ErrorState message={feed.error.message} onRetry={feed.reload} /></Card>
              : posts.length === 0
                ? <Card><EmptyState title="No matching posts in this period" hint="Posts are matched via the category link or the multilingual dictionary above. Enable demo data to preview with sample posts." /></Card>
                : <PostGrid posts={posts} />}

            <div className="mt-5">
              <Pagination page={feed.data?.posts?.page || page} limit={feed.data?.posts?.limit || 10} total={feed.data?.posts?.total || 0} onChange={setPage} />
            </div>
          </>
        )}
    </div>
  )
}