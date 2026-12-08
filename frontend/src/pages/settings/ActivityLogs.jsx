import { useState } from 'react'
import { Search } from 'lucide-react'
import { settingsService } from '../../services/settingsService'
import { useFetch } from '../../hooks/useFetch'
import { PageHeader, Card, Input, Select, Badge, LoadingState, ErrorState, EmptyState, Pagination } from '../../components/common'
import { formatDateTime } from '../../lib/utils'
import { useDebounce } from '../../hooks/useDebounce'

const ACTION_TONE = {
  login: 'green', logout: 'slate', create: 'navy', update: 'blue', delete: 'red',
  approve: 'green', reject: 'red', sync: 'amber', publish: 'green',
}

export default function ActivityLogs() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [action, setAction] = useState('')
  const debouncedSearch = useDebounce(search, 400)

  const { data, loading, error, reload } = useFetch(
    () => settingsService.activity({ page, limit: 20, search: debouncedSearch || undefined, action: action || undefined }),
    {}, { deps: [page, debouncedSearch, action] },
  )

  const actions = [...new Set((data?.items || []).map((l) => l.action))]

  return (
    <div>
      <PageHeader title="Activity Logs" subtitle="Audit trail of admin and system actions" />

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" />
            <Input className="pl-9" placeholder="Search admin, action or details…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
          </div>
          <Select value={action} onChange={(e) => { setAction(e.target.value); setPage(1) }} className="w-44">
            <option value="">All actions</option>
            {actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
        </div>

        {loading ? <LoadingState />
          : error ? <ErrorState message={error.message} onRetry={reload} />
          : (data?.items || []).length === 0 ? <EmptyState title="No activity" hint="Admin actions will be logged here." />
          : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-[15px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[13px] font-semibold uppercase tracking-wide text-[#6B7280]">
                    <th className="px-5 py-3.5">Admin</th>
                    <th className="px-4 py-3.5">Action</th>
                    <th className="px-4 py-3.5">Details</th>
                    <th className="px-4 py-3.5">IP</th>
                    <th className="px-4 py-3.5 text-right">When</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((l) => (
                    <tr key={l.id} className="border-b border-[#E5E7EB]/70 transition hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3.5 font-semibold text-[#111827]">{l.admin_name || 'System'}</td>
                      <td className="px-4 py-3.5"><Badge tone={ACTION_TONE[l.action] || 'slate'} className="capitalize">{l.action}</Badge></td>
                      <td className="max-w-[340px] truncate px-4 py-3.5 text-[14px] text-[#6B7280]">{l.description || '—'}</td>
                      <td className="px-4 py-3.5 text-[14px] text-[#6B7280]">{l.ip_address || '—'}</td>
                      <td className="px-4 py-3.5 text-right text-[14px] text-[#6B7280]">{formatDateTime(l.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        <Pagination page={data?.page || page} limit={data?.limit || 20} total={data?.total || 0} onChange={setPage} />
      </Card>
    </div>
  )
}
