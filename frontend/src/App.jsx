import { Suspense, lazy } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import AdminLayout from './layouts/AdminLayout'
import ProtectedRoute from './components/layout/ProtectedRoute'
import { LoadingState, PageTransition } from './components/common'
import Login from './pages/auth/Login'
import ForgotPassword from './pages/auth/ForgotPassword'
import ResetPassword from './pages/auth/ResetPassword'

const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'))
const Profile = lazy(() => import('./pages/profile/Profile'))

const Accounts = lazy(() => import('./pages/social-media/Accounts'))
const AccountOAuthCallback = lazy(() => import('./pages/social-media/AccountOAuthCallback'))
const CreatePost = lazy(() => import('./pages/social-media/CreatePost'))
const AllPosts = lazy(() => import('./pages/social-media/AllPosts'))
const ContentCalendar = lazy(() => import('./pages/social-media/ContentCalendar'))
const Approvals = lazy(() => import('./pages/social-media/Approvals'))
const ScheduledPosts = lazy(() => import('./pages/social-media/ScheduledPosts'))
const PublishedPosts = lazy(() => import('./pages/social-media/PublishedPosts'))

const Leaders = lazy(() => import('./pages/monitoring/Leaders'))
const Keywords = lazy(() => import('./pages/monitoring/Keywords'))
const DetectedPosts = lazy(() => import('./pages/detected/DetectedPosts'))
const PostDetails = lazy(() => import('./pages/detected/PostDetails'))
const Mentions = lazy(() => import('./pages/monitoring/Mentions'))
const MediaMonitoring = lazy(() => import('./pages/monitoring/MediaMonitoring'))

const TrendingOverview = lazy(() => import('./pages/trending/TrendingOverview'))
const HashtagExplorer = lazy(() => import('./pages/trending/HashtagExplorer'))
const HashtagDetails = lazy(() => import('./pages/trending/HashtagDetails'))
const KeywordDetails = lazy(() => import('./pages/trending/KeywordDetails'))
const IssueCategories = lazy(() => import('./pages/trending/IssueCategories'))
const CategoryDetails = lazy(() => import('./pages/trending/CategoryDetails'))
const HashtagGenerator = lazy(() => import('./pages/trending/HashtagGenerator'))
const GovernmentUpdates = lazy(() => import('./pages/issues/GovernmentUpdates'))

const Analytics = lazy(() => import('./pages/analytics/Analytics'))
const LeaderPerformance = lazy(() => import('./pages/analytics/LeaderPerformance'))
const AudienceInsights = lazy(() => import('./pages/analytics/AudienceInsights'))
const ExportReports = lazy(() => import('./pages/analytics/ExportReports'))

const Notifications = lazy(() => import('./pages/notifications/Notifications'))

const AdminUsers = lazy(() => import('./pages/settings/AdminUsers'))
const ApiSettings = lazy(() => import('./pages/settings/ApiSettings'))
const PlatformApiSettings = lazy(() => import('./pages/settings/PlatformApiSettings'))
const MonitoringSettings = lazy(() => import('./pages/settings/MonitoringSettings'))
const ActivityLogs = lazy(() => import('./pages/settings/ActivityLogs'))
const GeneralSettings = lazy(() => import('./pages/settings/GeneralSettings'))

const PageLoader = () => (
  <div className="flex h-64 items-center justify-center"><LoadingState label="Loading page…" /></div>
)

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        <Route element={<ProtectedRoute />}>
          <Route path="accounts/oauth/:platform" element={<AccountOAuthCallback />} />
          <Route element={<AdminLayout />}>
            <Route index element={<PageTransition><Dashboard /></PageTransition>} />
            <Route path="profile" element={<PageTransition><Profile /></PageTransition>} />

            <Route path="accounts" element={<PageTransition><Accounts /></PageTransition>} />
            <Route path="social-accounts" element={<Navigate to="/accounts" replace />} />
            <Route path="posts" element={<PageTransition><AllPosts /></PageTransition>} />
            <Route path="posts/new" element={<PageTransition><CreatePost /></PageTransition>} />
            <Route path="posts/:id/edit" element={<PageTransition><CreatePost /></PageTransition>} />
            <Route path="calendar" element={<PageTransition><ContentCalendar /></PageTransition>} />
            <Route path="approvals" element={<PageTransition><Approvals /></PageTransition>} />
            <Route path="scheduled" element={<PageTransition><ScheduledPosts /></PageTransition>} />
            <Route path="published" element={<PageTransition><PublishedPosts /></PageTransition>} />
            <Route path="social-media/create-post" element={<Navigate to="/posts/new" replace />} />
            <Route path="social-media/all-posts" element={<Navigate to="/posts" replace />} />
            <Route path="social-media/content-calendar" element={<Navigate to="/calendar" replace />} />
            <Route path="social-media/approvals" element={<Navigate to="/approvals" replace />} />
            <Route path="social-media/scheduled-posts" element={<Navigate to="/scheduled" replace />} />
            <Route path="social-media/published-posts" element={<Navigate to="/published" replace />} />

            <Route path="leaders" element={<PageTransition><Leaders /></PageTransition>} />
            <Route path="keywords" element={<PageTransition><Keywords /></PageTransition>} />
            <Route path="detected" element={<PageTransition><DetectedPosts /></PageTransition>} />
            <Route path="detected/:id" element={<PageTransition><PostDetails /></PageTransition>} />
            <Route path="mentions" element={<PageTransition><Mentions /></PageTransition>} />
            <Route path="media" element={<PageTransition><MediaMonitoring /></PageTransition>} />
            <Route path="monitoring/leaders" element={<Navigate to="/leaders" replace />} />
            <Route path="monitoring/keywords" element={<Navigate to="/keywords" replace />} />
            <Route path="monitoring/detected-posts" element={<Navigate to="/detected" replace />} />
            <Route path="monitoring/mentions" element={<Navigate to="/mentions" replace />} />
            <Route path="monitoring/media" element={<Navigate to="/media" replace />} />

            <Route path="trending" element={<PageTransition><TrendingOverview /></PageTransition>} />
            <Route path="trending/hashtags" element={<PageTransition><HashtagExplorer /></PageTransition>} />
            <Route path="trending/hashtags/:tag" element={<PageTransition><HashtagDetails /></PageTransition>} />
            <Route path="trending/keywords/:id" element={<PageTransition><KeywordDetails /></PageTransition>} />
            <Route path="trending/categories" element={<PageTransition><IssueCategories /></PageTransition>} />
            <Route path="trending/categories/:slug" element={<PageTransition><CategoryDetails /></PageTransition>} />
            <Route path="trending/generator" element={<PageTransition><HashtagGenerator /></PageTransition>} />
            <Route path="issues/government-updates" element={<PageTransition><GovernmentUpdates /></PageTransition>} />

            <Route path="analytics" element={<PageTransition><Analytics /></PageTransition>} />
            <Route path="analytics/leaders" element={<PageTransition><LeaderPerformance /></PageTransition>} />
            <Route path="analytics/audience" element={<PageTransition><AudienceInsights /></PageTransition>} />
            <Route path="analytics/export" element={<PageTransition><ExportReports /></PageTransition>} />
            <Route path="analytics/leader-performance" element={<Navigate to="/analytics/leaders" replace />} />
            <Route path="analytics/audience-insights" element={<Navigate to="/analytics/audience" replace />} />
            <Route path="analytics/export-reports" element={<Navigate to="/analytics/export" replace />} />

            <Route path="notifications" element={<PageTransition><Notifications /></PageTransition>} />

            <Route path="settings/admins" element={<PageTransition><AdminUsers /></PageTransition>} />
            <Route path="settings/roles" element={<Navigate to="/settings/admins" replace />} />
            <Route path="settings/api" element={<PageTransition><ApiSettings /></PageTransition>} />
            <Route path="settings/platform-api" element={<PageTransition><PlatformApiSettings /></PageTransition>} />
            <Route path="settings/monitoring" element={<PageTransition><MonitoringSettings /></PageTransition>} />
            <Route path="settings/activity" element={<PageTransition><ActivityLogs /></PageTransition>} />
            <Route path="settings/general" element={<PageTransition><GeneralSettings /></PageTransition>} />
            <Route path="settings/admin-users" element={<Navigate to="/settings/admins" replace />} />
            <Route path="settings/api-settings" element={<Navigate to="/settings/api" replace />} />
            <Route path="settings/monitoring-settings" element={<Navigate to="/settings/monitoring" replace />} />
            <Route path="settings/activity-logs" element={<Navigate to="/settings/activity" replace />} />
            <Route path="settings/general-settings" element={<Navigate to="/settings/general" replace />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
