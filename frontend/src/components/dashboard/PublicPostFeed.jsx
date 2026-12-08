import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, ExternalLink, Heart, MessageCircle, Share2, Eye } from 'lucide-react'
import { Card, CardHeader, Badge, EmptyState } from '../common'
import { platformMeta, SENTIMENT_META, POST_STATUS_META, formatNumber, timeAgo } from '../../lib/utils'

function PostCard({ post, index }) {
  const meta = platformMeta(post.platform)
  const Icon = meta.icon
  const sent = SENTIMENT_META[post.sentiment] || SENTIMENT_META.neutral
  const stat = POST_STATUS_META[post.status] || POST_STATUS_META.new

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="rounded-2xl border border-[#E5E7EB] bg-white p-4 transition hover:border-[#60A5FA] hover:shadow-[var(--shadow-card)]"
    >
      <div className="flex items-start gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: meta.color }}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="text-[15px] font-semibold text-[#111827]">{post.author_name || post.author_handle || 'Unknown'}</span>
            <span className="text-[13px] text-[#6B7280]">{meta.label} · {timeAgo(post.published_at || post.detected_at)}</span>
          </div>
          {post.leader_name && (
            <p className="mt-1 text-[13px] font-semibold text-[#2563EB]">re: {post.leader_name}{post.leader_party ? ` (${post.leader_party})` : ''}</p>
          )}
          <p className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-[#111827]">{post.content}</p>
          {post.keyword && (
            <Badge tone="flag" className="mt-2.5">#{post.keyword}</Badge>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[13px] font-medium text-[#6B7280]">
            <span className="flex items-center gap-1.5"><Heart className="h-3.5 w-3.5" /> {formatNumber(post.likes)}</span>
            <span className="flex items-center gap-1.5"><MessageCircle className="h-3.5 w-3.5" /> {formatNumber(post.comments)}</span>
            <span className="flex items-center gap-1.5"><Share2 className="h-3.5 w-3.5" /> {formatNumber(post.shares)}</span>
            <span className="flex items-center gap-1.5"><Eye className="h-3.5 w-3.5" /> {formatNumber(post.impressions)}</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <Badge className={sent.classes}><span className={`h-2 w-2 rounded-full ${sent.dot}`} />{sent.label}</Badge>
          <Badge className={stat.classes}>{stat.label}</Badge>
          {post.post_url && (
            <a href={post.post_url} target="_blank" rel="noreferrer"
              className="mt-1 flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] hover:underline">
              View <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </motion.div>
  )
}

export default function PublicPostFeed({ posts = [], loading }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="Public Post Monitoring"
        subtitle="Live mentions detected across platforms"
        action={<Link to="/detected" className="flex items-center gap-1.5 text-[14px] font-semibold text-[#2563EB] hover:underline">View all <ArrowRight className="h-4 w-4" /></Link>}
      />
      <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ maxHeight: 560 }}>
        {loading && <p className="py-8 text-center text-[14px] text-[#6B7280]">Loading feed…</p>}
        {!loading && posts.length === 0 && (
          <EmptyState title="No posts detected" hint="Public posts matching your keywords will appear here." />
        )}
        {!loading && posts.map((p, i) => <PostCard key={p.id} post={p} index={i} />)}
      </div>
    </Card>
  )
}
