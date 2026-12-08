import { NavLink } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard, Globe, Rss, Users, FileText, CalendarClock,
  Bell, Activity, X, LogOut, ShieldCheck,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const NAV = [
  { id: 'overview',    label: 'Overview',     icon: LayoutDashboard },
  { id: 'platforms',   label: 'Platforms',    icon: Globe },
  { id: 'analytics',   label: 'Analytics',    icon: Activity },
  { id: 'feed',        label: 'Public Feed',  icon: Rss },
  { id: 'leaders',     label: 'Leaders',      icon: Users },
  { id: 'content',     label: 'Content',      icon: FileText },
  { id: 'schedule',    label: 'Schedule',     icon: CalendarClock },
  { id: 'notifications', label: 'Notifications', icon: Bell },
]

export function scrollToSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function NavItems({ onNavigate, mobile = false }) {
  const { logout } = useAuth()
  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
      <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-2">
        Command Center
      </p>
      {NAV.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          onClick={() => { scrollToSection(id); onNavigate?.() }}
          className="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink-1"
        >
          <Icon className="h-[18px] w-[18px] text-ink-2 transition-colors group-hover:text-primary" />
          {label}
          <span className="ml-auto h-1.5 w-1.5 rounded-full bg-transparent transition-colors group-hover:bg-primary/60" />
        </button>
      ))}

      <div className="mt-auto pt-4">
        <div className="mx-1 mb-3 rounded-xl border border-line bg-background p-3">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="h-4 w-4" />
            <span className="text-[11px] font-bold uppercase tracking-wider">Secure Session</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-2">
            JWT authenticated • Activity logged
          </p>
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink-1"
        >
          <LogOut className="h-[18px] w-[18px]" />
          Sign out
        </button>
      </div>
    </nav>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-3 px-5 py-5">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/20">
        <Activity className="h-5 w-5 text-surface" strokeWidth={2.5} />
      </div>
      <div>
        <p className="text-[15px] font-extrabold tracking-tight text-ink-1">PolityWatch</p>
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-2">
          Command Center
        </p>
      </div>
    </div>
  )
}

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <Brand />
        <div className="mx-4 h-px bg-line" />
        <NavItems />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-ink-1/40 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={onClose}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-line bg-surface lg:hidden"
              initial={{ x: -288 }} animate={{ x: 0 }} exit={{ x: -288 }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            >
              <div className="flex items-center justify-between pr-3">
                <Brand />
                <button onClick={onClose} className="rounded-lg p-2 text-ink-2 hover:bg-hover hover:text-ink-1">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mx-4 h-px bg-line" />
              <NavItems onNavigate={onClose} mobile />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
