import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Toaster } from 'react-hot-toast'
import Sidebar from '../components/layout/Sidebar'
import TopNavbar from '../components/layout/TopNavbar'

export default function AdminLayout() {
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pm_sidebar') === '1')
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    localStorage.setItem('pm_sidebar', collapsed ? '1' : '0')
  }, [collapsed])

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827]">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        onToggleCollapse={() => setCollapsed((c) => !c)}
      />

      <div className={`flex min-h-screen flex-col transition-[margin] duration-300 ${collapsed ? 'lg:ml-[80px]' : 'lg:ml-68'}`}>
        <TopNavbar
          onMenu={() => setMobileOpen(true)}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
        />
        <main className="flex-1">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      <Toaster
        position="top-right"
        toastOptions={{
          style: { borderRadius: '12px', border: '1px solid #E5E7EB', fontSize: '14px', fontWeight: 500, color: '#111827' },
          success: { iconTheme: { primary: '#2563EB', secondary: '#EFF6FF' } },
        }}
      />
    </div>
  )
}
