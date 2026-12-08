import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Menu, Search, Bell, HelpCircle, ChevronRight, ChevronDown,
  UserCircle, Settings, LogOut, CheckCheck, ExternalLink,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { notificationService } from '../../services/notificationService'
import { Avatar } from '../common'
import { timeAgo } from '../../lib/utils'

const ROUTE_LABELS = {
  '': 'Dashboard', accounts: 'Social Media Accounts', posts: 'Posts',
  new: 'Create Post', calendar: 'Content Calendar', approvals: 'Post Approvals',
  scheduled: 'Scheduled Posts', published: 'Published Posts', leaders: 'Tracked Leaders',
  keywords: 'Keywords & Hashtags', detected: 'Detected Posts', mentions: 'Mentions',
  media: 'Media Monitoring', comments: 'Comments', inbox: 'Inbox', engagement: 'Engagement',
  analytics: 'Analytics', campaigns: 'Campaigns', planner: 'Planner', performance: 'Performance',
  notifications: 'Notifications', settings: 'Settings', admins: 'User Management', api: 'API Settings',
  monitoring: 'Monitoring Settings', activity: 'Activity Logs', general: 'System Settings',
  profile: 'Admin Profile', roles: 'Roles & Permissions',
}

function Breadcrumbs() {
  const { pathname } = useLocation()
  const parts = pathname.split('/').filter(Boolean)
  const crumbs = [{ label: 'Dashboard', to: '/' }]
  let acc = ''
  parts.forEach((p, i) => {
    acc += `/${p}`
    const label = ROUTE_LABELS[p] || p.replace(/-/g, ' ')
    crumbs.push({ label: label[0].toUpperCase() + label.slice(1), to: acc, last: i === parts.length - 1 })
  })
  return (
    <nav className="hidden items-center gap-1.5 text-[14px] text-[#6B7280] md:flex" aria-label="Breadcrumb">
      {crumbs.map((c, i) => (
        <span key={c.to + i} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="h-4 w-4 text-[#CBD5E1]" />}
          {c.last ? (
            <span className="font-semibold text-[#111827]">{c.label}</span>
          ) : (
            <Link to={c.to} className="hover:text-[#2563EB]">{c.label}</Link>
          )}
        </span>
      ))}
    </nav>
  )
}

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const ref = useRef(null)

  const load = async () => {
    try {
      const res = await notificationService.dashboard({ limit: 8 })
      setItems(res.data?.items || [])
      setUnread(res.data?.unread_count || 0)
    } catch { /* ignore */ }
  }

  useEffect(() => {
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const markAll = async () => {
    await notificationService.markAllRead()
    load()
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => { setOpen((o) => !o); if (!open) load() }}
        className="relative rounded-xl p-2 text-[#6B7280] transition hover:bg-[#F8FAFC] hover:text-[#2563EB]"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#2563EB] px-1 text-[12px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-12 z-50 w-84 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
              <p className="text-[16px] font-semibold text-[#111827]">Notifications</p>
              {unread > 0 && (
                <button onClick={markAll} className="flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] hover:underline">
                  <CheckCheck className="h-4 w-4" /> Mark all read
                </button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto">
              {items.length === 0 && (
                <p className="px-4 py-8 text-center text-[14px] text-[#6B7280]">You're all caught up.</p>
              )}
              {items.map((n) => (
                <Link
                  key={n.id}
                  to={n.link || '/notifications'}
                  onClick={() => { setOpen(false); if (!n.is_read) notificationService.markRead({ id: n.id }).then(load) }}
                  className={`flex gap-3 border-b border-[#E5E7EB]/60 px-4 py-3 transition hover:bg-[#F8FAFC] ${n.is_read ? 'opacity-65' : ''}`}
                >
                  <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.is_read ? 'bg-slate-300' : 'bg-[#2563EB]'}`} />
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#111827]">{n.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[13px] text-[#6B7280]">{n.message}</p>
                    <p className="mt-1 text-[13px] text-[#6B7280]">{timeAgo(n.created_at)}</p>
                  </div>
                </Link>
              ))}
            </div>
            <Link to="/notifications" onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1.5 border-t border-[#E5E7EB] py-3 text-[14px] font-semibold text-[#2563EB] hover:bg-[#F8FAFC]">
              View all <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function ProfileMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const onLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 transition hover:bg-[#F8FAFC]">
        <Avatar name={user?.name} src={user?.avatar_url} size="sm" />
        <span className="hidden text-left md:block">
          <span className="block text-[14px] font-semibold text-[#111827]">{user?.name}</span>
          <span className="block text-[13px] capitalize text-[#6B7280]">{user?.role?.replace('_', ' ')}</span>
        </span>
        <ChevronDown className={`h-4 w-4 text-[#6B7280] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-13 z-50 w-56 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white py-2 shadow-xl"
          >
            <div className="border-b border-[#E5E7EB] px-4 py-2.5">
              <p className="text-[14px] font-semibold text-[#111827]">{user?.name}</p>
              <p className="truncate text-[13px] text-[#6B7280]">{user?.email}</p>
            </div>
            <MenuLink to="/profile" icon={UserCircle} label="My Profile" onClick={() => setOpen(false)} />
            <MenuLink to="/settings/general" icon={Settings} label="Settings" onClick={() => setOpen(false)} />
            <button onClick={onLogout}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[14px] font-medium text-[#DC4545] transition hover:bg-rose-50">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function MenuLink({ to, icon: Icon, label, onClick }) {
  return (
    <Link to={to} onClick={onClick} className="flex items-center gap-2.5 px-4 py-2.5 text-[14px] font-medium text-[#111827] transition hover:bg-[#F8FAFC] hover:text-[#2563EB]">
      <Icon className="h-4 w-4 text-[#2563EB]" /> {label}
    </Link>
  )
}

export default function TopNavbar({ onMenu, collapsed, onToggleCollapse }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  const search = (e) => {
    e.preventDefault()
    if (query.trim()) navigate(`/detected?q=${encodeURIComponent(query.trim())}`)
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <button onClick={onMenu} className="rounded-xl p-2 text-[#6B7280] transition hover:bg-[#F8FAFC] hover:text-[#111827] lg:hidden" aria-label="Menu">
          <Menu className="h-5 w-5" />
        </button>
        <button onClick={onToggleCollapse} className="hidden rounded-xl p-2 text-[#6B7280] transition hover:bg-[#F8FAFC] hover:text-[#111827] lg:block" aria-label="Toggle sidebar">
          <Menu className="h-5 w-5" />
        </button>

        <Breadcrumbs />

        <form onSubmit={search} className="ml-auto hidden items-center md:flex">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search detected posts…"
              className="w-64 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] py-2 pl-10 pr-3.5 text-[15px] text-[#111827] placeholder:text-[#9CA3AF] outline-none transition focus:w-80 focus:border-[#2563EB] focus:bg-white"
            />
          </div>
        </form>

        <button className="rounded-xl p-2 text-[#6B7280] transition hover:bg-[#F8FAFC] hover:text-[#2563EB]" title="Help & support" aria-label="Help">
          <HelpCircle className="h-5 w-5" />
        </button>
        <NotificationBell />
        <ProfileMenu />
      </div>
    </header>
  )
}
