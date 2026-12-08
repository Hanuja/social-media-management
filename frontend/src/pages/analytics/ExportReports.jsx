import { useState } from 'react'
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import toast from 'react-hot-toast'
import { dashboardService } from '../../services/dashboardService'
import { postService } from '../../services/postService'
import { monitoringService } from '../../services/monitoringService'
import { analyticsService, exportCsv } from '../../services/analyticsService'
import { useFetch } from '../../hooks/useFetch'
import {
  Badge, Button, Card, CardHeader, Field, LoadingState, PageHeader, Select, StatCard,
} from '../../components/common'
import { formatNumber, platformMeta } from '../../lib/utils'

const DATASETS = [
  { key: 'detected', label: 'Detected Public Posts', desc: 'Monitoring feed with sentiment & engagement' },
  { key: 'posts', label: 'Content Posts', desc: 'Owned posts with status pipeline' },
  { key: 'published', label: 'Published Posts', desc: 'Live posts with platform metrics' },
  { key: 'schedule', label: 'Scheduled Posts', desc: 'Upcoming publishing queue' },
  { key: 'analytics', label: 'Analytics Summary', desc: 'Platform engagement aggregates' },
]

export default function ExportReports() {
  const [reportType, setReportType] = useState('weekly')
  const [reportPlatform, setReportPlatform] = useState('')
  const [dataset, setDataset] = useState('detected')
  const [days, setDays] = useState(30)
  const [exporting, setExporting] = useState(false)

  const report = useFetch(
    () => analyticsService.reports({ type: reportType, platform: reportPlatform || undefined }),
    {},
    { deps: [reportType, reportPlatform] },
  )

  const detected = useFetch(() => monitoringService.detectedPosts({ limit: 100 }), {}, { immediate: dataset === 'detected' })
  const posts = useFetch(() => postService.list({ limit: 100 }), {}, { immediate: dataset === 'posts' })
  const published = useFetch(() => postService.published({ limit: 100 }), {}, { immediate: dataset === 'published' })
  const schedule = useFetch(() => postService.schedule({}), {}, { immediate: dataset === 'schedule' })
  const analytics = useFetch(() => dashboardService.analytics({ days }), {}, { immediate: dataset === 'analytics', deps: [days] })

  const active = { detected, posts, published, schedule, analytics }[dataset]
  const rows = active?.data?.items || active?.data?.data?.items || []
  const total = active?.data?.total ?? rows.length
  const preview = rows.slice(0, 8)

  const exportPeriodCsv = () => {
    const comp = report.data?.comparison || []
    if (!comp.length) { toast.error('No report rows available'); return }
    exportCsv(`${reportType}-report-${new Date().toISOString().slice(0, 10)}.csv`, comp)
    toast.success('Excel / CSV report downloaded')
  }

  const exportPdf = () => {
    window.print()
  }

  const doExport = async () => {
    setExporting(true)
    try {
      let data = rows
      if (dataset === 'analytics') {
        data = [
          ...(active.data?.engagement_by_platform || []).map((p) => ({ type: 'engagement_by_platform', ...p })),
          ...(active.data?.daily_posts || []).map((p) => ({ type: 'daily_posts', ...p })),
          ...(active.data?.sentiment_trend || []).map((p) => ({ type: 'sentiment_trend', ...p })),
        ]
      }
      if (!data.length) { toast.error('No data to export for this dataset'); return }
      exportCsv(`${dataset}-report-${new Date().toISOString().slice(0, 10)}.csv`, data)
      toast.success('Report downloaded')
    } finally {
      setExporting(false)
    }
  }

  const summary = report.data?.summary || {}
  const bestPlatform = report.data?.best_platform
  const bestPost = report.data?.best_post

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily, Weekly & Monthly Reports"
        subtitle="Easy-to-understand social media performance reports (Asia/Colombo) with Excel/CSV and PDF export"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={Printer} onClick={exportPdf}>Export PDF</Button>
            <Button icon={FileSpreadsheet} onClick={exportPeriodCsv}>Export Excel (CSV)</Button>
          </div>
        }
      />

      {/* Period Report Controls */}
      <Card>
        <CardHeader
          title="Performance Summary Report"
          subtitle={report.data?.period?.label || 'Select Daily, Weekly or Monthly view'}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {['daily', 'weekly', 'monthly'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setReportType(t)}
                  className={`rounded-xl px-3.5 py-2 text-[14px] font-semibold capitalize transition ${
                    reportType === t ? 'bg-[#2563EB] text-white' : 'bg-[#F8FAFC] text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {t}
                </button>
              ))}
              <Select value={reportPlatform} onChange={(e) => setReportPlatform(e.target.value)} className="w-40">
                <option value="">All Platforms</option>
                <option value="facebook">Facebook</option>
                <option value="instagram">Instagram</option>
                <option value="youtube">YouTube</option>
                <option value="tiktok">TikTok</option>
                <option value="linkedin">LinkedIn</option>
              </Select>
            </div>
          }
        />

        <div className="space-y-6 p-6">
          {report.loading ? (
            <LoadingState label="Generating report…" />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard icon={FileText} label="Posts Published" value={formatNumber(summary.posts_published ?? 0)} tone="navy" />
                <StatCard icon={FileSpreadsheet} label="Total Views" value={formatNumber(summary.views ?? 0)} tone="blue" />
                <StatCard icon={Download} label="Total Interactions" value={formatNumber(summary.engagement ?? 0)} tone="green" />
                <StatCard icon={FileText} label="Engagement Rate" value={`${summary.engagement_rate ?? 0}%`} tone="flag" />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-5">
                  <p className="text-[14px] font-semibold text-[#6B7280]">Best Performing Platform</p>
                  <p className="mt-1.5 text-[20px] font-bold text-[#111827]">
                    {bestPlatform ? platformMeta(bestPlatform.platform).label : 'No Data Available'}
                  </p>
                  {bestPlatform && (
                    <p className="mt-1 text-[14px] text-[#6B7280]">
                      Engagement rate: {bestPlatform.engagement_rate ?? 'N/A'}% · Followers: {formatNumber(bestPlatform.followers)}
                    </p>
                  )}
                </div>
                <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-5">
                  <p className="text-[14px] font-semibold text-[#6B7280]">Best Performing Post</p>
                  <p className="mt-1.5 line-clamp-2 text-[16px] font-semibold text-[#111827]">
                    {bestPost ? bestPost.description : 'No published posts in this period'}
                  </p>
                  {bestPost && (
                    <p className="mt-1 text-[14px] text-[#2563EB]">
                      {platformMeta(bestPost.platform).label} · {formatNumber(bestPost.likes)} likes · {bestPost.engagement_rate}% ER
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </Card>

      {/* Dataset CSV Export */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <CardHeader title="Raw Dataset Export" subtitle="Download granular records as CSV" className="-mx-5 -mt-5 mb-4" />
          <div className="space-y-2.5">
            {DATASETS.map((d) => (
              <button key={d.key} onClick={() => setDataset(d.key)}
                className={`w-full rounded-xl border p-3.5 text-left transition ${dataset === d.key ? 'border-[#2563EB] bg-[#EFF6FF]' : 'border-[#E5E7EB] hover:bg-[#F8FAFC]'}`}>
                <p className="text-[15px] font-semibold text-[#111827]">{d.label}</p>
                <p className="mt-0.5 text-[13px] text-[#6B7280]">{d.desc}</p>
              </button>
            ))}
          </div>

          {dataset === 'analytics' && (
            <div className="mt-4">
              <Field label="Window">
                <Select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                  <option value={7}>Last 7 days</option>
                  <option value={30}>Last 30 days</option>
                  <option value={60}>Last 60 days</option>
                </Select>
              </Field>
            </div>
          )}

          <Button className="mt-5 w-full" icon={Download} loading={exporting} onClick={doExport}>
            Download CSV
          </Button>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title={`Preview — ${DATASETS.find((d) => d.key === dataset)?.label}`}
            subtitle={dataset === 'analytics' ? 'Summary aggregates' : `${formatNumber(total)} records available (showing up to 8)`}
            action={<Badge tone="navy"><FileSpreadsheet className="h-3.5 w-3.5" /> CSV</Badge>}
          />
          <div className="p-5">
            {active.loading ? (
              <p className="py-12 text-center text-[15px] text-[#6B7280]">Loading dataset…</p>
            ) : dataset === 'analytics' ? (
              <pre className="max-h-96 overflow-auto rounded-xl bg-[#F8FAFC] p-4 text-[13px] text-[#111827]">
                {JSON.stringify(active.data, null, 2)}
              </pre>
            ) : preview.length === 0 ? (
              <p className="py-12 text-center text-[15px] text-[#6B7280]">No records in this dataset.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-[#E5E7EB]">
                      {Object.keys(preview[0]).slice(0, 5).map((k) => (
                        <th key={k} className="px-3 py-2.5">{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((r, i) => (
                      <tr key={i} className="border-b border-[#E5E7EB]/60">
                        {Object.keys(preview[0]).slice(0, 5).map((k) => (
                          <td key={k} className="max-w-[180px] truncate px-3 py-2.5 text-[#6B7280]">
                            {String(r[k] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
