import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock, Clock, Info, Sparkles } from 'lucide-react'
import {
  BarChart, Bar, Cell, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { analyticsService } from '../../services/analyticsService'
import { useFetch } from '../../hooks/useFetch'
import {
  Badge, Button, Card, CardHeader, EmptyState, ErrorState, LoadingState, chartTooltipStyle,
} from '../common'
import { platformMeta } from '../../lib/utils'

const PLATFORMS = ['', 'facebook', 'instagram', 'youtube', 'tiktok', 'linkedin']

const LEVEL_STYLES = {
  'Very High': { bar: '#2563EB', tone: 'navy', desc: 'Strong audience activity' },
  'High':      { bar: '#60A5FA', tone: 'blue', desc: 'Good audience activity' },
  'Moderate':  { bar: '#06B6D4', tone: 'flag', desc: 'Average audience activity' },
  'Low':       { bar: '#CBD5E1', tone: 'slate', desc: 'Fewer active followers' },
  'No Data':   { bar: '#E5E7EB', tone: 'slate', desc: 'Insights unavailable' },
}

export default function AudienceActivitySection() {
  const navigate = useNavigate()
  const [platform, setPlatform] = useState('')
  const { data, loading, error, reload } = useFetch(
    () => analyticsService.activeTimes({ platform: platform || undefined }),
    {},
    { deps: [platform] },
  )

  const hourly = (data?.hourly || []).map((h) => ({
    ...h,
    score: h.active_score ?? 0,
  }))
  const recommendations = data?.recommendations || []
  const hasAnyHourly = hourly.some((h) => h.active_score !== null)

  return (
    <div className="space-y-6">
      {/* When Is Your Audience Online? */}
      <Card>
        <CardHeader
          title="When Is Your Audience Online?"
          subtitle="Estimated hourly audience activity from 12:00 AM to 11:00 PM (Asia/Colombo)"
          action={
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map((p) => (
                <button
                  key={p || 'all'}
                  type="button"
                  onClick={() => setPlatform(p)}
                  className={`rounded-xl px-3 py-1.5 text-[14px] font-semibold transition ${
                    platform === p
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#111827]'
                  }`}
                >
                  {p ? platformMeta(p).label : 'All Platforms'}
                </button>
              ))}
            </div>
          }
        />

        <div className="space-y-5 p-6">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-[14px] text-[#111827]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            <p>{data?.note || 'Combined view averages normalized activity scores across connected platforms without double-counting overlapping audiences.'}</p>
          </div>

          {loading ? (
            <LoadingState label="Analyzing hourly audience activity…" />
          ) : error ? (
            <ErrorState message={error.message} onRetry={reload} />
          ) : !hasAnyHourly ? (
            <EmptyState
              title="No Data Available"
              hint="Hourly audience activity is unavailable until authorized platform insights are synced."
            />
          ) : (
            <>
              {/* Legend */}
              <div className="flex flex-wrap items-center gap-3">
                {Object.entries(LEVEL_STYLES).map(([lvl, s]) => (
                  <div key={lvl} className="flex items-center gap-2 text-[13px] text-[#6B7280]">
                    <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: s.bar }} />
                    <span className="font-semibold text-[#111827]">{lvl}</span>
                    <span>– {s.desc}</span>
                  </div>
                ))}
              </div>

              {/* 12 AM - 11 PM Chart */}
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hourly} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                    <XAxis dataKey="short_label" tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} interval={1} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#6B7280' }} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      cursor={{ fill: '#F8FAFC' }}
                      formatter={(val, _name, item) => [`${val}/100 (${item.payload.level})`, item.payload.label]}
                    />
                    <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                      {hourly.map((entry) => (
                        <Cell
                          key={entry.hour}
                          fill={(LEVEL_STYLES[entry.level] || LEVEL_STYLES['No Data']).bar}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Key Time Highlights */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[7, 9, 12, 15, 18, 20, 21, 22].map((hr) => {
                  const slot = hourly[hr]
                  if (!slot) return null
                  const st = LEVEL_STYLES[slot.level] || LEVEL_STYLES['No Data']
                  return (
                    <div key={hr} className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5">
                      <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[#111827]">
                        <Clock className="h-4 w-4 text-[#2563EB]" />
                        {slot.label}
                      </span>
                      <Badge tone={st.tone}>{slot.level}</Badge>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </Card>

      {/* Recommended Time to Post */}
      <Card>
        <CardHeader
          title="Recommended Time to Post"
          subtitle="Platform-specific posting recommendations calculated from available historical insights"
        />
        <div className="grid gap-4 p-6 md:grid-cols-2 xl:grid-cols-3">
          {recommendations.map((rec) => {
            const meta = platformMeta(rec.platform)
            const Icon = meta.icon
            const st = LEVEL_STYLES[rec.activity_level] || LEVEL_STYLES['No Data']
            return (
              <div
                key={rec.platform}
                className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 transition hover:border-[#60A5FA] hover:shadow-[var(--shadow-card)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: meta.color }}>
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-[16px] font-semibold text-[#111827]">{meta.label}</p>
                        <p className="text-[13px] text-[#6B7280]">{rec.best_day || 'No Data Available'}</p>
                      </div>
                    </div>
                    <Badge tone={st.tone}>{rec.activity_level}</Badge>
                  </div>

                  <p className="mt-4 text-[15px] font-semibold leading-snug text-[#111827]">
                    {rec.headline}
                  </p>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-[#6B7280]">
                    {rec.reason}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[#F8FAFC] p-3">
                      <p className="text-[13px] text-[#6B7280]">Best Time</p>
                      <p className="mt-0.5 text-[15px] font-bold text-[#111827]">{rec.best_time_label}</p>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] p-3">
                      <p className="text-[13px] text-[#6B7280]">Historical ER</p>
                      <p className="mt-0.5 text-[15px] font-bold text-[#111827]">
                        {rec.historical_er !== null && rec.historical_er !== undefined ? `${rec.historical_er}%` : 'Not Available'}
                      </p>
                    </div>
                  </div>
                </div>

                <Button
                  className="mt-4 w-full"
                  variant={rec.has_data ? 'primary' : 'outline'}
                  icon={rec.has_data ? CalendarClock : Sparkles}
                  disabled={!rec.has_data}
                  onClick={() => navigate(`/calendar?scheduleAt=${encodeURIComponent(rec.recommended_iso)}&platform=${rec.platform}`)}
                >
                  {rec.has_data ? 'Schedule Post at This Time' : 'No Data Available'}
                </Button>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}
