import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Hash, FileText, HeartHandshake, User } from 'lucide-react'
import { trendingService } from '../../services/trendingService'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, StatCard, Badge, Pagination, LoadingState, ErrorState, EmptyState,
} from '../../components/common'
import { platformMeta, formatNumber, formatDateTime } from '../../lib/utils'
import {
  TrendFilters, useTrendQuery, SampleNote, NoLiveData, GrowthBadge, PostGrid,
} from './components'

// Keyword detail: the ACTUAL collected posts mentioning this tracked keyword.
export default function KeywordDetails() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const query = useTrendQuery(params)

  const data = useFetch(
    () => trendingService.keyword({ ...query, id, page, limit: 10 }),
    {}, { deps: [id, params.toString(), page] },
  )
  const d = data.data
  const detail = d?.detail
  const row = d?.keyword_row
  const posts = d?.posts?.items || []

  const enableDemo = () => {
    const next = new URLSearchParams(params)
    next.set('demo', '1')
    setParams(next, { replace: true })
    setPage(1)
  }

  return (
    <div>
      <Link to="/keywords" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-bold text-ink-2 hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to Keywords & Hashtags
      </Link>
      <PageHeader
        title={detail?.keyword || 'Keyword'}
        subtitle={detail ? `${formatNumber(detail.posts)} collected posts mention this keyword · ${d.period?.label || ''}` : 'Keyword intelligence from collected posts'}
        actions={detail && <GrowthBadge pct={detail.growth_pct} isNew={detail.posts > 0 && detail.prev_posts === 0} />}
      />
      <TrendFilters params={params} setParams={setParams} />

      {data.loading ? <Card><LoadingState label="Loading keyword posts…" /></Card>
        : data.error ? <Card><ErrorState message={data.error.message} onRetry={data.reload} /></Card>
        : (
          <>
            {(d.sample_size || 0) === 0 && <NoLiveData onEnableDemo={query.include_demo ? undefined : enableDemo} />}

            <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard icon={FileText} label="Matching posts" value={formatNumber(detail?.posts || 0)} sub={`of ${formatNumber(d.sample_size || 0)} collected`} tone="navy" />
              <StatCard icon={HeartHandshake} label="Engagement" value={formatNumber(detail?.engagement || 0)} sub="likes + comments + shares" tone="flag" />
              <StatCard icon={User} label="Associated leader" value={row?.leader_name || 'General'} sub={row?.leader_name ? 'tracked leader' : 'all leaders'} tone="green" />
              <StatCard icon={Hash} label="Issue category" value={row?.category_name || 'Uncategorized'} sub={row?.category_name ? 'linked category' : 'no category linked'} tone="amber" />
            </div>

            <Card className="mb-5 p-4">
              <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-2">
                <span className="font-bold text-ink-1">Platforms:</span>
                {(detail?.platforms || []).length === 0 ? <span>—</span> : (detail.platforms || []).map((p) => {
                  const M = platformMeta(p)
                  return <Badge key={p} tone="slate"><M.icon className="h-3 w-3" />{M.label}</Badge>
                })}
                <span>First seen <span className="font-semibold text-ink-1">{formatDateTime(detail?.first_seen)}</span></span>
                <span>Last seen <span className="font-semibold text-ink-1">{formatDateTime(detail?.last_seen)}</span></span>
                <span className="ml-auto"><SampleNote sampleSize={d.sample_size} period={d.period} includeDemo={d.include_demo} /></span>
              </div>
            </Card>

            <Card className="mb-4 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[16px] font-bold text-ink-1">
                  <Hash className="h-4 w-4 text-primary" /> Original collected posts mentioning “{detail?.keyword}”
                </h3>
                <span className="text-[12px] text-ink-2">{formatNumber(d.posts?.total || 0)} matching posts · click “Open original post” to visit the source platform</span>
              </div>
            </Card>

            {posts.length === 0
              ? <Card><EmptyState icon={Hash} title="No matching posts in this period" hint={query.include_demo ? 'No collected post content mentions this keyword for the selected filters.' : 'No live collected posts mention this keyword yet. Enable demo data to preview the flow with sample posts.'} /></Card>
              : <PostGrid posts={posts} />}

            <div className="mt-5">
              <Pagination page={d.posts?.page || page} limit={d.posts?.limit || 10} total={d.posts?.total || 0} onChange={setPage} />
            </div>
          </>
        )}
    </div>
  )
}