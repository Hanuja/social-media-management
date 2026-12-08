import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { dashboardService } from '../../services/dashboardService'
import { socialAccountService } from '../../services/socialAccountService'
import { useFetch } from '../../hooks/useFetch'
import { Card, CardHeader, Badge, LoadingState, ErrorState, EmptyState } from '../common'
import { platformMeta, formatNumber, timeAgo } from '../../lib/utils'

export default function PlatformOverview() {
  const { data, loading, error, reload } = useFetch(() => dashboardService.platforms())
  const [busyId, setBusyId] = useState(null)

  const platforms = data?.platforms || []
  const accounts = data?.accounts || []
  const totals = data?.totals || {}

  const sync = async (id) => {
    setBusyId(id)
    try {
      await socialAccountService.sync(id)
      toast.success('Sync recorded')
      reload()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <Card><LoadingState label="Loading platforms…" /></Card>
  if (error) return <Card><ErrorState message={error.message} onRetry={reload} /></Card>

  return (
    <Card>
      <CardHeader
        title="Platform Overview"
        subtitle={`${totals.connected ?? 0} connected · ${formatNumber(totals.followers ?? 0)} total followers`}
        action={<Link to="/accounts" className="flex items-center gap-1.5 text-[14px] font-semibold text-[#2563EB] hover:underline">Manage <ArrowRight className="h-4 w-4" /></Link>}
      />
      <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
        {platforms.length === 0 && <EmptyState title="No platforms connected" hint="Connect social accounts to start monitoring." />}
        {platforms.map((p, i) => {
          const meta = platformMeta(p.platform)
          const Icon = meta.icon
          const pAccounts = accounts.filter((a) => a.platform === p.platform)
          return (
            <motion.div
              key={p.platform}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-4 transition hover:border-[#60A5FA] hover:shadow-[var(--shadow-card)]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: meta.color }}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold text-[#111827]">{meta.label}</p>
                  <p className="text-[13px] text-[#6B7280]">{p.accounts} account{p.accounts === 1 ? '' : 's'} · {formatNumber(p.followers)} followers</p>
                </div>
                <Badge tone={p.accounts > 0 ? 'green' : 'slate'}>
                  {p.accounts > 0 ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                  {p.accounts > 0 ? 'Active' : 'None'}
                </Badge>
              </div>

              <div className="mt-3.5 space-y-2">
                {pAccounts.slice(0, 2).map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-[#111827]">{a.account_name}</p>
                      <p className="truncate text-[13px] text-[#6B7280]">{a.handle} · synced {timeAgo(a.last_synced_at)}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={a.status === 'connected' ? 'green' : a.status === 'error' ? 'red' : 'amber'}>{a.status}</Badge>
                      {a.status === 'connected' && (
                        <button onClick={() => sync(a.id)} disabled={busyId === a.id}
                          className="rounded-lg p-1.5 text-[#6B7280] hover:bg-white hover:text-[#2563EB] disabled:opacity-50"
                          title="Sync now">
                          <RefreshCw className={`h-4 w-4 ${busyId === a.id ? 'animate-spin' : ''}`} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {pAccounts.length === 0 && (
                  <p className="rounded-xl border border-dashed border-[#E5E7EB] px-3 py-2.5 text-center text-[13px] text-[#6B7280]">
                    No accounts connected
                  </p>
                )}
              </div>

              {p.capabilities && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone="navy">{p.capabilities.public_monitoring} monitoring</Badge>
                  {(p.capabilities.scopes || []).slice(0, 2).map((s) => (
                    <Badge key={s} tone="slate" className="font-mono">{s}</Badge>
                  ))}
                </div>
              )}
            </motion.div>
          )
        })}
      </div>
    </Card>
  )
}
