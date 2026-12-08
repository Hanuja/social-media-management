import { useState } from 'react'
import { motion } from 'framer-motion'
import { format } from 'date-fns'
import { RefreshCw, Download, CalendarDays } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../context/AuthContext'
import { Button, Avatar } from '../common'
import { exportCsv } from '../../services/analyticsService'

export default function WelcomeHeader({
  platform = '',
  onPlatformChange,
  range: controlledRange,
  onRangeChange,
  onRefresh,
  refreshing,
  posts = [],
}) {
  const { user } = useAuth()
  const [localRange, setLocalRange] = useState('30d')
  const range = controlledRange ?? localRange
  const handleRange = (val) => {
    if (onRangeChange) onRangeChange(val)
    else setLocalRange(val)
  }

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  const exportReport = () => {
    const rows = posts.map((p) => ({
      platform: p.platform, author: p.author_handle || p.author_name || '',
      leader: p.leader_name || '', content: (p.content || '').slice(0, 140),
      sentiment: p.sentiment, status: p.status, likes: p.likes, comments: p.comments,
      shares: p.shares, detected_at: p.detected_at,
    }))
    if (!rows.length) { toast.error('No data to export'); return }
    exportCsv(`detected-posts-${format(new Date(), 'yyyy-MM-dd')}.csv`, rows)
    toast.success('Report exported')
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[var(--shadow-card)]"
    >
      <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#EFF6FF]" />
      <div className="absolute -bottom-24 right-40 h-44 w-44 rounded-full bg-[#ECFEFF]" />

      <div className="relative flex flex-wrap items-center justify-between gap-5 p-6 sm:p-8">
        <div className="flex items-center gap-4">
          <Avatar name={user?.name} src={user?.avatar_url} size="lg" />
          <div>
            <p className="text-[14px] font-semibold text-[#2563EB]">{format(new Date(), 'EEEE, MMMM d, yyyy')}</p>
            <h1 className="mt-1 text-[26px] sm:text-[30px] font-bold leading-tight tracking-tight text-[#111827]">
              {greeting}, {user?.name?.split(' ')[0] || 'Admin'}
            </h1>
            <p className="mt-1.5 text-[15px] leading-relaxed text-[#6B7280]">
              Here's what's happening across your tracked political leaders today.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onPlatformChange && (
            <select
              value={platform}
              onChange={(e) => onPlatformChange(e.target.value)}
              aria-label="Filter by platform"
              className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2 text-[14px] font-medium text-[#111827] outline-none focus:border-[#2563EB]"
            >
              <option value="">All Platforms</option>
              <option value="facebook">Facebook</option>
              <option value="instagram">Instagram</option>
              <option value="youtube">YouTube</option>
              <option value="linkedin">LinkedIn</option>
              <option value="tiktok">TikTok</option>
            </select>
          )}
          <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2">
            <CalendarDays className="h-4 w-4 text-[#2563EB]" />
            <select value={range} onChange={(e) => handleRange(e.target.value)}
              className="bg-transparent text-[14px] font-medium text-[#111827] outline-none">
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="this_month">This Month</option>
              <option value="last_month">Last Month</option>
              <option value="this_year">This Year</option>
            </select>
          </div>
          <Button variant="outline" size="sm" icon={RefreshCw} loading={refreshing} onClick={onRefresh}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" icon={Download} onClick={exportReport}>
            Export
          </Button>
        </div>
      </div>
    </motion.div>
  )
}
