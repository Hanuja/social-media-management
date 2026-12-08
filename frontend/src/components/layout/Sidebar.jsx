import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard, Globe, PenSquare, FileText, CalendarDays, CalendarClock,
  Send, CheckSquare, Users, Hash, Radar, AtSign, Image,
  BarChart3, Trophy, UsersRound, Download,
  Bell, ShieldCheck, KeyRound,
  ScrollText, Settings, UserCircle, LogOut, X, ChevronDown,
  ChevronsLeft, Activity, Flame, Layers, Wand2, Landmark,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

const NAV = [
  {
    group: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    ],
  },
  {
    group: 'Social Media Management',
    items: [
      { to: '/accounts', label: 'Social Accounts', icon: Globe },
      { to: '/posts/new', label: 'Create New Post', icon: PenSquare },
      { to: '/posts', label: 'All Posts', icon: FileText, end: true },
      { to: '/calendar', label: 'Content Calendar', icon: CalendarDays },
      { to: '/approvals', label: 'Post Approvals', icon: CheckSquare },
      { to: '/scheduled', label: 'Scheduled Posts', icon: CalendarClock },
      { to: '/published', label: 'Published Posts', icon: Send },
    ],
  },
  {
    group: 'Social Media Monitoring',
    items: [
      { to: '/leaders', label: 'Tracked Leaders', icon: Users },
      { to: '/keywords', label: 'Keywords & Hashtags', icon: Hash },
      { to: '/detected', label: 'Detected Posts', icon: Radar },
      { to: '/mentions', label: 'Mentions', icon: AtSign },
      { to: '/media', label: 'Media Monitoring', icon: Image },
    ],
  },
  {
    group: 'Trending Intelligence',
    items: [
      { to: '/trending', label: 'Issues Overview', icon: Flame, end: true },
      { to: '/trending/hashtags', label: 'Hashtag Explorer', icon: Hash },
      { to: '/trending/categories', label: 'Issue Categories', icon: Layers },
      { to: '/trending/generator', label: 'Hashtag Generator', icon: Wand2 },
      { to: '/issues/government-updates', label: 'Government Updates', icon: Landmark },
    ],
  },
  {
    group: 'Analytics & Reports',
    items: [
      { to: '/analytics', label: 'Analytics Overview', icon: BarChart3, end: true },
      { to: '/analytics/leaders', label: 'Leader Performance', icon: Trophy },
      { to: '/analytics/audience', label: 'Audience Insights', icon: UsersRound },
      { to: '/analytics/export', label: 'Export Reports', icon: Download },
    ],
  },
  {
    group: 'System & Settings',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings/admins', label: 'User Management', icon: ShieldCheck },
      { to: '/settings/api', label: 'Platform API Settings', icon: KeyRound },
      { to: '/settings/activity', label: 'Activity Logs', icon: ScrollText },
      { to: '/settings/general', label: 'System Settings', icon: Settings },
      { to: '/profile', label: 'Admin Profile', icon: UserCircle },
    ],
  },
]

function isActive(pathname, item) {
  if (item.to === '/') return pathname === '/'
  if (item.end) return pathname === item.to
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

function SidebarContent({ collapsed, onNavigate, mobile = false }) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const [openGroups, setOpenGroups] = useState(() => {
    try { return JSON.parse(localStorage.getItem('pm_nav_groups') || 'null') } catch { return null }
  })

  useEffect(() => {
    const activeGroup = NAV.find((g) => g.items.some((i) => isActive(location.pathname, i)))
    if (activeGroup) {
      setOpenGroups((prev) => ({ ...(prev || {}), [activeGroup.group]: true }))
    }
  }, [location.pathname])

  const toggleGroup = (g) => {
    setOpenGroups((prev) => {
      const next = { ...(prev || {}), [g]: !(prev?.[g] ?? true) }
      localStorage.setItem('pm_nav_groups', JSON.stringify(next))
      return next
    })
  }

  const groupOpen = (g) => openGroups?.[g] ?? true

  return (
    <div className="flex h-full flex-col border-r border-[#E5E7EB] bg-white text-[#111827]">
      {/* Brand */}
      <div className={`flex items-center gap-3 border-b border-[#E5E7EB] px-5 py-4 ${collapsed && !mobile ? 'justify-center px-3' : ''}`}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
          <Activity className="h-5 w-5" strokeWidth={2.4} />
        </div>
        {(!collapsed || mobile) && (
          <div className="min-w-0">
            <p className="truncate text-[17px] font-bold leading-tight text-[#111827]">
              PolityWatch
            </p>
            <p className="text-[13px] font-medium text-[#6B7280]">
              Social Media Admin
            </p>
          </div>
        )}
        {mobile && (
          <button onClick={onNavigate} className="ml-auto rounded-lg p-2 text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#111827]" aria-label="Close navigation">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-2 overflow-y-auto px-3 py-4">
        {NAV.map((section) => {
          const open = collapsed && !mobile ? true : groupOpen(section.group)
          const hasActive = section.items.some((i) => isActive(location.pathname, i))
          return (
            <div key={section.group} className="pb-1">
              {(!collapsed || mobile) ? (
                <button
                  onClick={() => toggleGroup(section.group)}
                  className={`flex w-full items-center justify-between px-3 py-2 text-[14px] font-semibold transition-colors ${
                    hasActive ? 'text-[#2563EB]' : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  <span className="truncate">{section.group}</span>
                  <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? '' : '-rotate-90'}`} />
                </button>
              ) : (
                <div className="mx-auto my-2 h-px w-8 bg-[#E5E7EB]" />
              )}

              <AnimatePresence initial={false}>
                {open && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-1 pt-0.5">
                      {section.items.map(({ to, label, icon: Icon, end }) => {
                        const active = isActive(location.pathname, { to, end })
                        return (
                          <NavLink
                            key={to}
                            to={to}
                            end={end}
                            onClick={onNavigate}
                            title={collapsed && !mobile ? label : undefined}
                            className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] leading-snug transition-all duration-150 ${
                              collapsed && !mobile ? 'justify-center px-2.5' : ''
                            } ${
                              active
                                ? 'bg-[#EFF6FF] font-semibold text-[#2563EB]'
                                : 'font-medium text-[#111827] hover:bg-[#F8FAFC] hover:text-[#2563EB]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="nav-active"
                                className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-[#2563EB]"
                                transition={{ type: 'spring', damping: 28, stiffness: 350 }}
                              />
                            )}
                            <Icon
                              className={`h-5 w-5 shrink-0 transition-colors ${
                                active
                                  ? 'text-[#2563EB]'
                                  : 'text-[#60A5FA] group-hover:text-[#2563EB]'
                              }`}
                            />
                            {(!collapsed || mobile) && <span className="truncate">{label}</span>}
                          </NavLink>
                        )
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-[#E5E7EB] bg-white p-3.5">
        {(!collapsed || mobile) && user && (
          <div className="mb-2.5 flex items-center gap-3 rounded-xl bg-[#F8FAFC] px-3 py-2.5 border border-[#E5E7EB]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-[13px] font-bold text-white">
              {(user.name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold text-[#111827]">{user.name}</p>
              <p className="truncate text-[13px] capitalize text-[#6B7280]">{user.role?.replace('_', ' ')}</p>
            </div>
          </div>
        )}
        <button
          onClick={logout}
          title={collapsed && !mobile ? 'Sign out' : undefined}
          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-[#6B7280] transition-colors hover:bg-rose-50 hover:text-[#DC4545] ${collapsed && !mobile ? 'justify-center' : ''}`}
        >
          <LogOut className="h-5 w-5 shrink-0" />
          {(!collapsed || mobile) && 'Sign out'}
        </button>
      </div>
    </div>
  )
}

export default function Sidebar({ collapsed, mobileOpen, onMobileClose, onToggleCollapse }) {
  return (
    <>
      {/* Desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col transition-[width] duration-300 lg:flex ${
          collapsed ? 'w-[80px]' : 'w-68'
        }`}
      >
        <SidebarContent collapsed={collapsed} />
        <button
          onClick={onToggleCollapse}
          className="absolute -right-3 top-20 flex h-6 w-6 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#2563EB] shadow-sm transition hover:bg-[#EFF6FF]"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronsLeft className={`h-3.5 w-3.5 transition-transform ${collapsed ? 'rotate-180' : ''}`} />
        </button>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-[#111827]/40 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={onMobileClose}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col lg:hidden"
              initial={{ x: -288 }} animate={{ x: 0 }} exit={{ x: -288 }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            >
              <SidebarContent collapsed={false} mobile onNavigate={onMobileClose} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
