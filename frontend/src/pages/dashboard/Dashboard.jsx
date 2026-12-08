import { useState } from 'react'
import { dashboardService } from '../../services/dashboardService'
import { leaderService } from '../../services/leaderService'
import { useFetch } from '../../hooks/useFetch'
import { Card, ErrorState, LoadingState } from '../../components/common'
import WelcomeHeader from '../../components/dashboard/WelcomeHeader'
import StatisticsCards from '../../components/dashboard/StatisticsCards'
import PlatformOverview from '../../components/dashboard/PlatformOverview'
import AnalyticsSection from '../../components/dashboard/AnalyticsSection'
import PublicPostFeed from '../../components/dashboard/PublicPostFeed'
import TrackedLeaders from '../../components/dashboard/TrackedLeaders'
import ContentOverview from '../../components/dashboard/ContentOverview'
import UpcomingPosts from '../../components/dashboard/UpcomingPosts'
import NotificationPanel from '../../components/dashboard/NotificationPanel'
import RecentActivities from '../../components/dashboard/RecentActivities'
import QuickActions from '../../components/dashboard/QuickActions'
import AudienceActivitySection from '../../components/dashboard/AudienceActivitySection'
import PostPerformanceSection from '../../components/dashboard/PostPerformanceSection'

export default function Dashboard() {
  const [platform, setPlatform] = useState('')
  const [range, setRange] = useState('30d')
  const params = { platform: platform || undefined, range }
  const overview = useFetch(dashboardService.overview, params, { deps: [platform, range] })
  const platforms = useFetch(dashboardService.platforms, params, { deps: [platform, range] })
  const analytics = useFetch(dashboardService.analytics, params, { deps: [platform, range] })
  const leaders = useFetch(() => leaderService.list({ limit: 5 }))
  const d = overview.data
  const pending = overview.loading || (d && ((d.platform || '') !== platform || d.period?.range !== range))
  const reloadAll = () => {
    overview.reload()
    platforms.reload()
    analytics.reload()
    leaders.reload()
  }

  return (
    <div className="space-y-6">
      <WelcomeHeader platform={platform} onPlatformChange={setPlatform} range={range} onRangeChange={setRange}
        onRefresh={reloadAll} refreshing={overview.loading || platforms.loading || analytics.loading}
        posts={pending ? [] : d?.recent_posts} />

      {pending ? <Card><LoadingState label="Loading dashboard…" /></Card>
        : overview.error ? <Card><ErrorState message={overview.error.message} onRetry={overview.reload} /></Card>
        : d && <>
          {d.demo_mode && <p role="status" className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-[14px] font-medium text-[#111827]">
            Demo mode is on. Monitoring and analytics may include sample data.
          </p>}
          <StatisticsCards overview={d} />
          <QuickActions />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2"><PlatformOverview {...platforms} platform={platform} range={range} /></div>
            <TrackedLeaders leaders={leaders.data?.items || []} loading={leaders.loading} />
          </div>
          <AnalyticsSection {...analytics} platform={platform} range={range} />
          <AudienceActivitySection />
          <PostPerformanceSection />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2"><PublicPostFeed posts={d.recent_posts} /></div>
            <div className="space-y-6">
              <UpcomingPosts posts={d.upcoming_posts} />
              <ContentOverview stats={d.content_stats} byStatus={d.content_by_status} published={d.published_stats} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <NotificationPanel notifications={d.notifications} unread={d.unread_notifs} onChanged={overview.reload} />
            <RecentActivities activities={d.activities} />
          </div>
        </>}
    </div>
  )
}
