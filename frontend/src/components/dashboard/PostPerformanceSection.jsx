import { useState } from 'react'
import { ExternalLink, Eye, HelpCircle, Image as ImageIcon, TrendingUp } from 'lucide-react'
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { analyticsService } from '../../services/analyticsService'
import { useFetch } from '../../hooks/useFetch'
import {
  Badge, Button, Card, CardHeader, EmptyState, ErrorState, LoadingState, Modal, Select, chartTooltipStyle,
} from '../common'
import { formatDateTime, formatNumber, platformMeta } from '../../lib/utils'

function MetricHint({ text }) {
  return (
    <span title={text} className="inline-flex cursor-help items-center text-[#60A5FA] hover:text-[#2563EB]">
      <HelpCircle className="h-3.5 w-3.5" />
    </span>
  )
}

const valOrNA = (v, suffix = '') => (v === null || v === undefined ? 'Not Available' : `${formatNumber(v)}${suffix}`)

export default function PostPerformanceSection() {
  const [platform, setPlatform] = useState('')
  const [sort, setSort] = useState('engagement')
  const [activePostId, setActivePostId] = useState(null)

  const { data, loading, error, reload } = useFetch(
    () => analyticsService.topPosts({ range: 'this_year', platform: platform || undefined, sort }),
    {},
    { deps: [platform, sort] },
  )

  const timeline = useFetch(
    () => (activePostId ? analyticsService.postTimeline(activePostId) : Promise.resolve(null)),
    {},
    { immediate: !!activePostId, deps: [activePostId] },
  )

  const posts = data?.items || []
  const tlRows = timeline.data?.timeline || []
  const tlPost = timeline.data?.post

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="How Many People Viewed Your Posts?"
          subtitle="Published post performance with clear definitions for Views, Reach, Impressions & Interactions"
          action={
            <div className="flex flex-wrap gap-2">
              <Select value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-40">
                <option value="">All Platforms</option>
                <option value="facebook">Facebook</option>
                <option value="instagram">Instagram</option>
                <option value="youtube">YouTube</option>
                <option value="tiktok">TikTok</option>
                <option value="linkedin">LinkedIn</option>
              </Select>
              <Select value={sort} onChange={(e) => setSort(e.target.value)} className="w-44">
                <option value="engagement">Sort: Engagement</option>
                <option value="likes">Sort: Likes</option>
                <option value="comments">Sort: Comments</option>
                <option value="reach">Sort: Reach</option>
              </Select>
            </div>
          }
        />

        {/* Clear metric explanations */}
        <div className="grid gap-3 border-b border-[#E5E7EB] bg-[#F8FAFC] px-6 py-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="text-[13px] text-[#6B7280]">
            <p className="font-semibold text-[#111827]">Views</p>
            <p className="mt-0.5">Number of times content was viewed, per platform definition.</p>
          </div>
          <div className="text-[13px] text-[#6B7280]">
            <p className="font-semibold text-[#111827]">How Many Different People Saw Your Post?</p>
            <p className="mt-0.5">Reach = unique accounts that saw the post.</p>
          </div>
          <div className="text-[13px] text-[#6B7280]">
            <p className="font-semibold text-[#111827]">How Many Times Was Your Post Displayed?</p>
            <p className="mt-0.5">Impressions = total times the post was shown.</p>
          </div>
          <div className="text-[13px] text-[#6B7280]">
            <p className="font-semibold text-[#111827]">How Many People Interacted With Your Post?</p>
            <p className="mt-0.5">Engagement = likes, comments, shares, and saves.</p>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading published post performance…" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : posts.length === 0 ? (
          <EmptyState
            title="No Data Available"
            hint="Published posts and their API analytics will appear here once content goes live."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-white">
                  <th className="px-5 py-3.5">Post</th>
                  <th className="px-4 py-3.5">Platform</th>
                  <th className="px-4 py-3.5">Published</th>
                  <th className="px-4 py-3.5 text-right">
                    <span className="inline-flex items-center gap-1">Views <MetricHint text="Total views reported by the platform" /></span>
                  </th>
                  <th className="px-4 py-3.5 text-right">
                    <span className="inline-flex items-center gap-1">People Reached <MetricHint text="How many different people saw your post" /></span>
                  </th>
                  <th className="px-4 py-3.5 text-right">
                    <span className="inline-flex items-center gap-1">Displayed <MetricHint text="How many times your post was displayed (Impressions)" /></span>
                  </th>
                  <th className="px-4 py-3.5 text-right">Likes / Comments / Shares / Saves</th>
                  <th className="px-4 py-3.5 text-right">
                    <span className="inline-flex items-center gap-1">Interacted <MetricHint text="Engagement rate = interactions / reach" /></span>
                  </th>
                  <th className="px-5 py-3.5 text-right">Timeline</th>
                </tr>
              </thead>
              <tbody>
                {posts.map((p) => {
                  const meta = platformMeta(p.platform)
                  const Icon = meta.icon
                  return (
                    <tr key={p.id} className="border-b border-[#E5E7EB]/70 transition hover:bg-[#F8FAFC]">
                      <td className="max-w-[290px] px-5 py-4">
                        <div className="flex items-center gap-3">
                          {p.thumbnail_url ? (
                            <img src={p.thumbnail_url} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                              <ImageIcon className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="line-clamp-2 text-[14px] font-semibold text-[#111827]">{p.description}</p>
                            {p.is_demo && <span className="text-[12px] text-[#6B7280]">Sample Demo Data</span>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#111827]">
                          <span className="flex h-6 w-6 items-center justify-center rounded-md text-white" style={{ background: meta.color }}>
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-[14px] text-[#6B7280]">{formatDateTime(p.published_at)}</td>
                      <td className="px-4 py-4 text-right font-semibold text-[#111827]">{valOrNA(p.video_views)}</td>
                      <td className="px-4 py-4 text-right font-semibold text-[#111827]">{valOrNA(p.reach)}</td>
                      <td className="px-4 py-4 text-right text-[#6B7280]">{valOrNA(p.impressions)}</td>
                      <td className="px-4 py-4 text-right text-[13px] text-[#6B7280]">
                        {formatNumber(p.likes)} · {formatNumber(p.comments)} · {formatNumber(p.shares)} · {p.saves !== null && p.saves !== undefined ? formatNumber(p.saves) : 'N/A'}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <Badge tone="navy">
                          {p.engagement_rate !== null && p.engagement_rate !== undefined ? `${p.engagement_rate}%` : 'Not Available'}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button size="sm" variant="flag" icon={TrendingUp} onClick={() => setActivePostId(p.id)}>
                            Timeline
                          </Button>
                          {p.post_url && (
                            <a href={p.post_url} target="_blank" rel="noreferrer"
                              className="rounded-lg p-2 text-[#6B7280] hover:bg-[#EFF6FF] hover:text-[#2563EB]" title="View original post">
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Post Performance Over Time Modal */}
      <Modal
        open={!!activePostId}
        onClose={() => setActivePostId(null)}
        title="Post Performance Over Time"
        subtitle={tlPost ? `${platformMeta(tlPost.platform).label} · Published ${formatDateTime(tlPost.published_at)}` : 'Tracking growth intervals after publishing'}
        wide
      >
        {timeline.loading ? (
          <LoadingState label="Loading performance timeline…" />
        ) : timeline.error ? (
          <ErrorState message={timeline.error.message} onRetry={timeline.reload} />
        ) : (
          <div className="space-y-5">
            {tlPost && (
              <p className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-[14px] text-[#111827]">
                {tlPost.description}
              </p>
            )}

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={tlRows} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis dataKey="interval" tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} tickFormatter={formatNumber} />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Line type="monotone" dataKey="views" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 4 }} name="Views" connectNulls />
                  <Line type="monotone" dataKey="reach" stroke="#06B6D4" strokeWidth={2.5} dot={{ r: 4 }} name="People Reached" connectNulls />
                  <Line type="monotone" dataKey="engagement" stroke="#60A5FA" strokeWidth={2.5} dot={{ r: 4 }} name="Interactions" connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC]">
                    <th className="px-4 py-2.5">Time After Publishing</th>
                    <th className="px-4 py-2.5 text-right">Views</th>
                    <th className="px-4 py-2.5 text-right">People Reached</th>
                    <th className="px-4 py-2.5 text-right">Interactions</th>
                  </tr>
                </thead>
                <tbody>
                  {tlRows.map((row) => (
                    <tr key={row.interval} className="border-b border-[#E5E7EB]/60 last:border-0">
                      <td className="px-4 py-2.5 font-semibold text-[#111827]">{row.label}</td>
                      <td className="px-4 py-2.5 text-right text-[#111827]">{valOrNA(row.views)}</td>
                      <td className="px-4 py-2.5 text-right text-[#6B7280]">{valOrNA(row.reach)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[#2563EB]">{valOrNA(row.engagement)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
