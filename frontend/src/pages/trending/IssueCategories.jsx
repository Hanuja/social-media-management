import { Link, useSearchParams } from 'react-router-dom'
import { Layers, ArrowRight } from 'lucide-react'
import { trendingService } from '../../services/trendingService'
import { useFetch } from '../../hooks/useFetch'
import { PageHeader, Card, Badge, LoadingState, ErrorState } from '../../components/common'
import { formatNumber } from '../../lib/utils'
import { TrendFilters, useTrendQuery, SampleNote, NoLiveData } from './components'

export default function IssueCategories() {
  const [params, setParams] = useSearchParams()
  const query = useTrendQuery(params)

  const categories = useFetch(() => trendingService.categories(query), {}, { deps: [params.toString()] })
  const items = categories.data?.items || []

  const enableDemo = () => {
    const next = new URLSearchParams(params)
    next.set('demo', '1')
    setParams(next, { replace: true })
  }

  return (
    <div>
      <PageHeader
        title="Public Issue Categories"
        subtitle="12 Sri Lankan public-issue areas in English, Tamil and Sinhala. Click a category to see matching collected posts."
      />
      <TrendFilters params={params} setParams={setParams} />

      {categories.loading ? <Card><LoadingState label="Loading categories…" /></Card>
        : categories.error ? <Card><ErrorState message={categories.error.message} onRetry={categories.reload} /></Card>
        : (
          <>
            {(categories.data?.sample_size || 0) === 0 && <NoLiveData onEnableDemo={query.include_demo ? undefined : enableDemo} />}
            <div className="mb-4"><SampleNote sampleSize={categories.data?.sample_size} period={categories.data?.period} includeDemo={categories.data?.include_demo} /></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((c) => (
                <Link key={c.id} to={`/trending/categories/${c.slug}?${params.toString()}`} className="group">
                  <Card hover className="flex h-full flex-col p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-active text-primary">
                        <Layers className="h-5 w-5" />
                      </div>
                      <Badge tone={c.posts > 0 ? 'navy' : 'slate'}>{formatNumber(c.posts)} posts</Badge>
                    </div>
                    <p className="mt-3 text-[15px] font-bold leading-snug text-ink-1 group-hover:text-primary">{c.name_en}</p>
                    <p className="mt-1 text-[13px] text-ink-2">{c.name_ta}</p>
                    <p className="text-[13px] text-ink-2">{c.name_si}</p>
                    <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-ink-2">{c.description}</p>
                    <span className="mt-auto flex items-center gap-1 pt-3 text-[12px] font-bold text-primary">
                      View posts <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </Card>
                </Link>
              ))}
            </div>
          </>
        )}
    </div>
  )
}