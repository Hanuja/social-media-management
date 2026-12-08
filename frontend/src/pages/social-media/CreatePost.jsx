import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowLeft, CalendarClock, Cloud, Eye, Save, Send, SlidersHorizontal, UploadCloud, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { canComposePost, canEditPost, effectivePostCopy, isDemoAccount, POST_OVERRIDE_FIELDS, postArray, postMedia, postRequestMessage, postService, postTargets, requirePostSuccess } from '../../services/postService'
import { socialAccountService } from '../../services/socialAccountService'
import { uploadService } from '../../services/uploadService'
import { campaignService } from '../../services/campaignService'
import { useFetch } from '../../hooks/useFetch'
import { PLATFORM_LIMITS } from '../../constants/platforms'
import { platformMeta } from '../../lib/utils'
import { PostCopy, PostMedia, PostMediaGallery, postToken } from '../../components/PostContent'
import { Badge, Button, Card, CardHeader, ErrorState, Field, Input, LoadingState, PageHeader, Select, Textarea } from '../../components/common'

const COPY_FIELDS = {
  caption: { label: 'Caption', placeholder: 'Write the post your audience will see…', maxLength: 10000, rows: 5 },
  description: { label: 'Description', placeholder: 'Add more context…', maxLength: 10000, rows: 3 },
  hashtags: { label: 'Hashtags', placeholder: '#Community #Updates', prefix: '#' },
  mentions: { label: 'Mentions', placeholder: '@account @partner', prefix: '@' },
  location: { label: 'Location', placeholder: 'City or place', maxLength: 255 },
}
const MAX_MEDIA = 10
const MAX_DESTINATIONS = 20
const ALLOWED_MEDIA = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm']
const listText = (value) => postArray(value).join(' ')
const tokens = (value, prefix) => [...new Set(value.split(/[\s,]+/).map((part) => postToken(part, prefix)).filter(Boolean))]
const sameAccount = (a, b) => String(a) === String(b)
const storageWarning = 'Local autosave is unavailable. Save a draft on the server before leaving.'

function planningDate(post) {
  const value = postArray(post?.schedules).find((item) => item.status === 'scheduled')?.scheduled_for || post?.scheduled_for
  const date = value ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function mediaPayload(media, post) {
  // An unchanged legacy-only URL can be kept by omitting the media fields on PATCH.
  const previous = postMedia(post)
  if (!postArray(post?.media).length && previous.length && JSON.stringify(media) === JSON.stringify(previous)) return {}
  const entries = media.map(({ url, mime, name }) => {
    const legacyName = /^\/(?:[\w.-]+\/)*uploads\/([a-f0-9]{32}\.[a-z]+)$/.exec(url)?.[1]
    return { url: legacyName ? `/api/uploads/media?file=${legacyName}` : url, ...(mime ? { mime } : {}), ...(name ? { name } : {}) }
  })
  return { media: entries, media_url: entries[0]?.url ?? null }
}

function initialForm(post) {
  return {
    title: post?.title || '', caption: post?.content || '', description: post?.description || '',
    hashtags: listText(post?.hashtags), mentions: listText(post?.mentions), location: post?.location || '',
    campaign_id: String(post?.campaign_id ?? ''), scheduled_for: planningDate(post), media: postMedia(post),
    targets: postTargets(post).filter((target) => target.account_id != null).map((target) => ({
      account_id: target.account_id, platform: target.platform, account_name: target.account_name,
      ...Object.fromEntries(POST_OVERRIDE_FIELDS.map((field) => [field, target[field] == null ? null :
        COPY_FIELDS[field].prefix ? listText(target[field]) : target[field]])),
    })),
  }
}

function readDraft(key, post) {
  const form = initialForm(post)
  let raw
  try { raw = localStorage.getItem(key) } catch { return { form, warning: storageWarning } }
  try {
    const saved = JSON.parse(raw)
    if (saved?.form && Array.isArray(saved.form.targets) && Array.isArray(saved.form.media)) {
      return { form: { ...form, ...saved.form }, raw, savedAt: saved.savedAt }
    }
  } catch { /* Ignore an unreadable local copy. */ }
  return { form, raw }
}

function copyValues(form) {
  return Object.fromEntries(POST_OVERRIDE_FIELDS.map((field) => {
    const value = form[field]
    const prefix = COPY_FIELDS[field].prefix
    return [field, value == null ? null : prefix ? tokens(value, prefix) : value.trim()]
  }))
}

function CopyField({ name, value, onChange, error }) {
  const { label, placeholder, maxLength, rows, prefix } = COPY_FIELDS[name]
  const Control = rows ? Textarea : Input
  return <Field label={label} hint={prefix ? 'Separate with spaces or commas' : undefined} error={error}>
    <Control value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} rows={rows} aria-invalid={error ? true : undefined} />
  </Field>
}

function PostEditor({ post, id, draftKey }) {
  const navigate = useNavigate()
  const fileRef = useRef(null)
  const mounted = useRef(false)
  const activeAction = useRef(null)
  const [initial] = useState(() => readDraft(draftKey, post))
  const [form, setForm] = useState(initial.form)
  const latestForm = useRef(initial.form)
  const localRaw = useRef(initial.raw)
  const [savedAt, setSavedAt] = useState(initial.savedAt)
  const [restored, setRestored] = useState(!!initial.savedAt)
  const [localWarning, setLocalWarning] = useState(initial.warning)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(null)
  const [upload, setUpload] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [previewId, setPreviewId] = useState('')
  const accounts = useFetch(() => socialAccountService.list({ include_demo: '1' }))
  const campaigns = useFetch(() => campaignService.list({}))

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  function updateForm(change) {
    const next = change(latestForm.current)
    latestForm.current = next
    if (mounted.current) { setForm(next); setErrors({}) }
    try {
      const previous = localStorage.getItem(draftKey)
      if (localRaw.current !== undefined && previous !== localRaw.current) {
        if (mounted.current) setLocalWarning('The browser draft changed in another tab. Save to the server to keep your current changes.')
        return
      }
      const time = Date.now()
      const raw = JSON.stringify({ form: next, savedAt: time })
      localStorage.setItem(draftKey, raw)
      localRaw.current = raw
      if (mounted.current) { setSavedAt(time); setLocalWarning(null) }
    } catch {
      if (mounted.current) setLocalWarning(storageWarning)
    }
  }

  function clearLocalDraft(expected) {
    try {
      if (expected && localStorage.getItem(draftKey) === expected) {
        localStorage.removeItem(draftKey)
        localRaw.current = null
      }
    } catch { /* A blocked browser store must not prevent a server save. */ }
  }

  function discardLocal() {
    if (!window.confirm('Discard the changes in this editor and restore the server version?')) return
    clearLocalDraft(localRaw.current)
    const baseline = initialForm(post)
    latestForm.current = baseline
    setForm(baseline)
    setSavedAt(null)
    setRestored(false)
    setErrors({})
  }

  const setValue = (name, value) => updateForm((current) => ({ ...current, [name]: value }))
  const accountItems = accounts.data?.items || []
  const accountFor = (id) => accountItems.find((account) => sameAccount(account.id, id))
  const connected = accountItems.filter((account) => account.status === 'connected' || isDemoAccount(account))
  const choices = [...connected, ...form.targets.filter((target) => !connected.some((account) => sameAccount(account.id, target.account_id)))
    .map((target) => ({ ...target, id: target.account_id, unavailable: !accounts.loading && !accounts.error }))]
  const selected = form.targets.find(({ account_id }) => sameAccount(account_id, previewId)) || form.targets[0]
  const account = selected && accountFor(selected.account_id)
  const { icon: PreviewIcon, label: platform } = platformMeta(selected?.platform)
  const preview = effectivePostCopy({ ...copyValues(form), content: form.caption }, selected && copyValues(selected))
  const limit = PLATFORM_LIMITS[selected?.platform === 'twitter' ? 'x' : selected?.platform]?.chars
  const characters = [preview.caption, preview.description, [...preview.hashtags, ...preview.mentions].join(' '),
    preview.location && `Location: ${preview.location}`].filter(Boolean).join('\n\n').length
  const busy = !!upload || !!saving
  const canSubmit = !post || ['draft', 'rejected'].includes(post.status)

  function toggleAccount(account) {
    const exists = latestForm.current.targets.some(({ account_id }) => sameAccount(account_id, account.id))
    if (!exists && latestForm.current.targets.length >= MAX_DESTINATIONS) {
      setErrors({ targets: `Select up to ${MAX_DESTINATIONS} destinations.` })
      return
    }
    updateForm((current) => ({ ...current, targets: exists ? current.targets.filter(({ account_id }) => !sameAccount(account_id, account.id)) : [
      ...current.targets, { account_id: account.id, platform: account.platform, account_name: account.account_name },
    ] }))
    if (!exists) setPreviewId(String(account.id))
  }

  function override(field, value) {
    updateForm((current) => ({ ...current, targets: current.targets.map((target) => (
      sameAccount(target.account_id, selected.account_id) ? { ...target, [field]: value } : target
    )) }))
  }

  async function uploadFiles(files) {
    if (!files.length || activeAction.current) return
    activeAction.current = 'upload'
    const failures = []
    try {
      for (const [index, file] of files.entries()) {
        if (!mounted.current) break
        if (latestForm.current.media.length >= MAX_MEDIA) {
          failures.push(`This post can have up to ${MAX_MEDIA} attachments. ${files.length - index} not uploaded.`)
          break
        }
        setUpload({ current: index + 1, total: files.length, name: file.name })
        try {
          if (file.size > 50 * 1024 * 1024) throw new Error('Max file size is 50 MB.')
          if (file.type && !ALLOWED_MEDIA.includes(file.type)) throw new Error('Choose JPG, PNG, GIF, WebP, MP4 or WebM.')
          const response = requirePostSuccess(await uploadService.upload(file))
          const uploaded = response.data ?? response
          if (!uploaded?.url) throw new Error('The server did not return a media URL.')
          const asset = { url: uploaded.url, mime: uploaded.mime || file.type, name: uploaded.name || file.name }
          updateForm((current) => ({ ...current, media: [...current.media, asset] }))
        } catch (error) {
          failures.push(`${file.name}: ${postRequestMessage(error.response?.data || error, 'Upload failed.')}`)
        }
      }
      if (mounted.current && failures.length) setErrors({ media: failures.join('\n') })
    } finally {
      activeAction.current = null
      if (mounted.current) setUpload(null)
    }
  }

  async function save(status) {
    if (activeAction.current || (status === 'pending' && !canSubmit)) return
    const fields = latestForm.current
    const { caption, ...copy } = copyValues(fields)
    const validation = {}
    const scheduleChanged = fields.scheduled_for !== planningDate(post)
    const date = scheduleChanged && fields.scheduled_for ? new Date(fields.scheduled_for) : null
    if ((status === 'pending' || date) && !fields.targets.length) validation.targets = 'Select at least one destination.'
    if (date && !(date.getTime() > Date.now())) validation.scheduled_for = 'Choose a date and time in the future.'
    if (status === 'pending' && !fields.media.length && fields.targets.some((target) => {
      const effective = effectivePostCopy({ ...copy, content: caption }, copyValues(target))
      return !effective.caption && !effective.description
    })) validation.caption = 'Every destination needs a caption, description, or attachment.'
    if (Object.keys(validation).length) { setErrors(validation); return }

    const payload = {
      ...copy, title: fields.title.trim(), content: caption, status,
      campaign_id: fields.campaign_id ? Number(fields.campaign_id) : null,
      ...mediaPayload(fields.media, post),
      targets: fields.targets.map(({ account_id, ...target }) => ({
        account_id, platform: target.platform, account_name: target.account_name, ...copyValues(target),
      })),
      account_id: fields.targets[0]?.account_id ?? null,
      ...(scheduleChanged ? { scheduled_for: date?.toISOString().replace(/\.\d{3}Z$/, '+00:00') ?? null } : {}),
    }
    const savedSnapshot = localRaw.current
    activeAction.current = 'save'
    setSaving(status)
    setErrors({})
    try {
      requirePostSuccess(await (id ? postService.update(id, payload) : postService.create(payload)))
      clearLocalDraft(savedSnapshot)
      if (mounted.current) {
        toast.success(status === 'pending' ? 'Submitted for approval' : 'Draft saved on the server')
        navigate('/posts')
      }
    } catch (error) {
      if (mounted.current) setErrors({ save: postRequestMessage(error, 'Could not save the post.') })
    } finally {
      activeAction.current = null
      if (mounted.current) setSaving(null)
    }
  }

  return (
    <div>
      <PageHeader title={id ? 'Edit Post' : 'Create New Post'} subtitle="Write once, then tailor your post for each destination."
        actions={<Link to="/posts" className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-ink-1 hover:bg-hover"><ArrowLeft className="h-4 w-4" /> All posts</Link>} />
      <form onSubmit={(e) => e.preventDefault()}>
        <fieldset disabled={busy} className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            {restored && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-hover px-4 py-3 text-xs text-ink-1">
              <p>Restored unsaved changes from this browser.</p><Button type="button" size="sm" variant="outline" onClick={discardLocal}>Discard local changes</Button>
            </div>}
            <Card>
              <CardHeader title="Post content" subtitle="Shared defaults for all selected accounts." />
              <div className="space-y-4 p-5">
                <Field label="Post title" hint="Internal name used in your content pipeline.">
                  <Input value={form.title} onChange={(e) => setValue('title', e.target.value)} placeholder="e.g. Community project update" maxLength={255} />
                </Field>
                {['caption', 'description'].map((name) => <CopyField key={name} name={name} value={form[name]} onChange={(value) => setValue(name, value)} error={errors[name]} />)}
                <div className="grid gap-4 sm:grid-cols-2">
                  {['hashtags', 'mentions', 'location'].map((name) => <CopyField key={name} name={name} value={form[name]} onChange={(value) => setValue(name, value)} />)}
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader title="Media" subtitle="Add shared images and videos. Live publishing currently supports one attachment per destination." action={<Badge>{form.media.length} attached</Badge>} />
              <div className="space-y-4 p-5">
                <input ref={fileRef} type="file" accept={ALLOWED_MEDIA.join(',')} multiple className="hidden" aria-label="Choose images and videos"
                  onChange={(e) => { const files = Array.from(e.target.files); e.target.value = ''; uploadFiles(files) }} />
                {!!form.media.length && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {form.media.map((asset, index) => <div key={`${asset.url}-${index}`} className="relative min-w-0 overflow-hidden rounded-xl border border-line bg-background">
                    <PostMedia asset={asset} className="aspect-video w-full object-contain" />
                    <button type="button" className="absolute right-2 top-2 rounded-lg border border-line bg-surface p-1.5 text-ink-1 hover:bg-hover" aria-label={`Remove ${asset.name || `attachment ${index + 1}`}`}
                      onClick={() => updateForm((current) => ({ ...current, media: current.media.filter((_, i) => i !== index) }))}><X className="h-4 w-4" /></button>
                    <p className="truncate px-2.5 py-2 text-xs text-ink-2" title={asset.name}>{asset.name || `Attachment ${index + 1}`}</p>
                  </div>)}
                </div>}
                <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); if (!busy) setDragOver(true) }} onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => { e.preventDefault(); setDragOver(false); if (!busy) uploadFiles(Array.from(e.dataTransfer.files)) }}
                  className={`flex w-full flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${dragOver ? 'border-primary bg-active' : 'border-line bg-background hover:border-primary hover:bg-hover'} disabled:cursor-wait`}>
                  <UploadCloud className="mb-1 h-5 w-5 text-ink-1" /><span className="text-sm font-bold text-ink-1">Drop images or videos here, or browse</span>
                  <span className="text-xs text-ink-2">JPG, PNG, GIF, WebP, MP4, WebM · up to 50 MB each</span>
                </button>
                {upload && <p role="status" className="break-words text-xs font-semibold text-ink-1">Uploading {upload.current} of {upload.total} · {upload.name}</p>}
                {errors.media && <p role="alert" className="whitespace-pre-line break-words text-xs text-ink-1">{errors.media}</p>}
              </div>
            </Card>

            <Card>
              <CardHeader title="Campaign & planning" subtitle="Organize this post without publishing it." action={<CalendarClock className="h-4 w-4 text-ink-1" />} />
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <div><Field label="Campaign"><Select value={form.campaign_id} onChange={(e) => setValue('campaign_id', e.target.value)}>
                  <option value="">No campaign</option>
                  {form.campaign_id && !(campaigns.data?.items || []).some((c) => String(c.id) === form.campaign_id) &&
                    <option value={form.campaign_id}>{post?.campaign_name || `Campaign #${form.campaign_id}`}</option>}
                  {(campaigns.data?.items || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select></Field>
                  {campaigns.error && <p className="mt-1 text-xs text-ink-1">Could not load campaigns. <button type="button" className="underline" onClick={campaigns.reload}>Retry</button></p>}
                </div>
                <Field label="Planning date (optional)" hint="Saved with either action. Calendar planning only; no automatic publishing." error={errors.scheduled_for}>
                  <Input type="datetime-local" value={form.scheduled_for} onChange={(e) => setValue('scheduled_for', e.target.value)} />
                </Field>
              </div>
            </Card>
          </div>

          <div className="min-w-0 space-y-6">
            <Card>
              <CardHeader title="Destinations" subtitle="Select accounts across platforms." action={<Badge tone="navy">{form.targets.length} selected</Badge>} />
              <div className="space-y-2 p-4">
                {accounts.loading && <LoadingState label="Loading accounts…" />}
                {accounts.error && <p className="text-xs text-ink-1">Could not load accounts. <button type="button" className="underline" onClick={accounts.reload}>Retry</button></p>}
                {!accounts.loading && !accounts.error && !connected.length && <p className="text-xs text-ink-2">No connected accounts. <Link to="/accounts" className="font-semibold text-ink-1 underline">Connect an account</Link></p>}
                <div className="max-h-72 space-y-1.5 overflow-y-auto">{choices.map((a) => {
                  const { icon: Icon, label } = platformMeta(a.platform)
                  const checked = form.targets.some(({ account_id }) => sameAccount(account_id, a.id))
                  return <label key={a.id} className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 ${checked ? 'border-line bg-hover' : 'border-line hover:bg-hover'}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggleAccount(a)} className="h-4 w-4 shrink-0 accent-primary" />
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary text-surface"><Icon className="h-3.5 w-3.5" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-ink-1">{a.account_name || `Account #${a.id}`}</span><span className="block text-[11px] text-ink-2">{label}</span></span>
                    {isDemoAccount(a) && <Badge tone="flag">Demo</Badge>}{a.unavailable && <Badge tone="amber">Unavailable</Badge>}
                  </label>
                })}</div>
                {errors.targets && <p role="alert" className="text-xs text-ink-1">{errors.targets}</p>}
              </div>
            </Card>

            <Card>
              <CardHeader title="Live preview" subtitle="An approximation, not a published post." action={<Eye className="h-4 w-4 text-ink-1" />} />
              <div className="space-y-4 p-4">
                {selected && <Field label="Preview as"><Select value={selected.account_id} onChange={(e) => setPreviewId(e.target.value)}>
                  {form.targets.map((target) => <option key={target.account_id} value={target.account_id}>{platformMeta(target.platform).label} · {accountFor(target.account_id)?.account_name || target.account_name || `Account #${target.account_id}`}</option>)}
                </Select></Field>}
                <div className="min-w-0 space-y-3 rounded-xl border border-line bg-background p-3.5">
                  <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-surface"><PreviewIcon className="h-4 w-4" /></span>
                    <div className="min-w-0"><p className="truncate text-xs font-bold text-ink-1">{account?.account_name || selected?.account_name || 'Shared post'}</p><p className="truncate text-[11px] text-ink-2">{account?.handle || (selected ? platform : 'No destination selected')}</p></div>
                  </div>
                  <PostCopy copy={preview} placeholder="No caption" /><PostMediaGallery media={form.media} />
                </div>
                {limit && <p className={`text-xs ${characters > limit ? 'font-semibold text-ink-1' : 'text-ink-2'}`}>{characters.toLocaleString()} / {limit.toLocaleString()} characters · {platform}{characters > limit ? ' · over the suggested limit' : ''}</p>}
                {selected && <details className="rounded-xl border border-line p-3">
                  <summary className="cursor-pointer text-xs font-bold text-ink-1"><SlidersHorizontal className="mr-1.5 inline h-3.5 w-3.5" /> Customize this destination</summary>
                  <p className="mb-3 mt-2 text-[11px] text-ink-2">Fields inherit the shared post unless overridden. An empty override removes that field for this destination.</p>
                  <div className="space-y-2.5">{POST_OVERRIDE_FIELDS.map((field) => {
                    const enabled = selected[field] != null
                    return <div key={field} className="rounded-lg bg-background px-2.5 py-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-ink-1"><input type="checkbox" className="accent-primary" checked={enabled} onChange={(e) => override(field, e.target.checked ? form[field] : null)} /> Override {COPY_FIELDS[field].label.toLowerCase()}</label>
                      {enabled && <div className="mt-2"><CopyField name={field} value={selected[field]} onChange={(value) => override(field, value)} /></div>}
                    </div>
                  })}</div>
                </details>}
              </div>
            </Card>

            <Card className="space-y-3 p-4">
              <p role="status" className={`flex items-start gap-2 text-xs ${localWarning ? 'text-ink-1' : 'text-ink-2'}`}><Cloud className="h-4 w-4 shrink-0" />{localWarning || (savedAt ? `Autosaved on this device at ${new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Local autosave is on')}</p>
              {errors.save && <p role="alert" className="rounded-lg bg-hover p-2.5 text-xs text-ink-1">{errors.save} Your changes are still in the editor.</p>}
              {(errors.caption || errors.targets || errors.scheduled_for) && <p role="alert" className="text-xs text-ink-1">Review the highlighted fields before saving.</p>}
              <div className="grid gap-2"><Button type="button" icon={Save} loading={saving === 'draft'} disabled={busy} onClick={() => save('draft')}>Save draft</Button>
                <Button type="button" icon={Send} variant="outline" loading={saving === 'pending'} disabled={busy} onClick={() => save('pending')}>Submit for approval</Button>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-2">Save on the server or send to Post Approvals. Neither action publishes externally.</p>
            </Card>
          </div>
        </fieldset>
      </form>
    </div>
  )
}

function EditPost({ id, user, draftKey }) {
  const { data, loading, error, reload } = useFetch(() => postService.show(id).then(requirePostSuccess))
  if (loading) return <LoadingState label="Loading post…" />
  if (error) return <ErrorState message={postRequestMessage(error)} onRetry={reload} />
  if (!canEditPost(user, data)) return <ErrorState message="This post cannot be edited in its current state or by your account." />
  return <PostEditor id={id} post={data} draftKey={draftKey} />
}

export default function CreatePost() {
  const { user } = useAuth()
  const { id } = useParams()
  if (!canComposePost(user) || user.id == null) return <ErrorState message="Your account has read-only access to posts." />
  const draftKey = `pm:post-draft:v1:${user.id}:${id ? `edit:${id}` : 'new'}`
  return id ? <EditPost key={draftKey} id={id} user={user} draftKey={draftKey} /> : <PostEditor key={draftKey} draftKey={draftKey} />
}
