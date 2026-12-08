import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { animate, useReducedMotion } from 'framer-motion'
import { AlertCircle, ArrowDownWideNarrow, ArrowRight, Check, ChevronDown, ChevronRight, Clock3, Eye, Layers3, Link2, Plus, RefreshCw, Search, Settings2, Unplug } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../context/AuthContext'
import { useFetch } from '../../hooks/useFetch'
import { formatDateTime, formatFull, timeAgo } from '../../lib/utils'
import { oauthStateKey, socialAccountService } from '../../services/socialAccountService'
import AccountDetails from './AccountDetails'
import {
  AccountButton, AccountDialog, AccountSkeleton, AccountStatus, Avatar, BrandIcon, Metric, PLATFORMS,
  audienceName, canDisconnect, canSync, contentName, hasMetrics, panelClass, platformName, shortName,
} from './AccountUi'
import './accounts.css'

const selectClass = 'min-h-10 min-w-0 w-full rounded-xl border border-line bg-white px-2.5 text-xs font-semibold text-ink-1 outline-offset-2 sm:px-3'
const summaryStyle = 'flex min-w-0 items-start gap-2.5 p-3 sm:gap-3 sm:p-4'
const gridClass = 'account-directory grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3'

function CountUp({ value }) {
  const reducedMotion = useReducedMotion()
  const digits = useRef(null)
  useEffect(() => {
    const element = digits.current
    if (reducedMotion || value === 0) {
      element.textContent = formatFull(value)
      return
    }
    const animation = animate(0, value, { duration: 0.4, onUpdate: (n) => { element.textContent = formatFull(Math.round(n)) } })
    return () => animation.stop()
  }, [value, reducedMotion])
  return <><span aria-hidden="true" ref={digits}>{formatFull(value)}</span><span className="sr-only">{formatFull(value)}</span></>
}

function Summary({ data }) {
  const live = data.items.filter((a) => !a.is_demo)
  const lastSync = live.reduce((latest, a) => a.last_synced_at && (!latest || Date.parse(a.last_synced_at) > Date.parse(latest)) ? a.last_synced_at : latest, null)
  const stats = [
    ['Total Platforms', Object.keys(data.oauth_providers).length, null, Layers3, 'bg-blue-50 text-primary'],
    ['Connected Accounts', live.filter((a) => a.status === 'connected').length, null, Link2, 'bg-green-50 text-green-700'],
    ['Disconnected Accounts', live.filter((a) => a.status === 'disconnected').length, null, Unplug, 'bg-amber-50 text-amber-700'],
    ['Last Synchronization', lastSync ? timeAgo(lastSync) : 'Never', lastSync ? formatDateTime(lastSync) : null, Clock3, 'bg-blue-50 text-primary'],
  ]
  return <dl aria-label="Live account summary" className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
    {stats.map(([label, value, hint, Icon, color]) => <div key={label} className={`${panelClass} ${summaryStyle}`}>
      <span className={`hidden size-9 shrink-0 place-items-center rounded-xl min-[360px]:grid sm:size-10 ${color}`}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <dt className="text-[11px] leading-tight font-semibold text-ink-2 sm:text-xs">{label}</dt>
        <dd className="mt-1 break-words text-lg leading-tight font-bold tracking-tight text-ink-1 tabular-nums sm:text-xl">
          {typeof value === 'number' ? <CountUp value={value} /> : lastSync ? <time dateTime={lastSync}>{value}</time> : value}
        </dd>
        {hint && <dd className="mt-1 text-[11px] leading-snug text-ink-2">{hint}</dd>}
      </div>
    </div>)}
  </dl>
}

function AccountMenu({ account, busy, configured, onOpen, onAuthorize, onSync, onDisconnect }) {
  const ref = useRef(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const element = ref.current
    const outside = (event) => { if (!element.contains(event.target)) element.open = false }
    const escape = (event) => {
      if (event.key !== 'Escape' || !element.open) return
      element.open = false
      element.querySelector('summary').focus()
    }
    document.addEventListener('pointerdown', outside)
    element.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      element.removeEventListener('keydown', escape)
    }
  }, [open])
  const actions = [
    ['View Account Details', Eye, () => onOpen(account, 'overview')],
    ...(canSync(account) ? [['Sync Account', RefreshCw, () => onSync(account), !!busy || !configured]] : []),
    [account.has_identity ? 'Reconnect Account' : 'Connect Account', Link2, () => onAuthorize(account.platform, account), !!busy],
    ['Account Settings', Settings2, () => onOpen(account, 'settings')],
    ...(canDisconnect(account) ? [['Disconnect Account', Unplug, () => onDisconnect(account), !!busy, true]] : []),
  ]
  return <details ref={ref} onToggle={(event) => setOpen(event.currentTarget.open)} className="relative min-w-0 flex-1 open:z-20">
    <summary className="flex min-h-9 cursor-pointer list-none items-center justify-center gap-1.5 rounded-xl border border-line px-2 py-2 text-center text-xs font-semibold text-ink-1 transition-colors hover:bg-blue-50 [&::-webkit-details-marker]:hidden">
      Manage Account <ChevronDown className="size-3 shrink-0 text-ink-2" aria-hidden="true" />
    </summary>
    <ul className="absolute right-0 top-full z-20 mt-1.5 w-48 max-w-[80vw] space-y-0.5 rounded-xl border border-line bg-white p-1.5 shadow-xl">
      {actions.map(([label, Icon, action, disabled, danger]) => <li key={label}>
        <button type="button" disabled={disabled} onClick={() => { ref.current.open = false; ref.current.querySelector('summary').focus(); action() }}
          className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs font-semibold hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50 ${danger ? 'text-red-800' : 'text-ink-1'}`}>
          <Icon className="size-4 shrink-0" aria-hidden="true" />{label}
        </button>
      </li>)}
    </ul>
  </details>
}

function AccountCard({ account, canManage, configured, busy, onOpen, onAuthorize, onSync, onDisconnect }) {
  const name = platformName(account.platform)
  const short = shortName(account.platform)
  const show = hasMetrics(account)
  const acting = [`sync-${account.id}`, `oauth-${account.id}`].includes(busy)
  return <article className={`${panelClass} account-card group relative flex min-w-0 flex-col p-4 motion-safe:transition-all motion-safe:hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-card-hover`} aria-busy={acting}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5"><BrandIcon platform={account.platform} /><span className="text-sm font-bold text-ink-1">{name}</span></div>
      <AccountStatus account={account} />
    </div>
    <div className="my-3 flex min-w-0 items-center gap-2.5">
      <Avatar key={account.profile_image_url} account={account} />
      <div className="min-w-0">
        <h3 className="truncate text-sm font-semibold text-ink-1" title={account.account_name}>{account.account_name}</h3>
        <p className="mt-0.5 truncate text-xs text-ink-2" title={account.handle || undefined}>{account.handle || 'Username unavailable'}</p>
      </div>
    </div>
    <dl className={`grid gap-1.5 ${short ? 'grid-cols-3' : 'grid-cols-2'}`}>
      <Metric label={audienceName(account.platform)} value={show ? account.followers_count : null} />
      <Metric label={contentName(account.platform)} value={show ? account.posts_count : null} />
      {short && <Metric label={short} />}
    </dl>
    <div className="mt-3 flex min-h-8 items-start gap-1.5 text-xs text-ink-2">
      {acting ? <><RefreshCw className="size-3.5 shrink-0 motion-safe:animate-spin" aria-hidden="true" /> <span role="status">{busy.startsWith('sync-') ? 'Synchronizing…' : 'Opening authorization…'}</span></>
        : <><Clock3 className="size-3.5 shrink-0" aria-hidden="true" /> Last sync: {account.last_synced_at ? <time dateTime={account.last_synced_at} title={timeAgo(account.last_synced_at)}>{formatDateTime(account.last_synced_at)}</time> : 'Never'}</>}
    </div>
    <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-3">
      <AccountButton icon={Eye} className="flex-1" onClick={() => onOpen(account, 'overview')}>View Details</AccountButton>
      {canManage && !account.is_demo && <AccountMenu {...{ account, busy, configured, onOpen, onAuthorize, onSync, onDisconnect }} />}
    </div>
  </article>
}

function PlatformCard({ platform, canManage, configured, busy, onAuthorize }) {
  return <article className={`${panelClass} group flex min-w-0 flex-col p-4 motion-safe:transition-all motion-safe:hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-card-hover`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2.5"><BrandIcon platform={platform} /><h3 className="text-sm font-bold text-ink-1">{platformName(platform)}</h3></div>
      <AccountStatus account={{ status: 'disconnected' }} />
    </div>
    <div className="my-3 flex min-h-[64px] flex-col justify-center rounded-xl bg-blue-50 px-3.5 py-3">
      <p className="text-xs font-semibold text-ink-1">No account connected</p>
      {configured && <p className="mt-1 text-xs leading-snug text-ink-2">Connect {PLATFORMS[platform][4]} to view profile metrics.</p>}
    </div>
    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
      <span className="text-xs text-ink-2">{configured ? 'Official OAuth' : 'OAuth not configured'}</span>
      {canManage && <AccountButton icon={Plus} disabled={!!busy} busy={busy === `oauth-${platform}`} onClick={() => onAuthorize(platform)}>Connect</AccountButton>}
    </div>
  </article>
}

function Skeletons() {
  return <div role="status" className="space-y-4"><span className="sr-only">Loading social media accounts</span>
    <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">{[0, 1, 2, 3].map((id) => <AccountSkeleton key={id} className="h-20" />)}</div>
    <div className={gridClass}>{[0, 1, 2, 3, 4].map((id) => <div key={id} className={`${panelClass} space-y-3 p-4`}><AccountSkeleton className="h-10 w-2/3" /><AccountSkeleton className="h-20" /><AccountSkeleton className="h-8 w-1/2" /></div>)}</div>
  </div>
}

const matchesStatus = (account, status) => !status || (!account.is_demo && (status === 'error' ? ['error', 'expired'].includes(account.status) : status === account.status))
const latest = (account) => hasMetrics(account) && account.last_synced_at ? Date.parse(account.last_synced_at) : -Infinity
const audience = (account) => hasMetrics(account) && account.followers_count != null ? Number(account.followers_count) : -Infinity
const byPlatform = (a, b) => platformName(a.platform).localeCompare(platformName(b.platform)) || a.account_name.localeCompare(b.account_name)

export default function Accounts() {
  const { user } = useAuth()
  const canManage = ['admin', 'super_admin'].includes(user?.role)
  const [query, setQuery] = useState('')
  const [platform, setPlatform] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('platform')
  const [connectOpen, setConnectOpen] = useState(false)
  const [disconnectAccount, setDisconnectAccount] = useState(null)
  const [selection, setSelection] = useState(null)
  const [busy, setBusy] = useState(null)
  const [revision, setRevision] = useState(0)
  const [progress, setProgress] = useState(0)
  const [bulkResult, setBulkResult] = useState(null)
  const { data, loading, error, reload } = useFetch(socialAccountService.directory)
  const accounts = data?.items || []
  const providers = data?.oauth_providers || {}
  const q = query.trim().toLowerCase().replace(/^@/, '')
  const platforms = [...new Set([...Object.keys(PLATFORMS), ...accounts.map((a) => a.platform)])]
  const connectable = platforms.filter((p) => PLATFORMS[p])
  const matchesQuery = (...values) => !q || values.some((value) => value?.toLowerCase().includes(q))
  const items = accounts.filter((a) => !a.is_demo && (!platform || a.platform === platform) && matchesStatus(a, status) && matchesQuery(a.account_name, a.handle, a.platform, platformName(a.platform)))
  const represented = new Set(accounts.filter((a) => !a.is_demo).map((a) => a.platform))
  const placeholders = !status || status === 'disconnected'
    ? connectable.filter((p) => !represented.has(p) && (!platform || p === platform) && matchesQuery(p, platformName(p))) : []
  const directory = [...items, ...placeholders.map((p) => ({ platform: p, account_name: '', placeholder: true }))]
    .sort((a, b) => (sort === 'followers' ? audience(b) - audience(a) : sort === 'last-sync' ? latest(b) - latest(a) : 0) || byPlatform(a, b))

  const refresh = async () => {
    await reload()
    setRevision((value) => value + 1)
  }

  const authorize = async (provider, account) => {
    if (!canManage || busy || account?.is_demo) return
    if (!providers[provider]) {
      toast.error(`${platformName(provider)} needs API credentials before it can connect.`)
      return
    }
    setBusy(`oauth-${account?.id ?? provider}`)
    try {
      const { data } = await socialAccountService.connect({ platform: provider, account_id: account?.has_identity ? account.id : undefined })
      sessionStorage.setItem(oauthStateKey(provider), data.state)
      window.location.assign(data.url)
    } catch (e) {
      toast.error(e.message)
      setBusy(null)
    }
  }

  const sync = async (account) => {
    if (!canManage || busy || !canSync(account)) return
    setBusy(`sync-${account.id}`)
    try {
      await socialAccountService.sync(account.id)
      toast.success('Account synchronized')
    } catch (e) {
      toast.error(e.message)
    } finally {
      await refresh()
      setBusy(null)
    }
  }

  const refreshAll = async () => {
    if (busy || loading) return
    setBulkResult(null)
    if (!canManage) {
      await refresh()
      return
    }
    setBusy('all')
    setProgress(0)
    const results = []
    let after = 0
    let paused = false
    let issue = ''
    try {
      do {
        const { data: batch } = await socialAccountService.syncAll(after)
        results.push(...batch.items)
        setProgress(results.length)
        after = batch.next_after
        paused = batch.paused
      } while (after !== null)
    } catch (e) {
      issue = `${e.message}. Remaining accounts were not checked.`
    } finally {
      const failed = results.filter((item) => item.status === 'failed')
      setBulkResult({ failed, done: results.length - failed.length, paused, issue })
      await refresh()
      setBusy(null)
    }
  }

  const disconnect = async () => {
    if (!canManage || busy || !canDisconnect(disconnectAccount)) return
    setBusy('disconnect')
    try {
      await socialAccountService.disconnect(disconnectAccount.id)
      setDisconnectAccount(null)
      toast.success('Account disconnected')
      await refresh()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(null)
    }
  }

  const actions = { canManage, busy, onOpen: (account, section) => setSelection({ account, section }), onAuthorize: authorize, onSync: sync, onDisconnect: setDisconnectAccount }
  const clearFilters = () => { setQuery(''); setPlatform(''); setStatus(''); setSort('platform') }

  return <div className="accounts-page min-w-0 space-y-5">
    <header className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-2">
        <Link to="/" className="rounded hover:text-primary">Dashboard</Link><ChevronRight className="size-3" aria-hidden="true" />
        <span>Social Media</span><ChevronRight className="size-3" aria-hidden="true" /><span aria-current="page" className="font-semibold text-ink-1">Accounts</span>
      </nav>
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-ink-1 sm:text-3xl">Social Media Accounts</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <AccountButton icon={RefreshCw} busy={busy === 'all' || (loading && !!data && !busy)} disabled={!data || !!busy || loading} onClick={refreshAll}>{busy === 'all' ? 'Refreshing…' : 'Refresh All'}</AccountButton>
          {canManage && <AccountButton icon={Plus} variant="primary" disabled={!data || !!busy} onClick={() => setConnectOpen(true)}>Connect Account</AccountButton>}
        </div>
      </div>
    </header>

    {!data && loading ? <Skeletons /> : error ? <div className={`${panelClass} p-5`} role="alert">
      <p className="font-semibold text-ink-1">Could not load accounts</p><p className="mb-3 mt-1 text-sm text-ink-2">{error.message}</p><AccountButton onClick={reload}>Try again</AccountButton>
    </div> : data && <>
      <Summary data={data} />
      <section aria-labelledby="profiles-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h2 id="profiles-heading" className="text-base font-bold text-ink-1">Account directory</h2><p className="mt-0.5 text-xs text-ink-2">Browse profiles and manage platform connections.</p></div>
          <p aria-live="polite" className="text-xs font-medium text-ink-2">{items.length} live {items.length === 1 ? 'profile' : 'profiles'}{placeholders.length ? ` · ${placeholders.length} ${placeholders.length === 1 ? 'platform' : 'platforms'} without a profile` : ''}</p>
        </div>
        <div className={`${panelClass} grid grid-cols-2 gap-2 p-3 md:grid-cols-4 xl:grid-cols-[minmax(12rem,1.5fr)_repeat(3,minmax(0,1fr))]`}>
          <label className="relative col-span-2 min-w-0 md:col-span-4 xl:col-span-1">
            <span className="sr-only">Search accounts</span><Search className="pointer-events-none absolute left-3 top-3 size-4 text-ink-2" aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search platform, name, username…" className="min-h-10 w-full min-w-0 rounded-xl border border-line bg-white py-2 pl-9 pr-2 text-xs text-ink-1 placeholder:text-ink-2" />
          </label>
          <select aria-label="Platform" value={platform} onChange={(event) => setPlatform(event.target.value)} className={selectClass}>
            <option value="">All platforms</option>{platforms.map((p) => <option key={p} value={p}>{platformName(p)}</option>)}
          </select>
          <select aria-label="Connection status" value={status} onChange={(event) => setStatus(event.target.value)} className={selectClass}>
            <option value="">All statuses</option><option value="connected">Connected</option><option value="disconnected">Disconnected</option><option value="error">Connection errors</option><option value="pending">Awaiting connection</option>
          </select>
          <label className="relative min-w-0"><span className="sr-only">Sort accounts</span><ArrowDownWideNarrow className="pointer-events-none absolute left-2.5 top-3 hidden size-4 text-ink-2 min-[370px]:block" aria-hidden="true" />
            <select value={sort} onChange={(event) => setSort(event.target.value)} className={`${selectClass} min-[370px]:pl-8!`}>
              <option value="platform">Platform A–Z</option><option value="followers">Most followers</option><option value="last-sync">Latest sync</option>
            </select>
          </label>
        </div>
        {busy === 'all' && <p role="status" className="rounded-xl bg-blue-50 px-3 py-2 text-xs text-ink-1">Checking live connections… {progress} processed.</p>}
        {bulkResult && busy !== 'all' && <div role="status" className={`rounded-xl px-3 py-2 text-xs ${bulkResult.failed.length || bulkResult.issue ? 'bg-amber-50 text-amber-900' : 'bg-blue-50 text-ink-1'}`}>
          <p className="flex items-center gap-2 font-semibold">{bulkResult.failed.length || bulkResult.issue ? <AlertCircle className="size-4" /> : <Check className="size-4" />}
            {bulkResult.done || bulkResult.failed.length ? `${bulkResult.done} synchronized · ${bulkResult.failed.length} failed` : bulkResult.issue ? 'Refresh incomplete' : 'No live connections were eligible to synchronize.'}</p>
          {bulkResult.paused && <p className="mt-1">A provider rate limit paused the refresh. Try again later for remaining accounts.</p>}
          {bulkResult.issue && <p className="mt-1">{bulkResult.issue}</p>}
          {!!bulkResult.failed.length && <ul className="mt-1 space-y-1">{bulkResult.failed.map((item) => <li key={item.id} className="wrap-anywhere">{accounts.find((a) => a.id === item.id)?.account_name || `Account ${item.id}`}: {item.message}</li>)}</ul>}
        </div>}
        {directory.length ? <div className={gridClass}>
          {directory.map((account) => account.placeholder
            ? <PlatformCard key={account.platform} platform={account.platform} configured={providers[account.platform]} {...actions} />
            : <AccountCard key={account.id} account={account} configured={providers[account.platform]} {...actions} />)}
        </div> : <div className={`${panelClass} px-4 py-10 text-center`}>
          <span className="mx-auto grid size-11 place-items-center rounded-xl bg-blue-50 text-primary"><Search className="size-5" aria-hidden="true" /></span>
          <h3 className="mt-3 text-sm font-bold text-ink-1">No matching accounts</h3><p className="mb-3 mt-1 text-xs text-ink-2">Try a different search or clear your filters.</p><AccountButton onClick={clearFilters}>Clear filters</AccountButton>
        </div>}
      </section>
    </>}

    {canManage && connectOpen && <AccountDialog title="Connect Account" subtitle="Select a platform to continue to its official sign-in page." locked={!!busy} onClose={() => setConnectOpen(false)}>
      <div className="space-y-2">{connectable.map((p) => <AccountButton key={p} busy={busy === `oauth-${p}`} disabled={!!busy} className="w-full justify-start! text-left" onClick={() => authorize(p)}>
        <BrandIcon platform={p} small /><span className="min-w-0 flex-1">{PLATFORMS[p][4]}</span>
        {providers[p] ? <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" /> : <span className="text-right text-[10px] text-ink-2">Not configured</span>}
      </AccountButton>)}</div>
      <p className="mt-4 text-xs leading-relaxed text-ink-2">You can add more than one account per platform. Repeat this process and select the additional profile when prompted.</p>
    </AccountDialog>}
    {selection && <AccountDetails key={selection.account.id} selected={selection.account} initialSection={selection.section} revision={revision} configured={providers[selection.account.platform]} {...actions} onClose={() => setSelection(null)} />}
    {canManage && disconnectAccount && <AccountDialog title="Disconnect account?" locked={busy === 'disconnect'} onClose={() => { if (!busy) setDisconnectAccount(null) }}>
      <p className="break-words text-sm leading-relaxed text-ink-2">This app will stop syncing <strong className="text-ink-1">{disconnectAccount.account_name}</strong> until you reconnect it. Existing publishing and synchronization history will be kept.</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <AccountButton disabled={!!busy} onClick={() => setDisconnectAccount(null)}>Cancel</AccountButton>
        <AccountButton icon={Unplug} variant="danger" busy={busy === 'disconnect'} disabled={!!busy} onClick={disconnect}>Disconnect</AccountButton>
      </div>
    </AccountDialog>}
  </div>
}
