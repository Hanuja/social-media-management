import * as apiModule from './api'

const { api } = apiModule

export const POST_OVERRIDE_FIELDS = ['caption', 'description', 'hashtags', 'mentions', 'location']
const editableStatuses = ['draft', 'rejected']
const retryableTargetStatuses = ['', 'ready', 'failed']

export const isPostAdmin = (user) => ['admin', 'super_admin'].includes(user?.role)
export const canComposePost = (user) => isPostAdmin(user) || user?.role === 'editor'
export const canManagePost = (user, post) => isPostAdmin(user) || (
  user?.role === 'editor' && user.id != null && post?.author_id != null && String(user.id) === String(post.author_id)
)
const hasDeliveryAttempt = (post) => postTargets(post).some(
  ({ status, external_url, error_message }) => ['published', 'submitted', 'publishing', 'unknown', 'failed'].includes(status) || !!external_url || !!error_message,
)
export const canEditPost = (user, post) => canManagePost(user, post) && editableStatuses.includes(post?.status) && !hasDeliveryAttempt(post)
export const canWithdrawPost = (user, post) => canManagePost(user, post) && post?.status === 'pending' && !hasDeliveryAttempt(post)
export const canDeletePost = canEditPost
export const canPublishPost = (user, post) => isPostAdmin(user) && ['approved', 'partial'].includes(post?.status)
export const isPublishCandidate = ({ status }) => retryableTargetStatuses.includes(status ?? '')
export const isDemoAccount = (account) => [true, 1, '1', 'true', 't'].includes(account?.is_demo) || account?.status === 'demo'
export const explicitlyOff = (value) => [false, 0, '0', 'false', 'f'].includes(value)

export function postArray(value) {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return []
  try {
    const decoded = JSON.parse(value)
    return Array.isArray(decoded) ? decoded : []
  } catch {
    return []
  }
}

export function postTargets(post) {
  const targets = postArray(post?.targets).filter((target) => target?.account_id != null || target?.platform)
  if (targets.length || !post?.account_id) return targets
  return [{ account_id: post.account_id, account_name: post.account_name, platform: post.platform, handle: post.handle, is_demo: post.is_demo }]
}

export function postMedia(post) {
  const assets = postArray(post?.media).filter((asset) => typeof asset?.url === 'string' && asset.url)
  if (!assets.length && post?.media_url) assets.push({ url: post.media_url, mime: post.media_mime, name: post.media_name })
  return assets.map(({ url, mime, name }) => ({ url, mime: mime || '', name: name || '' }))
}

export function resolvePostMediaUrl(url) {
  if (!/^(?:https?:\/\/|\/(?!\/))/i.test(url || '')) return undefined
  const helper = Reflect.get(apiModule, 'mediaUrl')
  return typeof helper === 'function' ? helper(url) : url
}

export function effectivePostCopy(post, target) {
  return Object.fromEntries(POST_OVERRIDE_FIELDS.map((field) => {
    const value = target?.[field] ?? (field === 'caption' ? post?.content : post?.[field])
    return [field, ['hashtags', 'mentions'].includes(field) ? postArray(value) : value || '']
  }))
}

export function postRequestMessage(error, fallback = 'Request failed.') {
  const details = Object.values(error?.errors || error?.payload?.errors || {}).flat()
    .filter((value) => typeof value === 'string' && value !== error?.message)
  return [error?.message || fallback, ...new Set(details)].join(' · ')
}

export function requirePostSuccess(response) {
  if (response?.success === false) {
    const error = new Error(response.message || 'Request failed.')
    error.payload = response
    throw error
  }
  return response
}

export const postService = {
  // Owned content
  list: (params) => api.get('/api/posts', { params }),
  show: (id) => api.get('/api/posts/show', { params: { id } }),
  create: (data) => api.post('/api/posts', data),
  update: (id, data) => api.patch('/api/posts/update', { ...data, id }),
  remove: (id) => api.post('/api/posts/delete', { id }),
  publish: (id, accountIds, continueInstagram = false) => api.post('/api/posts/publish', {
    id, ...(accountIds ? { account_ids: accountIds } : {}), ...(continueInstagram ? { continue_instagram: true } : {}),
  }, { timeout: 300000 }),

  // Approvals
  approvals: (params) => api.get('/api/approvals', { params }),
  approve: (post_id, comment) => api.post('/api/approvals', { post_id, action: 'approved', comment }),
  reject: (post_id, comment) => api.post('/api/approvals', { post_id, action: 'rejected', comment }),

  // Scheduling
  schedule: (params) => api.get('/api/schedule', { params }),
  reschedule: (id, scheduled_for) => api.post('/api/schedule/update', { id, scheduled_for }),
  setAutoPublish: (id, auto_publish) => api.post('/api/schedule/update', { id, auto_publish }),
  cancelSchedule: (id) => api.post('/api/schedule/cancel', { id }),

  // Published
  published: (params) => api.get('/api/published', { params }),
}
