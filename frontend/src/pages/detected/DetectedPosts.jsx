import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell,
} from 'recharts'
import {
  Radar, Search, RefreshCw, Download, Inbox, Sparkles, CheckCircle2, ThumbsUp, ThumbsDown,
  Archive, Copy, Database, Layers, Globe,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { detectedPostService } from '../../services/detectedPostService'
import { useFetch } from '../../hooks/useFetch'
import { useDebounce } from '../../hooks/useDebounce'
import {
  PageHeader, Card, CardHeader, StatCard, Badge, Button, Input, Select, Toggle, Pagination,
  LoadingState, ErrorState, EmptyState, Skeleton, chartTooltipStyle,
} from '../../components/common'
import { platformMeta, formatNumber } from '../../lib/utils'
import { exportCsv } from '../../services/analyticsService'
import { DetectedPostCard, REVIEW_STATUS_OPTIONS } from './components'
import { DataStatusBadge } from '../trending/components'

const PLATFORMS = ['facebook', 'instagram', 'youtube', 'tiktok', 'linkedin', 'x']
const LANGUAGES = [['en', 'English'], ['ta', 'Tamil'], ['si', 'Sinhala']]
const CHART_COLORS = ['#2563EB', '#06B6D4', '#16A36A', '#F59E0B', '#8B5CF6', '#DC4545', '#0EA5E9', '#84CC16']

export default function DetectedPosts() {
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [qLocal, setQLocal] = useState(params.get('q') || '')
  const [syncing, setSyncing] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const dq = useDebounce(qLocal)

  const get = (k) => params.get(k) || ''
  const update = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setParams(next, { replace: true })
    setPage(1)
  }

  // Persist the debounced search term into the URL.
  useEffect(() => {
    const current = params.get('q') || ''
    if (dq === current) return
    const next = new URLSearchParams(params)
    if (dq) next.set('q', dq); else next.delete('q')
    setParams(next, { replace: true })
    setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq])

  const filters = {
    q: dq || undefined,
    platform: get('platform') || undefined,
    category_id: get('category_id') || undefined,
    language: get('language') || undefined,
    district: get('district') || undefined,
    province: get('province') || undefined,
    status: get('status') || undefined,
    data_status: get('data_status') || undefined,
    date_from: get('date_from') || undefined,
    date_to: get('date_to') || undefined,
    exclude_duplicates: get('exclude_duplicates') || undefined,
  }
  const filterKey = params.toString()

  const meta = useFetch(() => detectedPostService.filters())
  const feed = useFetch(() => detectedPostService.list({ ...filters, page, limit: 12 }), {}, { deps: [filterKey, page] })
  const stats = useFetch(() => detectedPostService.stats(filters), {}, { deps: [filterKey] })
  const jobs = useFetch(() => detectedPostService.jobs({ limit: 1 }))

  const items = feed.data?.items || []
  const total = feed.data?.total || 0
  const s = stats.data?.summary || {}

  const runSync = async () => {
    setSyncing(true)
    try {
      const res = await detectedPostService.sync()
      const d = res?.data ?? res
      const job = (d.jobs || [])[0]
      if (job && job.status !== 'success') toast(job.message || 'Detection finished with a notice', { icon: '⚠️' })
      else toast.success(`Detection complete: ${d.posts_new || 0} new, ${d.posts_updated || 0} updated`)
      feed.reload(); stats.reload(); jobs.reload()
    } catch (e) {
      toast.error(e.message || 'Detection failed')
    } finally {
      setSyncing(false)
    }
  }

  const changeStatus = async (post, status) => {
    setBusyId(post.id)
    try {
      await detectedPostService.updateStatus(post.id, status)
      toast.success(`Marked ${status}`)
      feed.reload(); stats.reload()
    } catch (e) {
      toast.error(e.message || 'Could not update status')
    } finally {
      setBusyId(null)
    }
  }

  const exportData = () => {
    const rows = items.map((p) => ({
      platform: p.platform, author: p.author_name || p.author_handle, content: (p.content || '').slice(0, 200),
      hashtags: (p.matched_hashtags || []).join(' '), keywords: (p.matched_keywords || []).join(' '),
      categories: (p.matched_categories || []).map((c) => c.name).join(' '),
      language: p.language, district: p.district, status: p.status, data_status: p.data_status,
      likes: p.likes, comments: p.comments, shares: p.shares,
      published_at: p.published_at, detected_at: p.detected_at, url: p.post_url,
    }))
    if (!rows.length) { toast.error('Nothing to export'); return }
    exportCsv(`detected-posts-page${page}.csv`, rows)
    toast.success('Exported')
  }

  const reset = () => { setQLocal(''); setParams(new URLSearchParams(), { replace: true }); setPage(1) }
  const daily = stats.data?.daily || []
  const platforms = stats.data?.platforms || []
  const categories = stats.data?.categories || []

  return (
    <div>
      <PageHeader
        title="Detected Posts"
        subtitle="Public posts collected via official platform APIs, matched to monitored keywords, hashtags and issue categories."
        actions={
          <>
            <Button variant="outline" icon={Download} onClick={exportData}>Export</Button>
            <Button icon={RefreshCw} loading={syncing} onClick={runSync}>Run detection</Button>
          </>
        }
      />

      {/* KPI summary — all from PostgreSQL records */}
      {stats.loading ? (
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
      ) : (
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <StatCard icon={Database} label="Total detected" value={formatNumber(s.total || 0)} sub={`${s.live_count || 0} live · ${s.synced_count || 0} synced · ${s.demo_count || 0} demo`} tone="navy" />
          <StatCard icon={Sparkles} label="New" value={formatNumber(s.new_count || 0)} sub="awaiting review" tone="flag" />
          <StatCard icon={CheckCircle2} label="Reviewed" value={formatNumber(s.reviewed || 0)} sub="reviewed by admins" tone="blue" />
          <StatCard icon={ThumbsUp} label="Relevant" value={formatNumber(s.relevant || 0)} sub="marked relevant" tone="green" />
          <StatCard icon={ThumbsDown} label="Irrelevant" value={formatNumber(s.irrelevant || 0)} sub={`${s.archived || 0} archived · ${s.duplicates || 0} duplicates`} tone="amber" />
        </div>
      )}

      {/* Filters */}
      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" />
            <Input value={qLocal} onChange={(e) => setQLocal(e.target.value)} placeholder="Search content, keyword or hashtag…" className="pl-9" />
          </div>
          <Select value={get('platform')} onChange={(e) => update('platform', e.target.value)}>
            <option value="">All platforms</option>
            {PLATFORMS.map((p) => <option key={p} value={p}>{platformMeta(p).label}</option>)}
          </Select>
          <Select value={get('category_id')} onChange={(e) => update('category_id', e.target.value)}>
            <option value="">All categories</option>
            {(meta.data?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
          </Select>
          <Select value={get('language')} onChange={(e) => update('language', e.target.value)}>
            <option value="">All languages</option>
            {LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Select value={get('status')} onChange={(e) => update('status', e.target.value)}>
            <option value="">All review statuses</option>
            {REVIEW_STATUS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Select value={get('data_status')} onChange={(e) => update('data_status', e.target.value)}>
            <option value="">All sources</option>
            <option value="live">Live</option>
            <option value="synced">Synced</option>
            <option value="demo">Demo</option>
            <option value="unavailable">Unavailable</option>
          </Select>
          <Select value={get('province')} onChange={(e) => update('province', e.target.value)}>
            <option value="">All provinces</option>
            {(meta.data?.provinces || []).map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
          <Select value={get('district')} onChange={(e) => update('district', e.target.value)}>
            <option value="">All districts</option>
            {(meta.data?.districts || []).map((d) => <option key={d.slug} value={d.slug}>{d.name_en}</option>)}
          </Select>
          <div className="flex gap-2">
            <Input type="date" value={get('date_from')} onChange={(e) => update('date_from', e.target.value)} title="Collected from" />
            <Input type="date" value={get('date_to')} onChange={(e) => update('date_to', e.target.value)} title="Collected to" />
          </div>
          <div className="flex items-center">
            <Toggle checked={get('exclude_duplicates') === '1'} onChange={(v) => update('exclude_duplicates', v ? '1' : '')} label="Hide duplicates" />
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <p className="text-[11px] text-ink-2">District / province filters only match posts with reliable source location data.</p>
          <button onClick={reset} className="text-xs font-bold text-ink-1 hover:underline">Reset filters</button>
        </div>
      </Card>

      {/* Distribution charts */}
      {!stats.loading && (platforms.length > 0 || categories.length > 0 || daily.length > 0) && (
        <div className="mb-5 grid gap-5 xl:grid-cols-3">
          <Card>
            <CardHeader title="Platform distribution" subtitle="Detected posts by platform" />
            <div className="h-52 p-4">
              {platforms.length === 0 ? <EmptyState icon={Globe} title="No data" /> : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={platforms} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                    <XAxis dataKey="platform" tick={{ fontSize: 10, fill: '#6B7280' }} tickLine={false} axisLine={{ stroke: '#E5E7EB' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={chartTooltipStyle} />
                    <Bar dataKey="posts" radius={[6, 6, 0, 0]}>
                      {platforms.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Category distribution" subtitle="Posts matched to issue categories" />
            <div className="h-52 p-4">
              {categories.length === 0 ? <EmptyState icon={Layers} title="No matches yet" /> : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categories.slice(0, 6)} layout="vertical" margin={{ top: 4, right: 16, left: 30, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="name_en" width={90} tick={{ fontSize: 10, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={chartTooltipStyle} />
                    <Bar dataKey="posts" fill="#2563EB" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Daily detection" subtitle="Posts collected per day (30 days)" />
            <div className="h-52 p-4">
              {daily.length === 0 ? <EmptyState icon={Radar} title="No collection activity" /> : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={daily} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="detFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#6B7280' }} tickLine={false} axisLine={{ stroke: '#E5E7EB' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={chartTooltipStyle} />
                    <Area type="monotone" dataKey="posts" stroke="#06B6D4" strokeWidth={2} fill="url(#detFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Latest detection run */}
      {jobs.data?.jobs?.[0] && (
        <Card className="mb-5 p-4">
          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <span className="font-bold text-ink-1">Latest detection run:</span>
            <Badge tone={jobs.data.jobs[0].status === 'success' ? 'green' : jobs.data.jobs[0].status === 'skipped' ? 'slate' : 'amber'}>
              {jobs.data.jobs[0].status}
            </Badge>
            <span className="text-ink-2">{jobs.data.jobs[0].message}</span>
          </div>
        </Card>
      )}

      {/* Feed */}
      {feed.loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64" />)}
        </div>
      ) : feed.error ? (
        <Card><ErrorState message={feed.error.message} onRetry={feed.reload} /></Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState icon={Inbox} title="No detected posts"
            hint="No collected posts match the current filters. Connect a live account and run detection, or broaden your filters."
            action={<Button variant="outline" icon={RefreshCw} loading={syncing} onClick={runSync}>Run detection</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((p, i) => (
            <DetectedPostCard key={p.id} post={p} index={i} onStatus={changeStatus} busy={busyId === p.id} />
          ))}
        </div>
      )}

      <div className="mt-5">
        <Pagination page={feed.data?.page || page} limit={feed.data?.limit || 12} total={total} onChange={setPage} />
      </div>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-2 text-center text-[11px] text-ink-2">
        <DataStatusBadge status="live" /> live API · <DataStatusBadge status="synced" /> synced · <DataStatusBadge status="demo" /> demo (never counted as real) ·
        Data sourced via authorized platform APIs only. Unavailable metrics show “—”.
      </p>
    </div>
  )
}