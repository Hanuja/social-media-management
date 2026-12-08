import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Users, MessageSquare, Heart, MessageCircle, Share2, Eye,
  TrendingUp, TrendingDown, Minus, Filter, RefreshCw, Calendar,
  MapPin, Building2, UserCheck, BarChart3
} from 'lucide-react'
import { leadershipPerformanceService } from '../../services/leadershipPerformanceService'
import { PageHeader, Card, CardHeader, LoadingState, ErrorState, EmptyState, Select } from '../../components/common'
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
  total_tracked_leaders: Users,
  total_detected_posts: MessageSquare,
  total_mentions: MessageCircle,
  total_engagement: BarChart3,
  total_likes: Heart,
  total_comments: MessageCircle,
  total_shares: Share2,
  available_reach: Eye,
  positive_mentions: TrendingUp,
  neutral_mentions: Minus,
  negative_mentions: TrendingDown
}

const KPI_LABELS = {
  total_tracked_leaders: 'Total Tracked Leaders',
  total_detected_posts: 'Total Detected Posts',
  total_mentions: 'Total Public Mentions',
  total_engagement: 'Total Engagement',
  total_likes: 'Total Likes',
  total_comments: 'Total Comments',
  total_shares: 'Total Shares',
  available_reach: 'Available Reach',
  positive_mentions: 'Positive Mentions',
  neutral_mentions: 'Neutral Mentions',
  negative_mentions: 'Negative Mentions'
}

const DATE_RANGE_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Previous Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' }
]

const SENTIMENT_OPTIONS = [
  { value: '', label: 'All Sentiments' },
  { value: 'positive', label: 'Positive' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'negative', label: 'Negative' }
]

const PLATFORM_OPTIONS = [
  { value: '', label: 'All Platforms' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'linkedin', label: 'LinkedIn' }
]

export default function LeadershipPerformance() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [provinces, setProvinces] = useState([])
  const [districts, setDistricts] = useState([])
  const [leaders, setLeaders] = useState([])

  // Filter states
  const [filters, setFilters] = useState({
    range: searchParams.get('range') || '30d',
    province_id: searchParams.get('province_id') || '',
    district_id: searchParams.get('district_id') || '',
    leader_id: searchParams.get('leader_id') || '',
    platform: searchParams.get('platform') || '',
    sentiment: searchParams.get('sentiment') || '',
    date_from: searchParams.get('date_from') || '',
    date_to: searchParams.get('date_to') || ''
  })

  // Fetch provinces
  useEffect(() => {
    leadershipPerformanceService.getProvinces()
      .then(response => {
        setProvinces(response.data?.provinces || [])
      })
      .catch(err => console.error('Error fetching provinces:', err))
  }, [])

  // Fetch districts when province changes
  useEffect(() => {
    if (filters.province_id) {
      leadershipPerformanceService.getDistricts({ province_id: filters.province_id })
        .then(response => {
          setDistricts(response.data?.districts || [])
        })
        .catch(err => console.error('Error fetching districts:', err))
    } else {
      setDistricts([])
    }
  }, [filters.province_id])

  // Fetch leaders
  useEffect(() => {
    leadershipPerformanceService.getLeaders({
      province_id: filters.province_id || undefined,
      district_id: filters.district_id || undefined
    })
      .then(response => {
        setLeaders(response.data?.leaders || [])
      })
      .catch(err => console.error('Error fetching leaders:', err))
  }, [filters.province_id, filters.district_id])

  // Fetch overview data
  useEffect(() => {
    fetchOverview()
  }, [filters])

  const fetchOverview = () => {
    setLoading(true)
    setError(null)

    const apiFilters = {
      range: filters.range,
      province_id: filters.province_id || undefined,
      district_id: filters.district_id || undefined,
      leader_id: filters.leader_id || undefined,
      platform: filters.platform || undefined,
      sentiment: filters.sentiment || undefined,
      date_from: filters.date_from || undefined,
      date_to: filters.date_to || undefined
    }

    leadershipPerformanceService.getOverview(apiFilters)
      .then(response => {
        setData(response.data)
        setLoading(false)
      })
      .catch(err => {
        setError(err)
        setLoading(false)
      })
  }

  const handleFilterChange = (key, value) => {
    const newFilters = { ...filters, [key]: value }
    setFilters(newFilters)

    // Reset district when province changes
    if (key === 'province_id') {
      newFilters.district_id = ''
    }

    // Update URL params
    const params = {}
    Object.entries(newFilters).forEach(([k, v]) => {
      if (v) params[k] = v
    })
    setSearchParams(params)
  }

  const clearFilters = () => {
    const clearedFilters = {
      range: '30d',
      province_id: '',
      district_id: '',
      leader_id: '',
      platform: '',
      sentiment: '',
      date_from: '',
      date_to: ''
    }
    setFilters(clearedFilters)
    setSearchParams({})
  }

  const renderKPICard = (key, kpi) => {
    const Icon = KPI_ICONS[key] || BarChart3
    const change = kpi.change
    const changeColor = change > 0 ? COLORS.success : change < 0 ? COLORS.danger : COLORS.secondaryText
    const ChangeIcon = change > 0 ? TrendingUp : change < 0 ? TrendingDown : Minus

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
              <p className="text-3xl font-bold text-gray-900">{formatNumber(kpi.value)}</p>
              {change !== null && (
                <div className="flex items-center mt-2">
                  <ChangeIcon size={16} className={changeColor} />
                  <span className={`ml-1 text-sm font-medium ${changeColor}`}>
                    {change > 0 ? '+' : ''}{change.toFixed(1)}%
                  </span>
                  <span className="ml-2 text-xs text-gray-400">vs previous period</span>
                </div>
              )}
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <Icon size={24} className="text-blue-600" />
            </div>
          </div>
        </Card>
      </motion.div>
    )
  }

  return (
    <div className="min-h-screen bg-white">
      <PageHeader
        title="Leadership Performance Analytics"
        subtitle="Track and analyze social media performance of tracked leaders across Northern and Eastern Provinces"
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={fetchOverview}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>
        }
      />

      {/* Global Filters */}
      <Card className="mb-6 p-6 bg-white border border-gray-200 rounded-xl">
        <div className="flex items-center gap-2 mb-4">
          <Filter size={20} className="text-gray-600" />
          <h3 className="text-lg font-semibold text-gray-900">Global Filters</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-4">
          {/* Date Range */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date Range</label>
            <Select
              value={filters.range}
              onChange={(e) => handleFilterChange('range', e.target.value)}
              className="w-full"
            >
              {DATE_RANGE_OPTIONS.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </div>

          {/* Custom Date Range */}
          {filters.range === 'custom' && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">From</label>
                <input
                  type="date"
                  value={filters.date_from}
                  onChange={(e) => handleFilterChange('date_from', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">To</label>
                <input
                  type="date"
                  value={filters.date_to}
                  onChange={(e) => handleFilterChange('date_to', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </>
          )}

          {/* Province */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Province</label>
            <Select
              value={filters.province_id}
              onChange={(e) => handleFilterChange('province_id', e.target.value)}
              className="w-full"
            >
              <option value="">All Provinces</option>
              {provinces.map(province => (
                <option key={province.id} value={province.id}>{province.name_en}</option>
              ))}
            </Select>
          </div>

          {/* District */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">District</label>
            <Select
              value={filters.district_id}
              onChange={(e) => handleFilterChange('district_id', e.target.value)}
              className="w-full"
              disabled={!filters.province_id}
            >
              <option value="">All Districts</option>
              {districts.map(district => (
                <option key={district.id} value={district.id}>{district.name_en}</option>
              ))}
            </Select>
          </div>

          {/* Leader */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Leader</label>
            <Select
              value={filters.leader_id}
              onChange={(e) => handleFilterChange('leader_id', e.target.value)}
              className="w-full"
            >
              <option value="">All Leaders</option>
              {leaders.map(leader => (
                <option key={leader.id} value={leader.id}>{leader.name}</option>
              ))}
            </Select>
          </div>

          {/* Platform */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Platform</label>
            <Select
              value={filters.platform}
              onChange={(e) => handleFilterChange('platform', e.target.value)}
              className="w-full"
            >
              {PLATFORM_OPTIONS.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </div>

          {/* Sentiment */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Sentiment</label>
            <Select
              value={filters.sentiment}
              onChange={(e) => handleFilterChange('sentiment', e.target.value)}
              className="w-full"
            >
              {SENTIMENT_OPTIONS.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            onClick={clearFilters}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Clear Filters
          </button>
        </div>
      </Card>

      {/* Content */}
      {loading ? (
        <Card><LoadingState label="Loading leadership performance data…" /></Card>
      ) : error ? (
        <Card><ErrorState message={error.message} onRetry={fetchOverview} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No data available" /></Card>
      ) : (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Object.entries(data.kpis || {}).map(([key, kpi]) => renderKPICard(key, kpi))}
          </div>

          {/* Last Updated */}
          <div className="text-sm text-gray-500">
            Last updated: {data.last_updated}
          </div>

          {/* Quick Links */}
          <Card className="p-6 bg-white border border-gray-200 rounded-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                onClick={() => navigate('/leadership-performance/compare')}
                className="flex items-center gap-3 p-4 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors text-left"
              >
                <UserCheck size={24} className="text-blue-600" />
                <div>
                  <p className="font-semibold text-gray-900">Compare Leaders</p>
                  <p className="text-sm text-gray-600">Side-by-side performance comparison</p>
                </div>
              </button>

              <button
                onClick={() => navigate('/leadership-performance/provinces')}
                className="flex items-center gap-3 p-4 bg-green-50 rounded-lg hover:bg-green-100 transition-colors text-left"
              >
                <MapPin size={24} className="text-green-600" />
                <div>
                  <p className="font-semibold text-gray-900">Province Performance</p>
                  <p className="text-sm text-gray-600">Northern & Eastern province analytics</p>
                </div>
              </button>

              <button
                onClick={() => navigate('/leadership-performance/reports')}
                className="flex items-center gap-3 p-4 bg-purple-50 rounded-lg hover:bg-purple-100 transition-colors text-left"
              >
                <BarChart3 size={24} className="text-purple-600" />
                <div>
                  <p className="font-semibold text-gray-900">Generate Reports</p>
                  <p className="text-sm text-gray-600">Create PDF, Excel, CSV reports</p>
                </div>
              </button>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
