import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  Globe, Plug, ShieldCheck, AlertTriangle, RefreshCw, Settings,
  CheckCircle, XCircle, Clock, Activity, Database, Bell, History,
  Lock, Eye, EyeOff, AlertCircle
} from 'lucide-react'
import { platformApiService } from '../../services/platformApiService'
import { monitoringService } from '../../services/monitoringService'
import { PageHeader, Card, CardHeader, LoadingState, ErrorState, EmptyState, Badge } from '../../components/common'
import { formatNumber } from '../../lib/utils'

// Color theme as specified
const COLORS = {
  primary: '#3182CE',
  primaryLight: '#EAF4FF',
  darkBlue: '#1E3A5F',
  mainText: '#172B4D',
  secondaryText: '#64748B',
  border: '#E2E8F0',
  success: '#16A34A',
  warning: '#F59E0B',
  danger: '#DC2626',
  background: '#FFFFFF'
}

const KPI_ICONS = {
  total_platforms: Globe,
  connected_platforms: Plug,
  active_connections: ShieldCheck,
  permission_issues: AlertTriangle,
  expiring_credentials: Clock,
  failed_synchronizations: Database
}

const KPI_LABELS = {
  total_platforms: 'Total Platforms',
  connected_platforms: 'Connected Platforms',
  active_connections: 'Active API Connections',
  permission_issues: 'Permission Issues',
  expiring_credentials: 'Expiring Credentials',
  failed_synchronizations: 'Failed Synchronizations'
}

const PLATFORM_ICONS = {
  facebook: '📘',
  instagram: '📷',
  youtube: '▶️',
  tiktok: '🎵',
  linkedin: '💼'
}

const STATUS_COLORS = {
  connected: COLORS.success,
  disconnected: COLORS.secondaryText,
  authenticating: COLORS.warning,
  authenticated: COLORS.success,
  not_authenticated: COLORS.danger,
  healthy: COLORS.success,
  degraded: COLORS.warning,
  unhealthy: COLORS.danger,
  not_tested: COLORS.secondaryText
}

export default function PlatformApiSettings() {
  const [overview, setOverview] = useState(null)
  const [platforms, setPlatforms] = useState([])
  const [connections, setConnections] = useState([])
  const [syncStatus, setSyncStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')

  useEffect(() => {
    fetchOverview()
    fetchPlatforms()
    fetchConnections()
    fetchSyncStatus()
  }, [])

  const fetchSyncStatus = () => {
    monitoringService.syncStatus()
      .then(response => {
        setSyncStatus(response.data)
      })
      .catch(err => console.error('Error fetching sync status:', err))
  }

  const fetchOverview = () => {
    setLoading(true)
    platformApiService.getOverview()
      .then(response => {
        setOverview(response.data)
        setLoading(false)
      })
      .catch(err => {
        setError(err)
        setLoading(false)
      })
  }

  const fetchPlatforms = () => {
    platformApiService.getPlatforms()
      .then(response => {
        setPlatforms(response.data?.platforms || [])
      })
      .catch(err => console.error('Error fetching platforms:', err))
  }

  const retrySync = (jobId) => {
    platformApiService.retrySync(jobId)
      .then(() => {
        toast.success('Sync job queued for retry')
        fetchSyncHistory()
      })
      .catch(err => {
        toast.error('Failed to retry sync job')
        console.error(err)
      })
  }

  const fetchConnections = () => {
    platformApiService.getConnections()
      .then(response => {
        setConnections(response.data?.connections || [])
      })
      .catch(err => console.error('Error fetching connections:', err))
  }

  const renderKPICard = (key, value) => {
    const Icon = KPI_ICONS[key] || Activity
    const kpiValue = overview?.kpis?.[key] || 0

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        key={key}
      >
        <Card className="p-6 bg-white border border-gray-200 rounded-xl hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <p className="text-sm font-semibold text-gray-500 mb-2">{KPI_LABELS[key]}</p>
              <p className="text-3xl font-bold text-gray-900">{formatNumber(kpiValue)}</p>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <Icon size={24} className="text-blue-600" />
            </div>
          </div>
        </Card>
      </motion.div>
    )
  }

  const renderPlatformCard = (platform) => {
    const icon = PLATFORM_ICONS[platform.slug] || '🌐'
    const healthColor = STATUS_COLORS[platform.latest_health_status] || COLORS.secondaryText

    return (
      <Card key={platform.id} className="p-6 bg-white border border-gray-200 rounded-xl hover:shadow-md transition-shadow">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <span className="text-4xl">{icon}</span>
            <div>
              <h3 className="text-lg font-bold text-gray-900">{platform.name}</h3>
              <p className="text-sm text-gray-500">{platform.slug}</p>
            </div>
          </div>
          <Badge
            variant={platform.active_connections > 0 ? 'success' : 'default'}
            className={platform.active_connections > 0 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}
          >
            {platform.active_connections > 0 ? 'Active' : 'Inactive'}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-4 mt-4">
          <div>
            <p className="text-xs text-gray-500 mb-1">Total Connections</p>
            <p className="text-lg font-semibold text-gray-900">{platform.total_connections}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">Active Connections</p>
            <p className="text-lg font-semibold text-gray-900">{platform.active_connections}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">Permission Issues</p>
            <p className="text-lg font-semibold text-gray-900">{platform.permission_issues}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">Health Status</p>
            <p className="text-sm font-semibold" style={{ color: healthColor }}>
              {platform.latest_health_status || 'Not Tested'}
            </p>
          </div>
        </div>

        {platform.last_health_check && (
          <p className="text-xs text-gray-400 mt-4">
            Last health check: {new Date(platform.last_health_check).toLocaleString()}
          </p>
        )}
      </Card>
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-white">
        <PageHeader
          title="Platform API Settings"
          subtitle="Manage social platform API connections, permissions, credentials, synchronization and API health"
        />
        <Card><LoadingState label="Loading platform API settings…" /></Card>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-white">
        <PageHeader
          title="Platform API Settings"
          subtitle="Manage social platform API connections, permissions, credentials, synchronization and API health"
        />
        <Card><ErrorState message={error.message} onRetry={fetchOverview} /></Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white">
      <PageHeader
        title="Platform API Settings"
        subtitle="Manage social platform API connections, permissions, credentials, synchronization and API health"
        actions={
          <button
            onClick={fetchOverview}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        {Object.keys(KPI_LABELS).map(key => renderKPICard(key))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-gray-200">
        {[
          { id: 'overview', label: 'Overview', icon: Activity },
          { id: 'connections', label: 'Connections', icon: Plug },
          { id: 'permissions', label: 'Permissions', icon: ShieldCheck },
          { id: 'health', label: 'API Health', icon: CheckCircle },
          { id: 'sync', label: 'Synchronization', icon: Database },
          { id: 'logs', label: 'Audit Logs', icon: History }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <tab.icon size={18} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Supported Platforms</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {platforms.map(platform => renderPlatformCard(platform))}
            </div>
          </div>

          {connections.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Connections</h3>
              <Card className="p-6 bg-white border border-gray-200 rounded-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Platform</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Account</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Connection Status</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Auth Status</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Last Verified</th>
                      </tr>
                    </thead>
                    <tbody>
                      {connections.slice(0, 5).map(conn => (
                        <tr key={conn.id} className="border-b border-gray-100">
                          <td className="px-4 py-3 font-medium text-gray-900">{conn.platform}</td>
                          <td className="px-4 py-3 text-gray-600">{conn.account_name}</td>
                          <td className="px-4 py-3">
                            <Badge className={
                              conn.connection_status === 'connected' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                            }>
                              {conn.connection_status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <Badge className={
                              conn.authentication_status === 'authenticated' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                            }>
                              {conn.authentication_status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-500">
                            {conn.last_verified_at ? new Date(conn.last_verified_at).toLocaleString() : 'Never'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}
        </div>
      )}

      {activeTab === 'connections' && (
        <div className="space-y-6">
          <Card className="p-6 bg-white border border-gray-200 rounded-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">API Connections</h3>
            {connections.length === 0 ? (
              <EmptyState title="No connections found" description="Connect your social media accounts to get started" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Platform</th>
                      <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Account</th>
                      <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Connection Status</th>
                      <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Auth Status</th>
                      <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Granted Permissions</th>
                      <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Health Status</th>
                      <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {connections.map(conn => (
                      <tr key={conn.id} className="border-b border-gray-100">
                        <td className="px-4 py-3 font-medium text-gray-900">{conn.platform}</td>
                        <td className="px-4 py-3 text-gray-600">{conn.account_name}</td>
                        <td className="px-4 py-3">
                          <Badge className={
                            conn.connection_status === 'connected' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                          }>
                            {conn.connection_status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={
                            conn.authentication_status === 'authenticated' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                          }>
                            {conn.authentication_status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-gray-600">{conn.granted_permissions || 0}</td>
                        <td className="px-4 py-3">
                          <Badge className={
                            conn.current_health_status === 'healthy' ? 'bg-green-100 text-green-800' : 
                            conn.current_health_status === 'degraded' ? 'bg-yellow-100 text-yellow-800' :
                            'bg-gray-100 text-gray-800'
                          }>
                            {conn.current_health_status || 'Not Tested'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2">
                            <button className="text-sm text-blue-600 hover:text-blue-800">View</button>
                            <button className="text-sm text-red-600 hover:text-red-800">Disconnect</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Security Note */}
          <Card className="p-6 bg-blue-50 border border-blue-200 rounded-xl">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <Lock size={20} className="text-blue-600" />
              </div>
              <div className="flex-1">
                <h4 className="text-sm font-bold text-gray-900 mb-2">Security note</h4>
                <h5 className="text-xs font-semibold text-gray-700 mb-2">How credentials are handled</h5>
                <ul className="text-xs text-gray-600 space-y-1">
                  <li className="flex items-start gap-2">
                    <CheckCircle size={14} className="text-green-600 mt-0.5" />
                    <span>Access tokens are stored encrypted (AES-256-GCM) server-side and are never sent to the browser.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle size={14} className="text-green-600 mt-0.5" />
                    <span>Only authorized public content accessible through official platform APIs is collected.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle size={14} className="text-green-600 mt-0.5" />
                    <span>Monitoring coverage depends on each platform's API permissions — see per-platform notes above.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle size={14} className="text-green-600 mt-0.5" />
                    <span>Token refresh and sync status are tracked in the database; expired tokens surface as sync error.</span>
                  </li>
                </ul>
              </div>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'permissions' && (
        <Card className="p-6 bg-white border border-gray-200 rounded-xl">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Permission Management</h3>
          <EmptyState title="Select a connection to view permissions" description="Choose a connected account to manage its API permissions" />
        </Card>
      )}

      {activeTab === 'health' && (
        <Card className="p-6 bg-white border border-gray-200 rounded-xl">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">API Health Monitoring</h3>
          <EmptyState title="No health data available" description="Health checks will appear here after connections are tested" />
        </Card>
      )}

      {activeTab === 'sync' && (
        <div className="space-y-6">
          <Card className="p-6 bg-white border border-gray-200 rounded-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Connection Status and API Capabilities</h3>
            <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
              <div className="flex items-center gap-2 mb-2">
                <EyeOff size={18} className="text-gray-600" />
                <p className="text-sm font-semibold text-gray-900">Security: Tokens are never displayed</p>
              </div>
              <p className="text-xs text-gray-600">
                Access tokens and refresh tokens are stored encrypted server-side and are never sent to the browser for security.
              </p>
            </div>
            <div className="space-y-4">
              {connections.map(conn => (
                <div key={conn.id} className="p-4 border border-gray-200 rounded-lg">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="font-semibold text-gray-900">{conn.account_name}</p>
                      <p className="text-sm text-gray-500">{conn.platform}</p>
                    </div>
                    <Badge className={
                      conn.connection_status === 'connected' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                    }>
                      {conn.connection_status}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500">Authentication</p>
                      <p className="font-medium text-gray-900">{conn.authentication_status}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Health</p>
                      <p className="font-medium text-gray-900">{conn.current_health_status || 'Not Tested'}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Permissions</p>
                      <p className="font-medium text-gray-900">{conn.granted_permissions || 0} granted</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Last Verified</p>
                      <p className="font-medium text-gray-900">
                        {conn.last_verified_at ? new Date(conn.last_verified_at).toLocaleString() : 'Never'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
              {connections.length === 0 && (
                <EmptyState title="No connections available" description="Connect accounts to view sync status" />
              )}
            </div>
          </Card>

          <Card className="p-6 bg-white border border-gray-200 rounded-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Sync Status</h3>
            {syncStatus ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <span className="text-sm text-gray-600">Last sync run</span>
                  <span className="text-sm font-medium text-gray-900">
                    {syncStatus.last_run_at ? new Date(syncStatus.last_run_at).toLocaleString() : 'Never'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <span className="text-sm text-gray-600">Next scheduled run</span>
                  <span className="text-sm font-medium text-gray-900">
                    {syncStatus.next_run_at ? new Date(syncStatus.next_run_at).toLocaleString() : 'Not scheduled'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <span className="text-sm text-gray-600">Status</span>
                  <Badge className={
                    syncStatus.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                  }>
                    {syncStatus.enabled ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </div>
            ) : (
              <EmptyState title="Sync status unavailable" description="Unable to retrieve current sync status" />
            )}
          </Card>
        </div>
      )}

      {activeTab === 'logs' && (
        <Card className="p-6 bg-white border border-gray-200 rounded-xl">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">API Activity Logs</h3>
          <EmptyState title="No audit logs" description="Activity logs will appear here as you perform API operations" />
        </Card>
      )}

      {/* Last Updated */}
      <div className="text-sm text-gray-500 mt-6">
        Last updated: {overview?.last_updated || 'Never'}
      </div>
    </div>
  )
}
