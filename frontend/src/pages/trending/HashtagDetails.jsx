import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import toast from 'react-hot-toast'
import { ArrowLeft, Hash, Heart, MessageCircle, Share2, FileText, Languages, Tag, X, Plus, Link2 } from 'lucide-react'
import { hashtagService } from '../../services/hashtagService'
import { useAuth } from '../../context/AuthContext'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, CardHeader, StatCard, Badge, Pagination, Select, Button,
  LoadingState, ErrorState, EmptyState, chartTooltipStyle,
} from '../../components/common'
import { platformMeta, formatNumber, formatDateTime } from '../../lib/utils'
import {
  TrendFilters, useTrendQuery, SampleNote, NoLiveData, GrowthBadge, TrendBadge, PostGrid,
} from './components'

const LANG_LABEL = { en: 'English', ta: 'Tamil', si: 'Sinhala' }

// Hashtag detail: real stats, trend classification, sector correction, related terms,
// snapshot history and the ACTUAL collected posts (each with platform, original URL, timestamps).
export default function HashtagDetails() {
  const { tag } = useParams()
  const { user } = useAuth()
  const canCorrect = ['super_admin', 'admin', 'editor'].includes(user?.role)
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [sectorId, setSectorId] = useState('')
  const [savingSector, setSavingSector] = useState(false)
  const query = useTrendQuery(params)

  const analytics = useFetch(() => hashtagService.analytics({ ...query, tag, days: 90 }), {}, { deps: [tag, params.toString()] })
  const feed = useFetch(() => hashtagService.posts({ ...query, tag, page, limit: 10 }), {}, { deps: [tag, params.toString(), page] })
  const related = useFetch(() => hashtagService.related({ ...query, tag }), {}, { deps: [tag, params.toString()] })
  const sectorsMeta = useFetch(() => hashtagService.sectors(), {})

  const d = analytics.data
  const detail = d?.detail
  const history = d?.history || []
  const posts = feed.data?.posts?.items || []
  const categories = sectorsMeta.data?.categories || []
  const relTags = related.data?.hashtags || []
  const relKeywords = related.data?.keywords || []

  const enableDemo = () => {
    const next = new URLSearchParams(params)
    next.set('demo', '1')
    setParams(next, { replace: true })
    setPage(1)
  }

  const addSector = async () => {
    if (!sectorId) return
    setSavingSector(true)
    try {
      await hashtagService.correctSector(tag, Number(sectorId))
      toast.success('Sector assigned')
      setSectorId('')
      analytics.reload(); sectorsMeta.reload()
    } catch (e) { toast.error(e.message) }
    finally { setSavingSector(false) }
  }
  const removeSector = async (cid) => {
    try {
      await hashtagService.removeSectorCorrection(tag, cid)
      toast.success('Sector correction removed')
      analytics.reload(); sectorsMeta.reload()
    } catch (e) { toast.error(e.message) }
  }

  const chartData = history.length > 0 ? history : (detail?.daily_posts || [])
  const chartSubtitle = history.length > 0
    ? `Daily collected-post counts from stored snapshots · last ${d?.history_days || 90} days`
    : 'Posts containing this hashtag per collection day in the selected period'

  return (
    <div>
      <Link to={`/trending/hashtags?${params.toString()}`} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-bold text-ink-2 hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to Hashtag Explorer
      </Link>
      <PageHeader
        title={`#${tag}`}
        subtitle={detail ? `${formatNumber(detail.posts)} collected posts used this hashtag · ${d.period?.label || ''}` : 'Hashtag intelligence from collected posts'}
        actions={detail && (
          <div className="flex flex-wrap items-center gap-2">
            <TrendBadge trend={detail.trend} />
            <GrowthBadge pct={detail.growth_pct} isNew={detail.posts > 0 && detail.prev_posts === 0} />
          </div>
        )}
      />
      <TrendFilters params={params} setParams={setParams} />

      {analytics.loading || feed.loading ? <Card><LoadingState label="Loading hashtag intelligence…" /></Card>
        : (analytics.error || feed.error) ? <Card><ErrorState message={(analytics.error || feed.error).message} onRetry={() => { analytics.reload(); feed.reload() }} /></Card>
        : (
          <>
            {(d.sample_size || 0) === 0 && <NoLiveData onEnableDemo={query.include_demo ? undefined : enableDemo} />}

            <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard icon={FileText} label="Posts with hashtag" value={formatNumber(detail?.posts || 0)} sub={`of ${formatNumber(d.sample_size || 0)} collected`} tone="navy" />
              <StatCard icon={Heart} label="Likes" value={formatNumber(detail?.likes || 0)} tone="red" />
              <StatCard icon={MessageCircle} label="Comments" value={formatNumber(detail?.comments || 0)} tone="flag" />
              <StatCard icon={Share2} label="Shares" value={formatNumber(detail?.shares || 0)} tone="green" />
            </div>

            <Card className="mb-5 p-4">
              <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-2">
                <span className="font-bold text-ink-1">Platforms:</span>
                {(detail?.platforms || []).length === 0 ? <span>—</span> : (detail.platforms || []).map((p) => {
                  const M = platformMeta(p)
                  return <Badge key={p} tone="slate"><M.icon className="h-3 w-3" />{M.label}</Badge>
                })}
                <span className="flex items-center gap-1"><Languages className="h-3.5 w-3.5" />{LANG_LABEL[detail?.language] || detail?.language || '—'}</span>
                <span>First seen <span className="font-semibold text-ink-1">{formatDateTime(detail?.first_seen)}</span></span>
                <span>Last seen <span className="font-semibold text-ink-1">{formatDateTime(detail?.last_seen)}</span></span>
                <span className="ml-auto"><SampleNote sampleSize={d.sample_size} period={d.period} includeDemo={d.include_demo} /></span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <span className="flex items-center gap-1 text-[12px] font-bold text-ink-1"><Tag className="h-3.5 w-3.5" />Sectors:</span>
                {(detail?.sectors || []).length === 0 && <span className="text-[12px] text-ink-2">Not classified yet</span>}
                {(detail?.sectors || []).map((s) => (
                  <Badge key={s.id} tone={s.matched_via === 'admin' ? 'blue' : 'navy'}>
                    {s.name_en}
                    <span className="text-[10px] opacity-70">{s.matched_via === 'admin' ? 'admin' : 'auto'}</span>
                    {canCorrect && s.matched_via === 'admin' && (
                      <button type="button" onClick={() => removeSector(s.id)} className="ml-0.5 hover:text-red-600" title="Remove admin correction">
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </Badge>
                ))}
                {canCorrect && (
                  <span className="ml-auto flex items-center gap-2">
                    <Select value={sectorId} onChange={(e) => setSectorId(e.target.value)} className="w-44! py-1.5! text-[12px]!">
                      <option value="">Assign sector…</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
                    </Select>
                    <Button size="sm" variant="outline" icon={Plus} loading={savingSector} disabled={!sectorId} onClick={addSector}>Add</Button>
                  </span>
                )}
              </div>
            </Card>

            {chartData.length > 0 && (
              <Card className="mb-5">
                <CardHeader title="Usage over time" subtitle={chartSubtitle} />
                <div className="h-52 p-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="tagFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.25} />
                          <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={{ stroke: '#E5E7EB' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={chartTooltipStyle} />
                      <Area type="monotone" dataKey="posts" stroke="#06B6D4" strokeWidth={2} fill="url(#tagFill)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}

            {(relTags.length > 0 || relKeywords.length > 0) && (
              <div className="mb-5 grid gap-5 lg:grid-cols-2">
                <Card>
                  <CardHeader title="Related hashtags" subtitle="Co-occurring in the same collected posts" />
                  <div className="flex flex-wrap gap-2 p-5">
                    {relTags.length === 0 ? <span className="text-[12px] text-ink-2">None in this period</span>
                      : relTags.map((r) => (
                        <Link key={r.hashtag} to={`/trending/hashtags/${encodeURIComponent(r.hashtag)}?${params.toString()}`}>
                          <Badge tone="navy"><Hash className="h-3 w-3" />{r.hashtag} · {formatNumber(r.posts)}</Badge>
                        </Link>
                      ))}
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Related keywords" subtitle="Tracked keywords found in the same posts" />
                  <div className="flex flex-wrap gap-2 p-5">
                    {relKeywords.length === 0 ? <span className="text-[12px] text-ink-2">None in this period</span>
                      : relKeywords.map((r) => (
                        <Link key={r.keyword} to={`/detected?q=${encodeURIComponent(r.keyword)}`}>
                          <Badge tone="slate"><Link2 className="h-3 w-3" />{r.keyword} · {formatNumber(r.posts)}</Badge>
                        </Link>
                      ))}
                  </div>
                </Card>
              </div>
            )}

            <Card className="mb-4 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[16px] font-bold text-ink-1">
                  <Hash className="h-4 w-4 text-primary" /> Original collected posts using #{tag}
                  <Badge tone="green">REAL COLLECTED</Badge>
                </h3>
                <span className="text-[12px] text-ink-2">{formatNumber(feed.data?.posts?.total || 0)} matching posts · click “Open original post” to visit the source platform</span>
              </div>
            </Card>

            {posts.length === 0
              ? <Card><EmptyState icon={Hash} title="No matching posts in this period" hint={query.include_demo ? 'No collected post content contains this hashtag for the selected filters.' : 'No live collected posts contain this hashtag yet. Enable demo data to preview the flow with sample posts.'} /></Card>
              : <PostGrid posts={posts} />}

            <div className="mt-5">
              <Pagination page={feed.data?.posts?.page || page} limit={feed.data?.posts?.limit || 10} total={feed.data?.posts?.total || 0} onChange={setPage} />
            </div>
          </>
        )}
    </div>
  )
}