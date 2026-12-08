import { useState } from 'react'
import { Activity, ChevronLeft, ChevronRight, CircleHelp, Clock3, Link2, RefreshCw, Unplug } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from 'framer-motion'
import { useFetch } from '../../hooks/useFetch'
import { formatDateTime, formatFull, formatNumber } from '../../lib/utils'
import { socialAccountService } from '../../services/socialAccountService'
import {
  AccountButton, AccountDialog, AccountSkeleton, AccountStatus, Avatar, BrandIcon, Metric,
  audienceName, canDisconnect, canSync, contentName, hasMetrics, platformName, shortName,
} from './AccountUi'

const sections = [['overview', 'Overview'], ['activity', 'Activity'], ['settings', 'Connection settings']]
const date = (value) => value ? formatDateTime(value) : 'Not recorded'
const labelDate = (value) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function Section({ title, hint, children }) {
  return <section className="min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5">
    <h3 className="text-sm font-bold text-ink-1">{title}</h3>
    {hint && <p className="mt-1 text-xs leading-relaxed text-ink-2">{hint}</p>}
    {children}
  </section>
}

function AudienceHistory({ account, snapshots }) {
  const reduced = useReducedMotion()
  const label = audienceName(account.platform)
  const points = snapshots.map((entry) => ({ time: Date.parse(entry.synced_at), audience: entry.followers_count == null ? null : Number(entry.followers_count) }))
  const recorded = points.filter((point) => point.audience != null)
  return <Section title="Audience analytics" hint="Historical totals recorded for this account during successful synchronizations.">
    {recorded.length < 2 ? <p className="mt-3 flex items-start gap-2 rounded-xl bg-background p-3 text-xs text-ink-2">
      <Activity className="size-4 shrink-0" aria-hidden="true" />{account.is_demo ? 'Live audience history is not available for demo accounts.' : 'A trend appears after two synchronizations with available audience counts.'}
    </p> : <div className="mt-4 h-48 min-w-0" aria-label={`${label} history: ${recorded.length} samples, latest ${formatFull(recorded.at(-1).audience)}`}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={points} margin={{ left: 0, right: 12, top: 6, bottom: 0 }}>
          <CartesianGrid stroke="#e8edf5" vertical={false} />
          <XAxis dataKey="time" type="number" domain={['dataMin', 'dataMax']} tickFormatter={labelDate} tick={{ fontSize: 10 }} tickLine={false} minTickGap={24} />
          <YAxis domain={['dataMin', 'dataMax']} allowDecimals={false} tickFormatter={formatNumber} tick={{ fontSize: 10 }} width={46} tickLine={false} />
          <Tooltip labelFormatter={date} formatter={(value) => [formatFull(value), label]} />
          <Line dataKey="audience" stroke="#2563eb" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={!reduced} />
        </LineChart>
      </ResponsiveContainer>
    </div>}
  </Section>
}

function Overview({ account, snapshots }) {
  const show = hasMetrics(account)
  const short = shortName(account.platform)
  return <>
    <Section title="Profile metrics" hint={account.is_demo ? 'Sample values from a demo profile, not live platform data.' : 'Latest provider-reported totals. Permissions and visibility can limit what a platform returns.'}>
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Metric label={audienceName(account.platform)} value={show ? account.followers_count : null} />
        <Metric label="Following" value={show ? account.following_count : null} />
        <Metric label={contentName(account.platform)} value={show ? account.posts_count : null} />
      </dl>
    </Section>
    <AudienceHistory account={account} snapshots={snapshots} />
    <Section title="Content & performance" hint={`${platformName(account.platform)} only returns metrics available to this connection.`}>
      <dl className="mt-3 grid grid-cols-2 gap-2">
        <Metric label={contentName(account.platform)} value={show ? account.posts_count : null} />
        {account.platform === 'youtube' && <Metric label="Lifetime channel views" value={show ? account.video_views_count : null} />}
        <Metric label={short || 'Short-form breakdown'} />
        <Metric label="Stories" />
        <Metric label="Engagement" />
      </dl>
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-ink-2">
        <CircleHelp className="size-4 shrink-0" aria-hidden="true" />
        {account.platform === 'linkedin' ? 'LinkedIn sign-in provides profile identity, not member audience or content analytics.' : 'Unavailable means the value isn’t provided by this integration or its current permissions. It does not mean zero.'}
      </p>
    </Section>
  </>
}

function SyncHistory({ id, revision }) {
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useFetch(() => socialAccountService.logs(id, page), {}, { deps: [page, revision] })
  return <Section title="Sync history" hint="Recent synchronization results for this account only.">
    {loading ? <AccountSkeleton className="mt-3 h-16" /> : error ? <div className="mt-3 space-y-2">
      <p role="alert" className="text-xs text-red-800">{error.message}</p><AccountButton onClick={reload}>Retry history</AccountButton>
    </div> : data?.items.length ? <ul className="mt-2 divide-y divide-line">
      {data.items.map((entry) => <li key={entry.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-xs">
        <div className="min-w-0">
          <p className="font-semibold text-ink-1">{entry.status === 'success' ? 'Synchronized' : entry.status === 'failed' ? 'Sync failed' : entry.status}</p>
          {entry.error_message && <p className="mt-1 break-words text-ink-2">{entry.error_message}</p>}
        </div>
        <time dateTime={entry.started_at} className="text-ink-2">{date(entry.started_at)}</time>
      </li>)}
    </ul> : <p className="mt-3 text-xs text-ink-2">No synchronization history yet.</p>}
    {data && (data.total > data.limit || page > 1) && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
      <AccountButton icon={ChevronLeft} disabled={loading || page === 1} onClick={() => setPage(page - 1)}>Previous</AccountButton>
      <span className="text-xs text-ink-2">Page {page}</span>
      <AccountButton icon={ChevronRight} disabled={loading || page * data.limit >= data.total} onClick={() => setPage(page + 1)}>Next</AccountButton>
    </div>}
  </Section>
}

function ConnectionSettings({ account, canManage, configured, busy, onAuthorize, onSync, onDisconnect }) {
  return <Section title="Connection settings" hint={account.is_demo ? 'Demo profiles cannot connect, synchronize, or disconnect.' : 'Authorization is managed through the platform’s official sign-in page.'}>
    <dl className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-background p-3 text-xs">
      <div><dt className="text-ink-2">Connected on</dt><dd className="mt-1 font-semibold text-ink-1">{date(account.connected_at)}</dd></div>
      <div><dt className="text-ink-2">Last synchronized</dt><dd className="mt-1 font-semibold text-ink-1">{date(account.last_synced_at)}</dd></div>
    </dl>
    {canManage && !account.is_demo && <>
      {!configured && <p className="mt-3 text-xs text-ink-2">OAuth is not configured for this platform.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {canSync(account) && <AccountButton icon={RefreshCw} busy={busy === `sync-${account.id}`} disabled={!!busy || !configured} onClick={() => onSync(account)}>Sync Account</AccountButton>}
        <AccountButton icon={Link2} disabled={!configured || !!busy} busy={busy === `oauth-${account.id}`} onClick={() => onAuthorize(account.platform, account)}>
          {account.has_identity ? 'Reconnect Account' : 'Connect Account'}
        </AccountButton>
        {canDisconnect(account) && <AccountButton icon={Unplug} disabled={!!busy} onClick={() => onDisconnect(account)}>Disconnect Account</AccountButton>}
      </div>
    </>}
  </Section>
}

export default function AccountDetails({ selected, initialSection, revision, onClose, ...actions }) {
  const [section, setSection] = useState(initialSection)
  const { data, loading, error, reload } = useFetch(() => socialAccountService.detail(selected.id), {}, { deps: [revision] })
  const account = data?.account || selected
  return <AccountDialog drawer title={account.account_name} subtitle={`${platformName(account.platform)} account details`} onClose={onClose}>
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-background p-3">
      <Avatar key={account.profile_image_url} account={account} />
      <div className="min-w-0 flex-1">
        <p className="break-all text-sm font-semibold text-ink-1">{account.handle || 'Username unavailable'}</p>
        {account.facebook_page_id && <p className="mt-1 break-words text-xs text-ink-2">Facebook Page ID: {account.facebook_page_id}</p>}
        <p className="mt-1 flex items-center gap-1 text-xs text-ink-2"><Clock3 className="size-3" aria-hidden="true" /> Last sync: {account.last_synced_at ? date(account.last_synced_at) : 'Never'}</p>
      </div>
      <BrandIcon platform={account.platform} small />
      <AccountStatus account={account} />
    </div>
    <nav aria-label="Account detail sections" className="mb-4 flex flex-wrap gap-1 rounded-xl bg-blue-50 p-1">
      {sections.map(([key, label]) => <button type="button" key={key} aria-pressed={section === key} onClick={() => setSection(key)}
        className={`rounded-lg px-2.5 py-2 text-xs font-semibold ${section === key ? 'bg-white text-primary shadow-sm' : 'text-ink-2 hover:bg-white/80'}`}>{label}</button>)}
    </nav>
    {error ? <Section title="Could not load account details"><p role="alert" className="mb-3 mt-2 text-xs text-red-800">{error.message}</p><AccountButton onClick={reload}>Retry details</AccountButton></Section>
      : !data ? <div role="status" className="space-y-3"><span className="sr-only">Loading account details</span><AccountSkeleton className="h-32" /><AccountSkeleton className="h-48" /></div>
        : <div className="space-y-3" aria-busy={loading}>
          {section === 'overview' && <Overview account={account} snapshots={data.snapshots} />}
          {section === 'settings' && <ConnectionSettings account={account} {...actions} />}
          {section === 'activity' && <>
            <Section title="Publishing history" hint={account.is_demo ? 'Sample publishing records for this demo account.' : 'Latest confirmed posts published from this application to this account.'}>
              {data.publications.length ? <ul className="mt-2 divide-y divide-line">
                {data.publications.map((post) => <li key={post.id} className="py-3 text-xs">
                  <p className="wrap-anywhere line-clamp-3 font-medium text-ink-1">{post.description || 'Published without a caption'}</p>
                  <time dateTime={post.published_at} className="mt-1 block text-ink-2">{date(post.published_at)}</time>
                </li>)}
              </ul> : <p className="mt-3 text-xs text-ink-2">No publishing history in this app.</p>}
            </Section>
            <SyncHistory id={account.id} revision={revision} />
          </>}
        </div>}
  </AccountDialog>
}
