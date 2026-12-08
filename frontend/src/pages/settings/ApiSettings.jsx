import { motion } from 'framer-motion'
import { Facebook, Instagram, Youtube, Music2, Linkedin, ShieldCheck, KeyRound, Clock, Webhook } from 'lucide-react'
import { socialAccountService } from '../../services/socialAccountService'
import { monitoringService } from '../../services/monitoringService'
import { useFetch } from '../../hooks/useFetch'
import { PageHeader, Card, CardHeader, Badge, Button, LoadingState, ErrorState, EmptyState } from '../../components/common'
import { formatDateTime } from '../../lib/utils'
import { ALL_PLATFORMS, PLATFORM_LIMITS } from '../../constants/platforms'
import { Link } from 'react-router-dom'

const ICONS = { facebook: Facebook, instagram: Instagram, youtube: Youtube, tiktok: Music2, linkedin: Linkedin }

export default function ApiSettings() {
  const accounts = useFetch(() => socialAccountService.list({}))
  const sync = useFetch(() => monitoringService.syncStatus())

  const items = accounts.data?.items || []
  const loading = accounts.loading || sync.loading
  const error = accounts.error || sync.error

  // Status per platform derived from connected accounts + sync capability
  const statusByPlatform = {}
  for (const p of ALL_PLATFORMS) {
    const accs = items.filter((a) => a.platform === p)
    statusByPlatform[p] = {
      connected: accs.filter((a) => a.status === 'connected').length,
      total: accs.length,
      lastSync: accs.map((a) => a.last_synced_at).filter(Boolean).sort().pop() || null,
      canSync: !!sync.data?.platforms?.[p]?.sync,
      note: sync.data?.platforms?.[p]?.note,
    }
  }

  return (
    <div>
      <PageHeader title="Platform API Settings" subtitle="Connection status and API capabilities — tokens are never displayed" />

      {loading ? <Card><LoadingState /></Card>
        : error ? <Card><ErrorState message={error.message} onRetry={() => { accounts.reload(); sync.reload() }} /></Card>
        : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ALL_PLATFORMS.map((p, i) => {
              const meta = PLATFORM_LIMITS[p]
              const s = statusByPlatform[p]
              const Icon = ICONS[p]
              return (
                <motion.div key={p} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                  <Card className="p-5">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-surface">
                          <Icon className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="font-bold text-ink-1">{meta.label}</p>
                          <p className="text-[11px] text-ink-2">{s.total} account{s.total === 1 ? '' : 's'}</p>
                        </div>
                      </div>
                      <Badge tone={s.connected ? 'green' : 'slate'}>{s.connected ? 'Connected' : 'Not connected'}</Badge>
                    </div>

                    <div className="mt-4 space-y-2 text-xs">
                      <div className="flex items-center gap-2 text-ink-2">
                        <KeyRound className="h-3.5 w-3.5 text-primary" />
                        API credentials <Badge tone={s.connected ? 'green' : 'amber'} className="ml-auto">{s.connected ? 'Configured' : 'Required'}</Badge>
                      </div>
                      <div className="flex items-center gap-2 text-ink-2">
                        <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                        OAuth permission <Badge tone="navy" className="ml-auto">{meta.api}</Badge>
                      </div>
                      <div className="flex items-center gap-2 text-ink-2">
                        <Clock className="h-3.5 w-3.5 text-primary" />
                        Last sync <span className="ml-auto font-semibold text-ink-1">{s.lastSync ? formatDateTime(s.lastSync) : 'Never'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-ink-2">
                        <Webhook className="h-3.5 w-3.5 text-primary" />
                        Monitoring sync <Badge tone={s.canSync ? 'green' : 'slate'} className="ml-auto">{s.canSync ? 'Supported' : 'Not available'}</Badge>
                      </div>
                    </div>

                    {s.note && <p className="mt-3 rounded-lg bg-background px-3 py-2 text-[10px] leading-relaxed text-ink-2">{s.note}</p>}

                    <Link to="/social-accounts" className="mt-4 block">
                      <Button variant="outline" size="sm" className="w-full">Manage accounts</Button>
                    </Link>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        )}

      <Card className="mt-6 p-5">
        <CardHeader title="Security note" subtitle="How credentials are handled" />
        <ul className="list-disc space-y-1.5 pl-5 text-xs text-ink-2">
          <li>Access tokens are stored encrypted (AES-256-GCM) server-side and are never sent to the browser.</li>
          <li>Only authorized public content accessible through official platform APIs is collected.</li>
          <li>Monitoring coverage depends on each platform's API permissions — see per-platform notes above.</li>
          <li>Token refresh and sync status are tracked in the database; expired tokens surface as sync errors.</li>
        </ul>
      </Card>
    </div>
  )
}
