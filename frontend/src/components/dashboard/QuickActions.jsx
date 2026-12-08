import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { PenSquare, UserPlus, Hash, FileBarChart } from 'lucide-react'
import { Card, CardHeader } from '../common'

const ACTIONS = [
  { icon: PenSquare, label: 'Create New Post', desc: 'Draft content for any platform', to: '/posts/new', tone: 'bg-[#2563EB] text-white' },
  { icon: UserPlus, label: 'Add Leader', desc: 'Track a political figure', to: '/leaders', tone: 'bg-[#EFF6FF] text-[#2563EB]' },
  { icon: Hash, label: 'Add Keyword', desc: 'Monitor a topic or hashtag', to: '/keywords', tone: 'bg-[#ECFEFF] text-[#06B6D4]' },
  { icon: FileBarChart, label: 'Generate Report', desc: 'Export analytics data', to: '/analytics/export', tone: 'bg-[#60A5FA] text-white' },
]

export default function QuickActions() {
  const navigate = useNavigate()
  return (
    <Card>
      <CardHeader title="Quick Actions" subtitle="Shortcuts to common administrative tasks" />
      <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        {ACTIONS.map((a, i) => (
          <motion.button
            key={a.label}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}
            onClick={() => navigate(a.to)}
            className="group rounded-2xl border border-[#E5E7EB] bg-white p-5 text-left transition hover:border-[#60A5FA] hover:shadow-[var(--shadow-card)]"
          >
            <div className={`flex h-11 w-11 items-center justify-center rounded-xl transition-transform group-hover:scale-110 ${a.tone}`}>
              <a.icon className="h-5 w-5" />
            </div>
            <p className="mt-3.5 text-[16px] font-semibold text-[#111827]">{a.label}</p>
            <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">{a.desc}</p>
          </motion.button>
        ))}
      </div>
    </Card>
  )
}
