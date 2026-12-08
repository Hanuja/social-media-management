// Platform publishing constraints (public platform documentation values).
// Used for client-side character counters and media hints.
export const PLATFORM_LIMITS = {
  facebook:  { label: 'Facebook',  chars: 63206, media: 'Images & video', maxVideoMb: 4096 },
  instagram: { label: 'Instagram', chars: 2200,  media: 'Images, video & reels', maxVideoMb: 300 },
  youtube:   { label: 'YouTube',   chars: 5000,  media: 'Video', maxVideoMb: 256000 },
  tiktok:    { label: 'TikTok',    chars: 2200,  media: 'Video', maxVideoMb: 4096 },
  linkedin:  { label: 'LinkedIn',  chars: 3000,  media: 'Images, video & documents', maxVideoMb: 5120 },
  x:         { label: 'X',         chars: 280,   media: 'Images, GIF & video', maxVideoMb: 512 },
}

export const ALL_PLATFORMS = Object.keys(PLATFORM_LIMITS)
