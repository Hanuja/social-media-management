import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Search, Hash, ArrowRight, RefreshCw, Radio, History, ScrollText,
  FlaskConical, Wand2, Sprout, Clock, Settings2, Check,
} from 'lucide-react'
import { hashtagService } from '../../services/hashtagService'
import { useAuth } from '../../context/AuthContext'
import { useFetch } from '../../hooks/useFetch'
import { useDebounce } from '../../hooks/useDebounce'
import {
  PageHeader, Card, CardHeader, Input, Select, Button, Badge, Modal, Toggle,
  ErrorState, EmptyState, TableSkeleton,
} from '../../components/common'
import { platformMeta, formatNumber, formatDateTime, timeAgo } from '../../lib/utils'
import {
  TrendFilters, useTrendQuery, SampleNote, NoLiveData, GrowthBadge, TrendBadge, TREND_META,
} from './components'

const LANG_LABEL = { en: 'English', ta: 'Tamil', si: 'Sinhala' }
const FREQUENCIES = [[15, 'Every 15 min'], [30, 'Every 30 min'], [60, 'Every hour'], [180, 'Every 3 hours'], [360, 'Every 6 hours'], [720, 'Every 12 hours'], [1440, 'Daily']]
const JOB_TONE = { success: 'green', failed: 'red', rate_limited: 'amber', skipped: 'slate', running: 'blue' }

export default function HashtagExplorer() {
  const { user } = useAuth()
  const canSync = ['super_admin', 'admin'].includes(user?.role)
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const dq = useDebounce(q)
  const query = useTrendQuery(params)
  const [monitorOpen, setMonitorOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const hashtags = useFetch(
    () => hashtagService.list({
      ...query, q: dq || undefined, limit: 100,
      category_id: params.get('sector') || undefined,
      language: params.get('lang') || undefined,
      trend: params.get('trend') || undefined,
    }),
    {}, { deps: [params.toString(), dq] },
  )
  const seeds = useFetch(() => hashtagService.seeds(query), {}, { deps: [params.toString()] })
  const sectorsMeta = useFetch(() => hashtagService.sectors(), {})
  const mon = useFetch(() => hashtagService.monitoring(), {})
  const jobs = useFetch(() => hashtagService.jobs({ limit: 5 }), {})
  const logs = useFetch(() => hashtagService.logs({ limit: 5 }), {})

  const items = hashtags.data?.hashtags || []
  const categories = sectorsMeta.data?.categories || []
  const seedItems = seeds.data?.seeds || []
  const m = mon.data
  const jobItems = jobs.data?.jobs || []
  const logItems = logs.data?.logs || []

  const update = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setParams(next, { replace: true })
  }
  const enableDemo = () => update('demo', '1')

  const reloadAll = () => {
    hashtags.reload(); seeds.reload(); sectorsMeta.reload(); mon.reload(); jobs.reload(); logs.reload()
  }

  const runSync = async () => {
    setSyncing(true)
    try {
      const res = await hashtagService.sync()
      const s = res?.data ?? res
      const failed = (s?.jobs || []).filter((j) => j.status === 'failed' || j.status === 'rate_limited')
      if (s?.skipped) toast.error(s.skipped)
      else if (failed.length) toast.error(`${s.posts_new || 0} new, ${s.posts_updated || 0} updated · ${failed.length} platform issue(s): ${failed[0].message}`)
      else toast.success(`Detection pass complete — ${s?.posts_new || 0} new, ${s?.posts_updated || 0} updated`)
      reloadAll()
    } catch (e) { toast.error(e.message) }
    finally { setSyncing(false) }
  }

  return (
    <div>
      <PageHeader
        title="Hashtag Explorer"
        subtitle="Hashtags extracted from real public posts collected through official platform APIs. Click one to see the actual posts and their original links."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={Settings2} onClick={() => setMonitorOpen(true)}>Monitoring</Button>
            {canSync && <Button icon={RefreshCw} loading={syncing} onClick={runSync}>Run detection</Button>}
          </div>
        }
      />

      <Card className="mb-5 p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="flex items-center gap-2 text-[13px] font-bold text-ink-1">
            <Radio className="h-4 w-4 text-primary" />
            Scheduled collection
            {m ? <Badge tone={m.enabled ? 'green' : 'slate'}>{m.enabled ? 'ON' : 'STOPPED'}</Badge> : <Badge tone="slate">…</Badge>}
          </span>
          <span className="flex items-center gap-1.5 text-[12px] text-ink-2">
            <Clock className="h-3.5 w-3.5" /> Last successful sync
            <span className="font-semibold text-ink-1">{formatDateTime(m?.last_success_at || jobs.data?.last_success_at) || 'never'}</span>
          </span>
          <span className="text-[12px] text-ink-2">Next run <span className="font-semibold text-ink-1">{m?.next_run_at ? formatDateTime(m.next_run_at) : '—'}</span></span>
          <span className="text-[12px] text-ink-2">Frequency <span className="font-semibold text-ink-1">{m ? `${m.frequency_minutes} min` : '—'}</span></span>
          <Badge tone="amber" className="ml-auto"><FlaskConical className="h-3 w-3" />Scheduled collection — not real-time</Badge>
        </div>
      </Card>

      <TrendFilters params={params} setParams={setParams} />

      <Card className="mb-5 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter hashtags…" className="pl-9" />
          </div>
          <Select value={params.get('sector') || ''} onChange={(e) => update('sector', e.target.value)} className="w-48">
            <option value="">All sectors</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
          </Select>
          <Select value={params.get('lang') || ''} onChange={(e) => update('lang', e.target.value)} className="w-40">
            <option value="">All languages</option>
            {Object.entries(LANG_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Select value={params.get('trend') || ''} onChange={(e) => update('trend', e.target.value)} className="w-48">
            <option value="">All classifications</option>
            {Object.entries(TREND_META).map(([v, meta]) => <option key={v} value={v}>{meta.label}</option>)}
          </Select>
        </div>
        {hashtags.data?.trend_window && <p className="mt-3 text-[11px] leading-relaxed text-ink-2">{hashtags.data.trend_window}</p>}
      </Card>

      {hashtags.loading ? <Card><TableSkeleton rows={8} cols={6} /></Card>
        : hashtags.error ? <Card><ErrorState message={hashtags.error.message} onRetry={hashtags.reload} /></Card>
        : (
          <>
            {(hashtags.data?.sample_size || 0) === 0 && <NoLiveData onEnableDemo={query.include_demo ? undefined : enableDemo} />}
            <Card className="mb-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
                <p className="flex items-center gap-2 text-[13px] font-bold text-ink-1">
                  <Badge tone="green">REAL COLLECTED</Badge>{items.length} hashtags
                </p>
                <SampleNote sampleSize={hashtags.data?.sample_size} period={hashtags.data?.period} includeDemo={hashtags.data?.include_demo} />
              </div>
              {items.length === 0
                ? <EmptyState icon={Hash} title="No hashtags collected in this period" hint="Once monitoring collects public posts containing hashtags, they are ranked here by usage and growth. Nothing is fabricated." />
                : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1040px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-line text-[10px] font-bold uppercase tracking-wider text-ink-2">
                          <th className="px-5 py-3">#</th>
                          <th className="px-4 py-3">Hashtag</th>
                          <th className="px-4 py-3">Trend</th>
                          <th className="px-4 py-3">Posts</th>
                          <th className="px-4 py-3">Engagement</th>
                          <th className="px-4 py-3">Platforms</th>
                          <th className="px-4 py-3">Language</th>
                          <th className="px-4 py-3">Sectors</th>
                          <th className="px-4 py-3">Growth</th>
                          <th className="px-4 py-3 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((h, i) => (
                          <tr key={h.hashtag} className="border-b border-line/60 transition hover:bg-hover">
                            <td className="px-5 py-3.5 text-[12px] font-bold text-ink-2">{i + 1}</td>
                            <td className="px-4 py-3.5">
                              <Link to={`/trending/hashtags/${encodeURIComponent(h.hashtag)}?${params.toString()}`}
                                className="font-bold text-primary hover:underline">#{h.hashtag}</Link>
                            </td>
                            <td className="px-4 py-3.5"><TrendBadge trend={h.trend} /></td>
                            <td className="px-4 py-3.5 text-[13px] font-bold text-ink-1">{formatNumber(h.posts)}</td>
                            <td className="px-4 py-3.5 text-[13px] text-ink-2">{formatNumber(h.engagement)}</td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap gap-1">
                                {(h.platforms || []).map((p) => {
                                  const M = platformMeta(p)
                                  return <Badge key={p} tone="slate"><M.icon className="h-3 w-3" />{M.label}</Badge>
                                })}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-[12px] font-semibold text-ink-2">{LANG_LABEL[h.language] || h.language}</td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap gap-1">
                                {(h.sectors || []).slice(0, 2).map((s) => (
                                  <Badge key={s.id} tone="navy" className="px-2! text-[11px]!">{s.name_en}{s.matched_via === 'admin' && <Check className="h-3 w-3" />}</Badge>
                                ))}
                                {(h.sectors || []).length === 0 && <span className="text-[11px] text-ink-2">—</span>}
                              </div>
                            </td>
                            <td className="px-4 py-3.5"><GrowthBadge pct={h.growth_pct} isNew={h.is_new} /></td>
                            <td className="px-4 py-3.5 text-right">
                              <Link to={`/trending/hashtags/${encodeURIComponent(h.hashtag)}?${params.toString()}`}
                                className="inline-flex items-center gap-1 text-[12px] font-bold text-ink-1 hover:text-primary">
                                View posts <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            </Card>
          </>
        )}

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Seed monitoring hashtags" subtitle="Administrator-provided terms — kept separate from real trends" />
          <div className="p-5">
            {seedItems.length === 0
              ? <EmptyState icon={Sprout} title="No seed hashtags configured" hint="Add monitoring terms under Keywords & Hashtags. They only become trends when real collected posts use them." />
              : (
                <div className="flex flex-wrap gap-2">
                  {seedItems.map((s) => (
                    <Link key={`${s.category_id}-${s.hashtag}`} to={`/trending/hashtags/${encodeURIComponent(String(s.hashtag).replace(/^#/, '').toLowerCase())}?${params.toString()}`}>
                      <Badge tone={s.observed ? 'green' : 'slate'}>
                        <Hash className="h-3 w-3" />{String(s.hashtag).replace(/^#/, '')}
                        {s.observed ? ` · ${formatNumber(s.posts)} posts` : ' · not observed yet'}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            <p className="mt-3 text-[11px] leading-relaxed text-ink-2">{seeds.data?.note}</p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Generated suggestions" subtitle="Algorithmic hashtag ideas — never labelled as real trends" />
          <div className="p-5">
            <p className="text-[13px] leading-relaxed text-ink-2">
              The AI Hashtag Generator builds suggestions from your content using an internal algorithm (no external LLM).
              Generated tags are marked <Badge tone="blue">GENERATED</Badge> and only show a trend status when real collected data supports it.
            </p>
            <Link to="/trending/generator" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-primary/90">
              <Wand2 className="h-4 w-4" /> Open Hashtag Generator <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recent detection runs" subtitle="Scheduled and manual passes — status, counts and messages" action={<History className="h-4 w-4 text-ink-2" />} />
          <div className="p-5">
            {jobItems.length === 0
              ? <EmptyState icon={History} title="No detection runs yet" hint="Run a detection pass or enable scheduled monitoring to collect real posts." />
              : (
                <ul className="space-y-2.5">
                  {jobItems.map((j) => (
                    <li key={j.id} className="rounded-xl border border-line px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={JOB_TONE[j.status] || 'slate'}>{j.status}</Badge>
                        <span className="text-[12px] font-bold capitalize text-ink-1">{j.platform}</span>
                        <span className="text-[11px] text-ink-2">{formatNumber(j.posts_new)} new · {formatNumber(j.posts_updated)} updated</span>
                        <span className="ml-auto text-[11px] text-ink-2">{timeAgo(j.started_at)}</span>
                      </div>
                      {j.message && <p className="mt-1.5 text-[11px] leading-relaxed text-ink-2">{j.message}</p>}
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </Card>

        <Card>
          <CardHeader title="API sync logs" subtitle="Per-account results, quota and failures" action={<ScrollText className="h-4 w-4 text-ink-2" />} />
          <div className="p-5">
            {logItems.length === 0
              ? <EmptyState icon={ScrollText} title="No sync logs yet" hint="Logs appear once a connected account is synced through its official API." />
              : (
                <ul className="space-y-2.5">
                  {logItems.map((l) => (
                    <li key={l.id} className="rounded-xl border border-line px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={l.status === 'success' ? 'green' : l.status === 'partial' ? 'amber' : 'red'}>{l.status}</Badge>
                        <span className="text-[12px] font-bold capitalize text-ink-1">{l.platform}</span>
                        <span className="text-[11px] text-ink-2">{l.account_name || 'account'} · {formatNumber(l.records_synced)} records</span>
                        {l.rate_limit_remaining !== null && l.rate_limit_remaining !== undefined && <span className="text-[11px] text-ink-2">quota {l.rate_limit_remaining}</span>}
                        <span className="ml-auto text-[11px] text-ink-2">{timeAgo(l.started_at)}</span>
                      </div>
                      {l.error_message && <p className="mt-1.5 text-[11px] leading-relaxed text-red-600">{l.error_message}</p>}
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </Card>
      </div>

      <MonitoringModal open={monitorOpen} onClose={() => setMonitorOpen(false)} mon={m} canEdit={canSync} onSaved={reloadAll} />
    </div>
  )
}

function MonitoringModal({ open, onClose, mon, canEdit, onSaved }) {
  const [frequency, setFrequency] = useState(60)
  const [platforms, setPlatforms] = useState([])
  const [enabled, setEnabled] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open || !mon) return
    setFrequency(mon.frequency_minutes || 60)
    setPlatforms(mon.platforms || [])
    setEnabled(!!mon.enabled)
  }, [open, mon])

  const togglePlatform = (p) => setPlatforms((cur) => cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p])

  const save = async () => {
    setSaving(true)
    try {
      await hashtagService.setMonitoring({ frequency_minutes: Number(frequency), platforms })
      if (enabled !== !!mon?.enabled) await hashtagService.setMonitoring({ action: enabled ? 'start' : 'stop' })
      toast.success('Monitoring configuration saved')
      onSaved()
      onClose()
    } catch (e) { toast.error(e.message) }
    finally { setSaving(false) }
  }

  const supported = mon?.supported_platforms || ['facebook', 'instagram', 'youtube']

  return (
    <Modal open={open} onClose={onClose} title="Hashtag monitoring" subtitle="Scheduled collection through official platform APIs — results are synced, not real-time.">
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
          <div>
            <p className="text-sm font-bold text-ink-1">Scheduled monitoring</p>
            <p className="text-[11px] text-ink-2">Periodically collect public posts from connected accounts</p>
          </div>
          <Toggle checked={enabled} onChange={setEnabled} label={enabled ? 'On' : 'Off'} />
        </div>

        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ink-1">Sync frequency</p>
          <Select value={frequency} onChange={(e) => setFrequency(e.target.value)} disabled={!canEdit}>
            {FREQUENCIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>

        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ink-1">Platforms to monitor</p>
          <div className="space-y-2">
            {supported.map((p) => {
              const M = platformMeta(p)
              const checked = platforms.includes(p)
              return (
                <button key={p} type="button" disabled={!canEdit} onClick={() => togglePlatform(p)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left transition ${checked ? 'border-primary bg-active' : 'border-line bg-white'} disabled:opacity-60`}>
                  <span className={`flex h-5 w-5 items-center justify-center rounded-md border ${checked ? 'border-primary bg-primary text-white' : 'border-line'}`}>
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                  <M.icon className="h-4 w-4 text-ink-1" />
                  <span className="text-sm font-semibold text-ink-1">{M.label}</span>
                </button>
              )
            })}
          </div>
          {mon?.unavailable_platforms?.x && (
            <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-[11px] leading-relaxed text-amber-700">
              <span className="font-bold">X unavailable:</span> {mon.unavailable_platforms.x}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-line bg-background px-4 py-3 text-[11px] leading-relaxed text-ink-2">
          <p>Last run <span className="font-semibold text-ink-1">{mon?.last_run_at ? formatDateTime(mon.last_run_at) : 'never'}</span> · Next run <span className="font-semibold text-ink-1">{mon?.next_run_at ? formatDateTime(mon.next_run_at) : '—'}</span></p>
          <p className="mt-1">Scheduler: <span className="font-mono">{mon?.runner_command}</span></p>
        </div>

        {!canEdit && <p className="text-[12px] text-ink-2">Only administrators can change monitoring configuration.</p>}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Close</Button>
          {canEdit && <Button icon={Settings2} loading={saving} onClick={save}>Save configuration</Button>}
        </div>
      </div>
    </Modal>
  )
}