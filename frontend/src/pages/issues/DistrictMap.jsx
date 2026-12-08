import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { Badge } from '../../components/common'
import { formatNumber } from '../../lib/utils'

// Interactive Sri Lanka district map. Each of the 25 districts is plotted at its real
// latitude/longitude; marker size reflects the number of collected posts that reliably
// identify that district. No fabricated geography or counts.
const PROVINCE_COLORS = {
  Western: '#2563EB', Central: '#06B6D4', Southern: '#16A36A', Northern: '#8B5CF6',
  Eastern: '#F59E0B', 'North Western': '#0EA5E9', 'North Central': '#84CC16',
  Uva: '#DC4545', Sabaragamuwa: '#EC4899',
}
const LNG_MIN = 79.5, LNG_MAX = 82.0, LAT_MIN = 5.8, LAT_MAX = 10.0
const projectX = (lng) => 24 + ((Number(lng) - LNG_MIN) / (LNG_MAX - LNG_MIN)) * 252
const projectY = (lat) => 416 - ((Number(lat) - LAT_MIN) / (LAT_MAX - LAT_MIN)) * 392

export default function DistrictMap({ districts = [], onSelect }) {
  const [hover, setHover] = useState(null)
  const maxPosts = Math.max(1, ...districts.map((d) => Number(d.posts) || 0))
  const hovered = districts.find((d) => d.slug === hover)
  const withData = districts.filter((d) => (Number(d.posts) || 0) > 0)

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <div className="relative mx-auto w-full max-w-[300px]">
        <svg viewBox="0 0 300 440" className="h-auto w-full" role="img" aria-label="Sri Lanka district map">
          <rect x="0" y="0" width="300" height="440" rx="16" fill="#F8FAFC" />
          {/* Graticule for orientation */}
          {[80, 81].map((lng) => (
            <line key={lng} x1={projectX(lng)} y1="16" x2={projectX(lng)} y2="424" stroke="#E5E7EB" strokeWidth="1" strokeDasharray="3 4" />
          ))}
          {[7, 8, 9].map((lat) => (
            <line key={lat} x1="16" y1={projectY(lat)} x2="284" y2={projectY(lat)} stroke="#E5E7EB" strokeWidth="1" strokeDasharray="3 4" />
          ))}
          {districts.map((d) => {
            const posts = Number(d.posts) || 0
            const color = PROVINCE_COLORS[d.province] || '#2563EB'
            const r = posts > 0 ? 6 + Math.sqrt(posts / maxPosts) * 14 : 4.5
            const x = projectX(d.lng), y = projectY(d.lat)
            const active = hover === d.slug
            return (
              <g key={d.slug} onMouseEnter={() => setHover(d.slug)} onMouseLeave={() => setHover(null)}
                onClick={() => onSelect?.(d.slug)} className="cursor-pointer">
                {posts > 0 && <circle cx={x} cy={y} r={r + 4} fill={color} opacity={active ? 0.25 : 0.12} />}
                <circle cx={x} cy={y} r={r} fill={posts > 0 ? color : '#FFFFFF'} stroke={color}
                  strokeWidth={posts > 0 ? 1.5 : 1.5} opacity={posts > 0 ? 0.9 : 0.5}
                  style={{ transition: 'all 0.15s' }} transform={active ? `translate(0,0)` : undefined} />
                {active && <circle cx={x} cy={y} r={r + 2} fill="none" stroke={color} strokeWidth="2" />}
              </g>
            )
          })}
        </svg>
        {hovered && (
          <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-xl border border-line bg-white px-3 py-2 text-center shadow-lg">
            <p className="text-[13px] font-bold text-ink-1">{hovered.name_en}</p>
            <p className="text-[11px] text-ink-2">{hovered.province} Province</p>
            <p className="text-[12px] font-semibold text-primary">{formatNumber(hovered.posts || 0)} posts</p>
          </div>
        )}
      </div>

      <div className="flex-1">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(PROVINCE_COLORS).map(([prov, color]) => (
            <span key={prov} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-0.5 text-[11px] font-medium text-ink-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />{prov}
            </span>
          ))}
        </div>
        <div className="mt-4">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-ink-1">
            <MapPin className="h-3.5 w-3.5 text-primary" /> Districts with collected posts
          </p>
          {withData.length === 0 ? (
            <p className="rounded-xl border border-line bg-hover/30 p-3 text-[12px] leading-relaxed text-ink-2">
              No collected posts carry a reliable district yet. District markers stay hollow until real source data
              identifies a location — we never assign districts without evidence.
            </p>
          ) : (
            <div className="space-y-1.5">
              {withData.sort((a, b) => (b.posts || 0) - (a.posts || 0)).slice(0, 8).map((d) => (
                <button key={d.slug} onClick={() => onSelect?.(d.slug)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-hover">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: PROVINCE_COLORS[d.province] || '#2563EB' }} />
                  <span className="flex-1 truncate text-[13px] font-semibold text-ink-1">{d.name_en}</span>
                  <Badge tone="navy">{formatNumber(d.posts)} posts</Badge>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}