import { Film, ImageOff, MapPin } from 'lucide-react'
import { Badge } from './common'
import { resolvePostMediaUrl } from '../services/postService'

export function postToken(value, prefix) {
  const token = String(value || '').replace(/^[#@]+/, '')
  return token ? `${prefix}${token}` : ''
}

export function PostCopy({ copy, placeholder }) {
  const tags = [
    ...(copy.hashtags || []).map((tag) => postToken(tag, '#')),
    ...(copy.mentions || []).map((mention) => postToken(mention, '@')),
  ].filter(Boolean)
  return (
    <div className="space-y-2 break-words text-sm">
      {(copy.caption || placeholder) && <p className={`whitespace-pre-wrap leading-relaxed ${copy.caption ? 'text-ink-1' : 'text-ink-2'}`}>{copy.caption || placeholder}</p>}
      {copy.description && <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink-2">{copy.description}</p>}
      {!!tags.length && <div className="flex flex-wrap gap-1.5">{[...new Set(tags)].map((tag) => <Badge key={tag} tone="blue">{tag}</Badge>)}</div>}
      {copy.location && <p className="flex items-start gap-1.5 text-xs text-ink-2"><MapPin className="mt-0.5 h-3 w-3 shrink-0" />{copy.location}</p>}
    </div>
  )
}

export function PostMedia({ asset, thumbnail = false, className = '' }) {
  const url = resolvePostMediaUrl(asset.url)
  const isVideo = /^video\//i.test(asset.mime) || (!asset.mime && /\.(mp4|webm|mov|m4v)(?:[?#&]|$)/i.test(asset.url))
  if (!url || (isVideo && thumbnail)) {
    const Icon = url ? Film : ImageOff
    return <span className={`grid place-items-center bg-hover text-ink-2 ${className}`} title={asset.name || (url ? 'Video' : 'Media unavailable')}><Icon className="h-5 w-5" /></span>
  }
  return isVideo
    ? <video src={url} controls playsInline preload="metadata" aria-label={asset.name || 'Post video'} className={`bg-background ${className}`} />
    : <img src={url} alt={thumbnail ? '' : asset.name || 'Post image'} loading="lazy" className={className} />
}

export function PostMediaGallery({ media }) {
  if (!media.length) return null
  return (
    <div className={`grid gap-2 ${media.length > 1 ? 'grid-cols-2' : ''}`}>
      {media.map((asset, index) => <PostMedia key={`${asset.url}-${index}`} asset={asset} className="aspect-video w-full rounded-xl bg-background object-contain" />)}
    </div>
  )
}
