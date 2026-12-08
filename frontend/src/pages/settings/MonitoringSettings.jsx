import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Save, Clock, History, Check } from 'lucide-react'
import { hashtagService } from '../../services/hashtagService'
import { settingsService } from '../../services/settingsService'
import { useAuth } from '../../context/AuthContext'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, CardHeader, Button, Toggle, Select, Badge,
  LoadingState, ErrorState, EmptyState,
} from '../../components/common'
import { platformMeta, formatDateTime, timeAgo, formatNumber } from '../../lib/utils'

const FREQUENCIES = [[15, 'Every 15 min'], [30, 'Every 30 min'], [60, 'Every hour'], [180, 'Every 3 hours'], [360, 'Every 6 hours'], [720, 'Every 12 hours'], [1440, 'Daily']]
const JOB_TONE = { success: 'green', failed: 'red', rate_limited: 'amber', skipped: 'slate', running: 'blue' }
const NOTIFY = [
  ['notify_new_posts', 'New public mentions', 'Alert when monitored content is detected'],
  ['notify_sentiment_alerts', 'Sentiment alerts', 'Alert on negative sentiment spikes'],
  ['notify_approvals', 'Approval requests', 'Alert when posts need review'],
  ['notify_api_errors', 'API errors', 'Alert when a platform sync fails'],
]

export default function MonitoringSettings() {
  const { user } = useAuth()
  const canEdit = ['super_admin', 'admin'].includes(user?.role)
  const mon = useFetch(() => hashtagService.monitoring(), {})
  const settings = useFetch(() => settingsService.get(), {})
  const jobs = useFetch(() => hashtagService.jobs({ limit: 6 }), {})

  const [enabled, setEnabled] = useState(true)
  const [frequency, setFrequency] = useState(60)
  const [platforms, setPlatforms] = useState([])
  const [notify, setNotify] = useState({})
  const [savingSync, setSavingSync] = useState(false)
  const [savingNotify, setSavingNotify] = useState(false)

  useEffect(() => {
    if (!mon.data) return
    setEnabled(!!mon.data.enabled)
    setFrequency(mon.data.frequency_minutes || 60)
    setPlatforms(mon.data.platforms || [])
  }, [mon.data])

  useEffect(() => {
    if (!settings.data) return
    const s = settings.data
    setNotify({
      notify_new_posts: s.notify_new_posts !== 'false',
      notify_sentiment_alerts: s.notify_sentiment_alerts !== 'false',
      notify_approvals: s.notify_approvals !== 'false',
      notify_api_errors: s.notify_api_errors !== 'false',
    })
  }, [settings.data])

  const m = mon.data
  const supported = m?.supported_platforms || ['facebook', 'instagram', 'youtube']
  const togglePlatform = (p) => setPlatforms((cur) => cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p])

  const saveSync = async () => {
    setSavingSync(true)
    try {
      await hashtagService.setMonitoring({ frequency_minutes: Number(frequency), platforms })
      if (enabled !== !!m?.enabled) await hashtagService.setMonitoring({ action: enabled ? 'start' : 'stop' })
      toast.success('Monitoring configuration saved')
      mon.reload(); jobs.reload()
    } catch (e) { toast.error(e.message) }
    finally { setSavingSync(false) }
  }
  const saveNotify = async () => {
    setSavingNotify(true)
    try {
      await settingsService.update(notify)
      toast.success('Notification settings saved')
      settings.reload()
    } catch (e) { toast.error(e.message) }
    finally { setSavingNotify(false) }
  }

  const loading = mon.loading || settings.loading
  const error = mon.error || settings.error
  const jobItems = jobs.data?.jobs || []

  return (
    <div>
      <PageHeader title="Monitoring Settings" subtitle="Scheduled hashtag collection, platform capability and alerts" />

      {loading ? <Card><LoadingState /></Card>
        : error ? <Card><ErrorState message={error.message} onRetry={() => { mon.reload(); settings.reload() }} /></Card>
        : (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="p-6">
                <CardHeader title="Sync behaviour" subtitle="How scheduled collection runs" />
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
                    <div>
                      <p className="text-sm font-bold text-ink-1">Scheduled monitoring</p>
                      <p className="text-[11px] text-ink-2">Periodically collect public posts from connected accounts</p>
                    </div>
                    <Toggle checked={enabled} onChange={setEnabled} label={enabled ? 'On' : 'Off'} />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
                    <div>
                      <p className="text-sm font-bold text-ink-1">Sync frequency</p>
                      <p className="text-[11px] text-ink-2">Minutes between monitoring runs</p>
                    </div>
                    <Select value={frequency} onChange={(e) => setFrequency(e.target.value)} disabled={!canEdit} className="w-40!">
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
                  </div>
                  <div className="rounded-xl border border-line bg-background px-4 py-3 text-[11px] text-ink-2">
                    <p className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />Last run <span className="font-semibold text-ink-1">{m?.last_run_at ? formatDateTime(m.last_run_at) : 'never'}</span> · Next <span className="font-semibold text-ink-1">{m?.next_run_at ? formatDateTime(m.next_run_at) : '—'}</span></p>
                    <p className="mt-1">Scheduler: <span className="font-mono">{m?.runner_command}</span></p>
                  </div>
                  {!canEdit && <p className="text-[12px] text-ink-2">Only administrators can change monitoring configuration.</p>}
                  {canEdit && <div className="flex justify-end"><Button icon={Save} loading={savingSync} onClick={saveSync}>Save sync settings</Button></div>}
                </div>
              </Card>

              <div className="space-y-6">
                <Card className="p-6">
                  <CardHeader title="Notifications" subtitle="Alerts sent to administrators" />
                  <div className="space-y-3">
                    {NOTIFY.map(([key, label, desc]) => (
                      <div key={key} className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
                        <div><p className="text-sm font-bold text-ink-1">{label}</p><p className="text-[11px] text-ink-2">{desc}</p></div>
                        <Toggle checked={!!notify[key]} onChange={(v) => setNotify((cur) => ({ ...cur, [key]: v }))} />
                      </div>
                    ))}
                  </div>
                  {canEdit && <div className="mt-4 flex justify-end"><Button icon={Save} loading={savingNotify} onClick={saveNotify}>Save notifications</Button></div>}
                </Card>

                <Card className="p-6">
                  <CardHeader title="Platform capability" subtitle="What the backend can actually sync" />
                  <div className="space-y-2.5">
                    {supported.map((p) => {
                      const M = platformMeta(p)
                      return (
                        <div key={p} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
                          <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                          <M.icon className="h-4 w-4 text-ink-1" />
                          <div className="flex-1"><p className="text-sm font-bold text-ink-1">{M.label}</p><p className="text-[10px] text-ink-2">Official API sync for connected accounts</p></div>
                          <Badge tone="green">SYNC</Badge>
                        </div>
                      )
                    })}
                    {m?.unavailable_platforms?.x && (
                      <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
                        <span className="h-2.5 w-2.5 rounded-full bg-line" />
                        <div className="flex-1"><p className="text-sm font-bold text-ink-1">X</p><p className="text-[10px] text-ink-2">{m.unavailable_platforms.x}</p></div>
                        <Badge tone="slate">UNAVAILABLE</Badge>
                      </div>
                    )}
                  </div>
                </Card>
              </div>
            </div>

            <Card>
              <CardHeader title="Recent detection runs" subtitle="Scheduled and manual passes" action={<History className="h-4 w-4 text-ink-2" />} />
              <div className="p-5">
                {jobItems.length === 0
                  ? <EmptyState icon={History} title="No detection runs yet" hint="Enable scheduled monitoring or run a detection pass from the Hashtag Explorer." />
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
          </div>
        )}
    </div>
  )
}
