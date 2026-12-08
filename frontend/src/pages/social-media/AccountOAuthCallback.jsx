import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { FaFacebook } from 'react-icons/fa'
import toast from 'react-hot-toast'
import { LoadingState } from '../../components/common'
import { socialAccountService, oauthStateKey } from '../../services/socialAccountService'

export default function AccountOAuthCallback() {
  const { platform } = useParams()
  const navigate = useNavigate()
  const started = useRef(false)
  const [selection, setSelection] = useState(null)
  const [selected, setSelected] = useState([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const params = new URLSearchParams(window.location.search)
    const state = params.get('state')
    const code = params.get('code')
    window.history.replaceState(window.history.state, '', window.location.pathname)

    const finish = async () => {
      try {
        if (!state || sessionStorage.getItem(oauthStateKey(platform)) !== state) {
          throw new Error('This authorization did not start in this tab. Connect the account again.')
        }
        sessionStorage.removeItem(oauthStateKey(platform))
        if (params.has('error') || !code) throw new Error('Authorization was canceled or denied.')
        const { data } = await socialAccountService.complete({ platform, state, code })
        if (data.selection) {
          setSelection(data)
          return
        }
        toast.success(`${data.count} ${data.count === 1 ? 'account' : 'accounts'} connected`)
      } catch (error) {
        toast.error(error.message)
      }
      navigate('/accounts', { replace: true })
    }

    finish()
  }, [navigate, platform])

  async function finishSelection(pageIds) {
    setSaving(true)
    try {
      const { data } = await socialAccountService.selectFacebookPages(selection.selection, pageIds)
      if (pageIds.length) toast.success(`${data.count} Facebook ${data.count === 1 ? 'Page' : 'Pages'} connected`)
    } catch (error) {
      toast.error(error.message)
    }
    navigate('/accounts', { replace: true })
  }

  if (selection) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="facebook-page-selection-title">
        <div className="mb-4 flex items-center gap-3">
          <FaFacebook aria-hidden="true" className="size-7 shrink-0 text-[#0866ff]" />
          <h1 id="facebook-page-selection-title" className="text-xl font-semibold text-slate-900">Choose Facebook Pages</h1>
        </div>
        <p className="mb-5 text-sm text-slate-600">Only Pages you select here will be connected to the dashboard.</p>
        <form onSubmit={(event) => { event.preventDefault(); if (selected.length && !saving) finishSelection(selected) }}>
          <fieldset disabled={saving} className="max-h-80 space-y-2 overflow-y-auto p-1">
            <legend className="sr-only">Facebook Pages authorized by Meta</legend>
            {selection.pages.map((page) => (
              <label key={page.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 hover:bg-sky-50">
                <input type="checkbox" className="size-4 shrink-0 accent-[#7b294b]" checked={selected.includes(page.id)}
                  onChange={(event) => {
                    const checked = event.target.checked
                    setSelected((current) => checked ? [...current, page.id] : current.filter((id) => id !== page.id))
                  }} />
                {page.avatar && <img className="size-9 shrink-0 rounded-full object-cover" src={page.avatar} alt="" referrerPolicy="no-referrer" />}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">{page.name}</span>
                  <span className="block break-words text-xs text-slate-600">{page.handle ? `@${page.handle} · ` : ''}Page ID: {page.id}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" disabled={saving} onClick={() => finishSelection([])} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving || !selected.length} className="rounded-lg bg-[#7b294b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {saving ? 'Saving…' : `Connect selected${selected.length ? ` (${selected.length})` : ''}`}
            </button>
          </div>
        </form>
      </section>
    )
  }

  return <div className="mx-auto flex min-h-[50vh] items-center justify-center"><LoadingState label="Finishing account authorization…" /></div>
}
