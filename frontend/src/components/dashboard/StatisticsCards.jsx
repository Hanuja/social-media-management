import { useEffect, useRef } from 'react'
import { motion, useInView, animate } from 'framer-motion'
import {
  Users, Link2, Radar, Sparkles, CheckSquare, CalendarClock,
  Send, HeartHandshake,
} from 'lucide-react'
import { Card } from '../common'
import { formatNumber } from '../../lib/utils'

function AnimatedNumber({ value }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  useEffect(() => {
    if (!inView) return
    const controls = animate(0, Number(value) || 0, {
      duration: 1.1, ease: 'easeOut',
      onUpdate: (v) => { if (ref.current) ref.current.textContent = Math.round(v).toLocaleString() },
    })
    return () => controls.stop()
  }, [inView, value])
  return <span ref={ref}>0</span>
}

const ICON_TONES = {
  navy: 'bg-[#EFF6FF] text-[#2563EB]',
  flag: 'bg-[#ECFEFF] text-[#06B6D4]',
  blue: 'bg-[#EFF6FF] text-[#2563EB]',
  green: 'bg-emerald-50 text-[#16A36A]',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-rose-50 text-[#DC4545]',
}

export default function StatisticsCards({ overview, kpis: kpisProp, detected: detProp, content: contProp, published: pubProp }) {
  const kpis = kpisProp || overview?.legacy_kpis || overview?.kpis || {}
  const detected = detProp || overview?.detected_stats || {}
  const content = contProp || overview?.content_stats || {}
  const published = pubProp || overview?.published_stats || {}
  const upcomingCount = kpis.upcoming_count ?? (overview?.upcoming_posts || []).length ?? 0

  const cards = [
    { icon: Users, label: 'Tracked Leaders', value: kpis.tracked_leaders ?? 0, tone: 'navy', sub: `${kpis.active_keywords ?? 0} keywords tracked` },
    { icon: Link2, label: 'Connected Accounts', value: kpis.connected_accounts ?? 0, tone: 'blue', sub: 'Across all platforms' },
    { icon: Radar, label: 'Detected Posts', value: detected.total ?? detected.total_posts ?? kpis.detected_today ?? 0, tone: 'flag', sub: `${kpis.detected_today ?? 0} today` },
    { icon: Sparkles, label: 'New Mentions', value: detected.new_count ?? 0, tone: 'green', sub: 'Awaiting review' },
    { icon: CheckSquare, label: 'Pending Approvals', value: content.pending ?? 0, tone: 'amber', sub: 'Content queue' },
    { icon: CalendarClock, label: 'Scheduled Posts', value: upcomingCount, tone: 'navy', sub: 'Upcoming queue' },
    { icon: Send, label: 'Published Posts', value: published.published ?? 0, tone: 'blue', sub: 'Total published' },
    { icon: HeartHandshake, label: 'Total Engagement', value: formatNumber(detected.total_engagement ?? ((detected.total_likes ?? 0) + (detected.total_comments ?? 0) + (detected.total_shares ?? 0))), tone: 'red', sub: 'Likes + comments + shares', raw: true },
  ]

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {cards.map((c, i) => (
        <motion.div
          key={c.label}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.04, duration: 0.3 }}
        >
          <Card hover className="group relative overflow-hidden p-5">
            <div className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-[#EFF6FF]/70 transition-transform duration-300 group-hover:scale-125" />
            <div className="relative">
              <div className="flex items-center justify-between">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${ICON_TONES[c.tone]}`}>
                  <c.icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-4 text-[26px] font-bold tracking-tight text-[#111827]">
                {c.raw ? c.value : <AnimatedNumber value={c.value} />}
              </p>
              <p className="mt-1 text-[15px] font-semibold text-[#111827]">{c.label}</p>
              <p className="mt-1 text-[13px] text-[#6B7280]">{c.sub}</p>
            </div>
          </Card>
        </motion.div>
      ))}
    </div>
  )
}
