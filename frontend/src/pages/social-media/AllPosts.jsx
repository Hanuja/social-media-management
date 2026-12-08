import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ExternalLink, Eye, Image as ImageIcon, Pencil, Plus, Search, Send, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { canComposePost, canDeletePost, canEditPost, canPublishPost, canWithdrawPost, effectivePostCopy, explicitlyOff, isDemoAccount, isPublishCandidate, postArray, postMedia, postRequestMessage, postService, postTargets, requirePostSuccess } from '../../services/postService'
import { socialAccountService } from '../../services/socialAccountService'
import { useFetch } from '../../hooks/useFetch'
import { useDebounce } from '../../hooks/useDebounce'
import { PostCopy, PostMedia, PostMediaGallery } from '../../components/PostContent'
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Modal, PageHeader, Pagination, TableSkeleton } from '../../components/common'
import { CONTENT_STATUS_META, formatDateTime, platformMeta } from '../../lib/utils'

const FILTERS = [
  ['', 'All'], ['draft', 'Draft'], ['pending', 'Pending approval'], ['approved', 'Approved'],
  ['rejected', 'Rejected'], ['partial', 'Partial'], ['published', 'Published'],
]
const OUTCOMES = {
  partial: ['Partially delivered', 'amber'], submitted: ['Submitted', 'blue'], published: ['Published', 'green'],
  failed: ['Failed', 'red'], unknown: ['Unknown', 'amber'], skipped: ['Skipped', 'slate'],
  publishing: ['Publishing', 'blue'], ready: ['Ready', 'slate'],
}
const EXTERNAL_OUTCOMES = ['unknown', 'submitted', 'published', 'publishing']
const rowAction = 'inline-flex items-center gap-1 rounded-lg p-1.5 text-ink-2 hover:bg-hover hover:text-primary'
const createAction = 'inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-surface shadow-sm ring-1 ring-inset ring-primary hover:bg-hover hover:text-ink-1 active:bg-active'
const accountKey = (id) => String(id)
const accountName = (target) => target.account_name || (target.account_id != null ? `Account #${target.account_id}` : platformMeta(target.platform).label)
const safeExternalUrl = (url) => /^https?:\/\//i.test(url || '') ? url : undefined
const disabledSetting = (source) => ['publishing_enabled', 'publish_enabled'].some((key) => explicitlyOff(source?.[key]))
const platformEnabled = (accounts, platform) => (!accounts?.publish_providers || accounts.publish_providers[platform] === true)
  && ![accounts?.oauth_providers, accounts?.publishing_providers].some((flags) => explicitlyOff(flags?.[platform]))

function isAccountReady(target, account, accounts) {
  const connected = account?.status === 'connected' || (account?.status === 'expired' && account.can_refresh === true)
  return connected && !isDemoAccount(target) && !isDemoAccount(account) && !explicitlyOff(account.has_identity)
    && platformEnabled(accounts, account.platform)
    && ![target, account].some((source) => disabledSetting(source) || explicitlyOff(source.can_publish) || explicitlyOff(source.publish_ready))
}

function StatusBadge({ status }) {
  const outcome = OUTCOMES[status]
  if (outcome) return <Badge tone={outcome[1]}>{outcome[0]}</Badge>
  const meta = CONTENT_STATUS_META[status]
  return <Badge tone={meta ? null : undefined} className={meta?.classes}>{meta?.label || status || 'Not attempted'}</Badge>
}

function PlatformMark({ platform }) {
  const { icon: Icon, label } = platformMeta(platform)
  return <span title={label} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary text-surface"><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>
}

function readyDestinations(post, accounts, attempt) {
  const targets = postTargets(post)
  const byId = new Map((accounts?.items || []).map((account) => [accountKey(account.id), account]))
  if (disabledSetting(post) || disabledSetting(accounts)) return { error: 'Publishing is not enabled for this workspace.' }
  if (!targets.length) return { error: 'This post has no destinations to publish to.' }
  if (targets.every((target) => isDemoAccount(target) || isDemoAccount(byId.get(accountKey(target.account_id))))) {
    return { error: 'All selected destinations are demo accounts. Demo accounts cannot publish externally.' }
  }
  if (attempt?.uncertain || attempt?.results.some((result) => EXTERNAL_OUTCOMES.includes(result.status) &&
    targets.some((target) => accountKey(target.account_id) === accountKey(result.account_id) && isPublishCandidate(target)))) {
    return { error: 'The previous attempt is not fully reflected in the saved statuses. Verify the destination before trying again.' }
  }
  const candidates = targets.filter(isPublishCandidate)
  const live = candidates.filter((target) => !isDemoAccount(target) && !isDemoAccount(byId.get(accountKey(target.account_id))))
  if (live.length && live.every((target) => !platformEnabled(accounts, byId.get(accountKey(target.account_id))?.platform || target.platform))) {
    return { error: 'Publishing is not enabled for the selected platforms.' }
  }
  const ready = live.filter((target) => isAccountReady(target, byId.get(accountKey(target.account_id)), accounts))
  if (!ready.length) {
    return { error: candidates.length
      ? 'No live destination is ready to publish. Check account connections and publishing permissions.'
      : 'No destinations can be retried. Submitted, published, and unknown outcomes are not retried.' }
  }
  return { ready }
}

function PostDialog({ item, intent, user, onClose, onRefresh, attempt, onAttempt }) {
  const id = item.id
  const { data: post, loading, error, reload } = useFetch(() => postService.show(id).then(requirePostSuccess))
  const [checking, setChecking] = useState(intent === 'publish')
  const checkAccounts = checking || canPublishPost(user, post || item)
  const accounts = useFetch(() => socialAccountService.list({ include_demo: '1' }).then(requirePostSuccess), {}, {
    immediate: checkAccounts, deps: [checkAccounts],
  })
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [withdrawBusy, setWithdrawBusy] = useState(false)
  const [withdrawError, setWithdrawError] = useState(null)
  const sending = useRef(false)
  const targets = postTargets(post || item)
  const results = new Map((attempt?.results || []).map((result) => [accountKey(result.account_id), result]))
  const readiness = !checking || sent || loading || accounts.loading || !post || !accounts.data ? null :
    canPublishPost(user, post) ? readyDestinations(post, accounts.data, attempt) : { error: 'Only approved or partially delivered posts can be published.' }

  function canContinue(target) {
    return !loading && !accounts.loading && !accounts.error && canPublishPost(user, post) && !attempt?.uncertain
      && !disabledSetting(post) && !disabledSetting(accounts.data) && target.status === 'submitted'
      && target.platform === 'instagram' && target.external_id && accounts.data?.publish_providers?.instagram === true
      && !['unknown', 'published', 'publishing'].includes(results.get(accountKey(target.account_id))?.status)
      && isAccountReady(target, accounts.data.items?.find((account) => accountKey(account.id) === accountKey(target.account_id)), accounts.data)
  }

  async function publish(target) {
    if (sending.current || !canPublishPost(user, post) || (target && !canContinue(target))) return
    const accountIds = (target ? [target] : readiness?.ready || []).map(({ account_id }) => Number(account_id))
    if (!accountIds.length || (target && !window.confirm(`Publish to ${accountName(target)} if Instagram has finished processing?`))) return
    sending.current = true
    setBusy(true)
    setSent(true)
    let payload
    let requestError
    let uncertain = false
    try {
      payload = requirePostSuccess(await postService.publish(id, accounts.data.publish_providers ? accountIds : undefined, Boolean(target)))
    } catch (e) {
      payload = e.payload
      requestError = [404, 405, 501].includes(e.status) ? 'Publishing is not enabled on this server.' : postRequestMessage(e, 'Publishing failed.')
      const refused = /demo|\bdisabled\b|not (?:enabled|configured|supported)/i.test(requestError)
      uncertain = !refused && (!e.status || e.status === 408 || e.status >= 500)
    }
    const data = payload?.data
    const publishedResults = postArray(data?.results ?? data?.targets).map((result) => ({
      ...result, message: result.message || result.error_message,
    }))
    if (!requestError && !publishedResults.length) {
      requestError = 'The server returned no destination outcomes. Verify the latest statuses before trying again.'
      uncertain = true
    }
    onAttempt(id, { status: data?.status, results: publishedResults, error: requestError, uncertain })
    try { await Promise.all([reload(), onRefresh()]) }
    finally { sending.current = false; setBusy(false) }
  }

  async function withdraw() {
    if (sending.current || !canWithdrawPost(user, post)) return
    sending.current = true
    setWithdrawBusy(true)
    setWithdrawError(null)
    try {
      requirePostSuccess(await postService.update(id, { status: 'draft' }))
      toast.success('Withdrawn to draft')
      await Promise.all([reload(), onRefresh()])
    } catch (error) { setWithdrawError(postRequestMessage(error, 'Could not withdraw this post.')) }
    finally { sending.current = false; setWithdrawBusy(false) }
  }

  const close = () => { if (!sending.current) onClose() }
  const schedule = postArray(post?.schedules).find(({ status }) => status === 'scheduled')?.scheduled_for || post?.scheduled_for
  return (
    <Modal open onClose={close} title={post?.title || item.title || 'Post details'} subtitle="Post details and destination outcomes" wide>
      <div className="space-y-4">
        {attempt && <div role={attempt.error ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-xs ${attempt.error ? 'border-line bg-hover text-ink-1' : 'border-line bg-background text-ink-1'}`}>
          <div className="flex flex-wrap items-center gap-2"><strong>Last publish attempt</strong>{attempt.status && <StatusBadge status={attempt.status} />}</div>
          {attempt.error && <p className="mt-1">{attempt.error}</p>}
          {attempt.uncertain && <p className="mt-1">Delivery could not be confirmed. Check the destination before trying again.</p>}
        </div>}
        {loading && <LoadingState label={busy ? 'Refreshing publishing outcomes…' : 'Loading post details…'} />}
        {error && <ErrorState message={`Could not refresh post details: ${postRequestMessage(error)}`} onRetry={reload} />}
        {post && <>
          <div className="flex flex-wrap items-center gap-2"><StatusBadge status={post.status} />{post.campaign_name && <Badge tone="flag">{post.campaign_name}</Badge>}</div>
          <div className="rounded-xl bg-background p-4"><PostCopy copy={effectivePostCopy(post)} placeholder="No caption" /></div>
          <PostMediaGallery media={postMedia(post)} />
          <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
            {[['Author', post.author_name], ['Created', formatDateTime(post.created_at)], ['Planning date', schedule ? formatDateTime(schedule) : null]].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-background px-3 py-2"><dt className="text-[10px] font-bold uppercase text-ink-2">{label}</dt><dd className="mt-0.5 font-semibold text-ink-1">{value || '—'}</dd></div>
            ))}
          </dl>
        </>}
        {(!loading || attempt) && <section className="space-y-2" aria-label="Destinations">
          <h4 className="text-sm font-bold text-ink-1">Destinations <span className="font-normal text-ink-2">({targets.length})</span></h4>
          {!targets.length && <p className="text-xs text-ink-2">No accounts selected.</p>}
          {targets.map((target, index) => {
            const update = results.get(accountKey(target.account_id))
            const status = (post && target.status) || update?.status || target.status
            const url = safeExternalUrl(target.external_url)
            return <div key={target.account_id ?? `${target.platform}-${index}`} className="space-y-2 rounded-xl border border-line p-3">
              <div className="flex items-start gap-2.5">
                <PlatformMark platform={target.platform} />
                <div className="min-w-0 flex-1"><p className="break-words text-xs font-bold text-ink-1">{accountName(target)}</p><p className="text-[11px] text-ink-2">{platformMeta(target.platform).label}</p></div>
                <StatusBadge status={status} />
              </div>
              {update?.status && update.status !== status && <div className="flex items-center gap-1.5 text-[11px] text-ink-2">Last attempt: <StatusBadge status={update.status} /></div>}
              {[...new Set([target.error_message, update?.message].filter(Boolean))].map((message) => <p key={message} className="break-words text-xs text-ink-2">{message}</p>)}
              {(status === 'unknown' || update?.status === 'unknown') && <p className="text-xs text-ink-1">Delivery could not be verified. Check the platform; do not retry this destination.</p>}
              {(status === 'submitted' || update?.status === 'submitted') && <p className="text-xs text-ink-2">Accepted by the platform; publication has not been confirmed.</p>}
              {canContinue(target) && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => publish(target)}>Continue Instagram</Button>
              )}
              {url && <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-ink-1 underline">View on platform <ExternalLink className="h-3 w-3" /></a>}
              {post && <details className="border-t border-line pt-2"><summary className="cursor-pointer text-xs font-semibold text-ink-1">Destination content</summary>
                <div className="mt-2"><PostCopy copy={effectivePostCopy(post, target)} placeholder="No caption" /></div>
              </details>}
            </div>
          })}
          {(attempt?.results || []).filter((result) => !targets.some((target) => accountKey(target.account_id) === accountKey(result.account_id))).map((result) => (
            <div key={result.account_id} className="rounded-xl border border-line p-3 text-xs text-ink-2"><div className="flex items-center justify-between gap-2"><strong>Account #{result.account_id}</strong><StatusBadge status={result.status} /></div>{result.message && <p className="mt-1 break-words">{result.message}</p>}</div>
          ))}
        </section>}
        {checking && !sent && (accounts.loading ? <LoadingState label="Checking destination readiness…" /> : accounts.error ?
          <ErrorState message={`Could not verify account readiness: ${postRequestMessage(accounts.error)}`} onRetry={accounts.reload} /> : readiness?.error ?
            <p role="alert" className="rounded-xl border border-line bg-hover p-3 text-xs font-semibold text-ink-1">{readiness.error}</p> : readiness?.ready &&
            <div className="space-y-3 rounded-xl border border-line bg-hover p-4 text-xs text-ink-1">
              <h4 className="text-sm font-bold">Publish to external accounts?</h4>
              <p>This can make the post public. Destinations eligible for this attempt:</p>
              <ul className="list-disc space-y-1 pl-5">{readiness.ready.map((target) => <li key={target.account_id}>{platformMeta(target.platform).label} · {accountName(target)}</li>)}</ul>
              <p>Demo, unavailable, submitted, published, and unknown destinations are not retried.</p>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={close}>Cancel</Button><Button variant="flag" icon={Send} onClick={() => publish()}>Confirm publish</Button></div>
            </div>)}
        {busy && <p role="status" className="text-xs font-semibold text-ink-1">Publishing request in progress…</p>}
        {withdrawError && <p role="alert" className="rounded-xl bg-hover p-3 text-xs text-ink-1">{withdrawError}</p>}
        {!checking && post && <div className="flex justify-end gap-2">
          {canEditPost(user, post) && <Link to={`/posts/${id}/edit`} className={createAction}><Pencil className="h-4 w-4" /> Edit post</Link>}
          {canWithdrawPost(user, post) && <Button variant="outline" loading={withdrawBusy} onClick={withdraw}>Withdraw to draft to edit</Button>}
          {canPublishPost(user, post) && <Button icon={Send} onClick={() => setChecking(true)}>Check publishing readiness</Button>}
        </div>}
      </div>
    </Modal>
  )
}

export default function AllPosts() {
  const { user } = useAuth()
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState(null)
  const [deletePost, setDeletePost] = useState(null)
  const [deleteError, setDeleteError] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const deleteLock = useRef(false)
  const [attempts, setAttempts] = useState({})
  const dq = useDebounce(q)
  const { data, loading, error, reload } = useFetch(
    () => postService.list({ status: status || undefined, q: dq || undefined, page, limit: 12 }).then(requirePostSuccess),
    {}, { deps: [status, dq, page] },
  )
  const items = data?.items || []
  const total = data?.total || 0
  const createLink = canComposePost(user) && <Link to="/posts/new" className={createAction}><Plus className="h-4 w-4" /> Create New Post</Link>

  async function remove() {
    if (deleteLock.current || !canDeletePost(user, deletePost)) return
    deleteLock.current = true
    setDeleting(true)
    setDeleteError(null)
    try {
      requirePostSuccess(await postService.remove(deletePost.id))
      toast.success('Post deleted')
      setDeletePost(null)
      if (items.length === 1 && page > 1) setPage(page - 1)
      else await reload()
    } catch (error) { setDeleteError(postRequestMessage(error, 'Could not delete the post.')) }
    finally { deleteLock.current = false; setDeleting(false) }
  }

  return (
    <div>
      <PageHeader title="All Posts" subtitle={`${total} post${total === 1 ? '' : 's'} in the content pipeline`} actions={createLink} />
      <Card className="mb-5">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map(([key, label]) => <button key={key} aria-pressed={status === key} onClick={() => { setStatus(key); setPage(1) }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${status === key ? 'bg-active text-ink-1' : 'bg-surface text-ink-2 hover:bg-hover hover:text-ink-1'}`}>{label}</button>)}
          </div>
          <div className="relative ml-auto min-w-[200px]"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" />
            <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Search posts…" aria-label="Search posts" className="pl-9" />
          </div>
        </div>
      </Card>

      <Card>
        {loading ? <TableSkeleton rows={6} cols={5} /> : error ? <ErrorState message={postRequestMessage(error)} onRetry={reload} /> :
          !items.length ? <EmptyState title="No posts found" hint={dq || status ? 'Try another search or status filter.' : 'Posts will appear here as they are created.'} action={!dq && !status && createLink} /> :
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead><tr className="border-b border-line text-[10px] font-bold uppercase tracking-wider text-ink-2">
                {['Post', 'Destinations', 'Author', 'Created', 'Status', 'Actions'].map((label) => <th key={label} scope="col" className={`px-4 py-3 ${label === 'Actions' ? 'text-right' : ''}`}>{label}</th>)}
              </tr></thead>
              <tbody>{items.map((p) => {
                const targets = postTargets(p)
                const [cover] = postMedia(p)
                return <tr key={p.id} className="border-b border-line/60 transition hover:bg-hover">
                  <td className="max-w-[280px] px-4 py-3.5"><div className="flex items-center gap-3">
                    {cover ? <PostMedia asset={cover} thumbnail className="h-10 w-10 shrink-0 rounded-lg object-cover" /> :
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-background text-ink-2"><ImageIcon className="h-4 w-4" /></span>}
                    <div className="min-w-0"><button onClick={() => setDetail({ item: p, intent: 'view' })} className="block max-w-full truncate text-left font-bold text-ink-1 hover:underline">{p.title || 'Untitled post'}</button>
                      <p className="truncate text-[11px] text-ink-2">{p.content || 'No caption'}</p></div>
                  </div></td>
                  <td className="max-w-[240px] px-4 py-3.5"><div className="space-y-1.5">
                    {targets.slice(0, 3).map((target, index) => <div key={target.account_id ?? `${target.platform}-${index}`} className="flex items-center gap-1.5">
                      <PlatformMark platform={target.platform} /><span title={accountName(target)} className="truncate text-xs font-semibold text-ink-1">{accountName(target)}</span>{target.status && <StatusBadge status={target.status} />}
                    </div>)}
                    {!targets.length && <span className="text-xs text-ink-2">No destination</span>}
                    {targets.length > 3 && <button className="text-xs font-semibold text-ink-1 underline" onClick={() => setDetail({ item: p, intent: 'view' })}>+{targets.length - 3} more</button>}
                  </div></td>
                  <td className="px-4 py-3.5 text-xs text-ink-2">{p.author_name || '—'}</td>
                  <td className="px-4 py-3.5 text-xs text-ink-2">{formatDateTime(p.created_at)}</td>
                  <td className="px-4 py-3.5"><StatusBadge status={p.status} /></td>
                  <td className="px-4 py-3.5"><div className="flex items-center justify-end gap-1">
                    <button onClick={() => setDetail({ item: p, intent: 'view' })} className={rowAction} title="View post" aria-label="View post"><Eye className="h-4 w-4" /></button>
                    {canEditPost(user, p) && <Link to={`/posts/${p.id}/edit`} className={rowAction} title="Edit post" aria-label="Edit post"><Pencil className="h-4 w-4" /></Link>}
                    {canPublishPost(user, p) && (!targets.length || targets.some(isPublishCandidate)) && <Button size="sm" variant="outline" icon={Send} onClick={() => setDetail({ item: p, intent: 'publish' })}>Publish</Button>}
                    {canDeletePost(user, p) && <button onClick={() => { setDeletePost(p); setDeleteError(null) }} className={`${rowAction} hover:bg-hover hover:text-ink-1`} title="Delete post" aria-label="Delete post"><Trash2 className="h-4 w-4" /></button>}
                  </div></td>
                </tr>
              })}</tbody>
            </table>
          </div>}
        <Pagination page={data?.page || page} limit={data?.limit || 12} total={total} onChange={setPage} />
      </Card>

      {detail && <PostDialog key={`${detail.item.id}:${detail.intent}`} {...detail} user={user} onClose={() => setDetail(null)} onRefresh={reload}
        attempt={attempts[detail.item.id]} onAttempt={(id, attempt) => setAttempts((previous) => ({ ...previous, [id]: attempt }))} />}
      <Modal open={!!deletePost} onClose={() => { if (!deleteLock.current) setDeletePost(null) }} title="Delete post?" subtitle={deletePost?.title}>
        <p className="text-sm text-ink-2">This permanently removes the unpublished post. This cannot be undone.</p>
        {deleteError && <p role="alert" className="mt-3 rounded-lg bg-hover p-2.5 text-xs text-ink-1">{deleteError}</p>}
        <div className="mt-6 flex justify-end gap-2"><Button variant="outline" disabled={deleting} onClick={() => setDeletePost(null)}>Cancel</Button><Button variant="danger" loading={deleting} onClick={remove}>Delete post</Button></div>
      </Modal>
    </div>
  )
}
