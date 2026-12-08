import { useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Wand2, Copy, FlaskConical, Info, Check, X, Download, Save, RefreshCw,
  History, Trash2, Eye, Hash, Languages, Tag,
} from 'lucide-react'
import { hashtagGeneratorService } from '../../services/hashtagGeneratorService'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, CardHeader, Button, Field, Input, Textarea, Select, Badge,
  Modal, LoadingState, EmptyState,
} from '../../components/common'
import { formatNumber, formatDateTime, platformMeta } from '../../lib/utils'
import { TrendBadge } from './components'

const SOURCE_META = {
  real: { label: 'REAL', tone: 'green' },
  generated: { label: 'GENERATED', tone: 'blue' },
  seed: { label: 'SEED', tone: 'amber' },
}
const GROUPS = [['all', 'All'], ['primary', 'Primary'], ['related', 'Related'], ['sector', 'Sector'], ['trending', 'Trending'], ['local', 'Local Sri Lankan']]
const LANG_LABEL = { en: 'EN', ta: 'TA', si: 'SI' }
const LANG_NAME = { en: 'English', ta: 'Tamil', si: 'Sinhala' }

// Algorithmic hashtag generator — recommendation scores from content, never measured
// popularity. Trend status appears only for hashtags found in real collected posts.
export default function HashtagGenerator() {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [language, setLanguage] = useState('auto')
  const [platform, setPlatform] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [selected, setSelected] = useState({})
  const [group, setGroup] = useState('all')
  const [langFilter, setLangFilter] = useState('all')
  const [saveOpen, setSaveOpen] = useState(false)
  const [collectionName, setCollectionName] = useState('')
  const [saving, setSaving] = useState(false)

  const sectors = useFetch(() => hashtagGeneratorService.sectors(), {})
  const platforms = useFetch(() => hashtagGeneratorService.platforms(), {})
  const history = useFetch(() => hashtagGeneratorService.history({ limit: 8 }), {})
  const collections = useFetch(() => hashtagGeneratorService.collections(), {})

  const sectorOptions = sectors.data?.sectors || []
  const platformOptions = platforms.data?.platforms || []
  const suggestions = result?.suggestions || []
  const visible = suggestions.filter((s) => {
    if (group === 'trending') { if (!s.is_trending) return false }
    else if (group !== 'all' && s.group !== group) return false
    if (langFilter !== 'all' && s.language !== langFilter) return false
    return true
  })
  const selectedTags = suggestions.filter((s) => selected[s.tag])
  const exportTags = selectedTags.length ? selectedTags : visible
  const copyText = (tags) => tags.map((s) => s.hashtag).join(' ')

  const doCopy = async (text, label) => {
    if (!text) { toast.error('Nothing to copy'); return }
    try { await navigator.clipboard.writeText(text); toast.success(label || 'Copied') }
    catch { toast.error('Copy failed') }
  }

  const generate = async (override) => {
    const body = override || {
      title: title.trim(), content: content.trim(),
      category_id: categoryId || undefined, language, platform: platform || undefined,
    }
    if (!body.content && !body.title) { toast.error('Enter content or a title'); return }
    setLoading(true)
    try {
      const res = await hashtagGeneratorService.generate(body)
      const payload = res?.data ?? res
      setResult(payload); setSelected({}); setGroup('all'); setLangFilter('all')
      history.reload()
      toast.success(`${payload.suggestions?.length || 0} suggestions generated`)
    } catch (e) { toast.error(e.message) }
    finally { setLoading(false) }
  }
  const submit = (e) => { e.preventDefault(); generate() }

  const toggle = (tag) => setSelected((cur) => ({ ...cur, [tag]: !cur[tag] }))
  const selectAll = () => { const next = {}; visible.forEach((s) => { next[s.tag] = true }); setSelected(next) }
  const deselect = () => setSelected({})
  const removeTag = (tag) => {
    setResult((r) => ({ ...r, suggestions: (r.suggestions || []).filter((s) => s.tag !== tag) }))
    setSelected((cur) => { const n = { ...cur }; delete n[tag]; return n })
  }

  const exportFile = (kind) => {
    if (!exportTags.length) { toast.error('Nothing to export'); return }
    let blob, name
    if (kind === 'csv') {
      const rows = ['hashtag,language,sector,source_type,trend,relevance']
      exportTags.forEach((s) => rows.push(`"${s.hashtag}",${s.language},"${s.sector_name || ''}",${s.source_type},${s.trend},${s.relevance}`))
      blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }); name = 'hashtags.csv'
    } else {
      blob = new Blob([copyText(exportTags)], { type: 'text/plain;charset=utf-8' }); name = 'hashtags.txt'
    }
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = name; a.click()
    URL.revokeObjectURL(url)
    toast.success(`Exported ${exportTags.length} hashtags`)
  }

  const saveCollection = async () => {
    if (!exportTags.length) { toast.error('Select hashtags to save'); return }
    if (!collectionName.trim()) { toast.error('Name the collection'); return }
    setSaving(true)
    try {
      await hashtagGeneratorService.save({
        name: collectionName.trim(), generation_id: result?.id,
        hashtags: exportTags.map((s) => ({ hashtag: s.hashtag, language: s.language, source_type: s.source_type })),
      })
      toast.success('Collection saved'); setSaveOpen(false); setCollectionName(''); collections.reload()
    } catch (e) { toast.error(e.message) }
    finally { setSaving(false) }
  }

  const viewHistory = async (id) => {
    try {
      const res = await hashtagGeneratorService.historyItem(id); const p = res?.data ?? res
      setResult(p); setSelected({}); setGroup('all'); setLangFilter('all')
      toast.success('Loaded generation #' + id)
    } catch (e) { toast.error(e.message) }
  }
  const regenerateHistory = (h) => {
    setTitle(h.title || ''); setContent(h.content || ''); setCategoryId(h.category_id ? String(h.category_id) : '')
    setLanguage(h.language || 'auto'); setPlatform(h.platform || '')
    generate({ title: h.title || '', content: h.content || '', category_id: h.category_id || undefined, language: h.language || 'auto', platform: h.platform || undefined })
  }
  const deleteHistory = async (id) => {
    try {
      await hashtagGeneratorService.deleteHistory(id); toast.success('Generation deleted'); history.reload()
      if (result?.id === id) setResult(null)
    } catch (e) { toast.error(e.message) }
  }
  const copyHistory = async (id) => {
    try {
      const res = await hashtagGeneratorService.historyItem(id); const p = res?.data ?? res
      doCopy((p.suggestions || []).map((s) => s.hashtag).join(' '), 'Copied generation')
    } catch (e) { toast.error(e.message) }
  }
  const copyCollection = async (id) => {
    try { const res = await hashtagGeneratorService.copyCollection(id); const p = res?.data ?? res; doCopy(p.text, 'Copied collection') }
    catch (e) { toast.error(e.message) }
  }
  const deleteCollection = async (id) => {
    try { await hashtagGeneratorService.deleteCollection(id); toast.success('Collection deleted'); collections.reload() }
    catch (e) { toast.error(e.message) }
  }

  return (
    <div>
      <PageHeader
        title="AI Hashtag Generator"
        subtitle="Algorithmic English / Tamil / Sinhala suggestions from your content — no external LLM. Generated tags are never counted as real trends."
      />

      <Card className="mb-5 border-cyan-200 bg-flag/30 p-4">
        <p className="flex items-start gap-2 text-[13px] leading-relaxed text-ink-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-flag" />
          <span>
            Suggestions carry an internal <span className="font-bold text-ink-1">recommendation score</span> based on your content —
            <span className="font-bold text-ink-1"> not measured popularity</span>. A trend status appears only when a hashtag is found in
            real collected posts (<Badge tone="green">REAL</Badge>); otherwise it is <span className="font-bold text-ink-1">Insufficient Data</span>.
            Seed dictionary terms are marked <Badge tone="amber">SEED</Badge> and algorithmic ideas <Badge tone="blue">GENERATED</Badge>.
          </span>
        </p>
      </Card>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="Generate suggestions" subtitle="Content + optional title, sector, language and platform" />
          <form onSubmit={submit} className="space-y-4 p-5">
            <Field label="Title (optional)">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Fuel Price Crisis" />
            </Field>
            <Field label="Content" required hint="Paste a caption, article or topic. Language is auto-detected if set to Auto.">
              <Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={6} placeholder="Describe the issue, campaign or post content…" />
            </Field>
            <Field label="Sector (optional)" hint="Auto-detected from content when left blank">
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Auto-detect sector</option>
                {sectorOptions.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Language">
                <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
                  <option value="auto">Auto-detect</option>
                  <option value="en">English</option>
                  <option value="ta">Tamil (தமிழ்)</option>
                  <option value="si">Sinhala (සිංහල)</option>
                </Select>
              </Field>
              <Field label="Target platform">
                <Select value={platform} onChange={(e) => setPlatform(e.target.value)}>
                  <option value="">Any platform</option>
                  {platformOptions.map((p) => <option key={p.platform} value={p.platform}>{platformMeta(p.platform).label}</option>)}
                </Select>
              </Field>
            </div>
            <Button type="submit" icon={Wand2} loading={loading} className="w-full">Generate hashtags</Button>
          </form>

          {result && (
            <div className="space-y-3 border-t border-line p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="navy"><Languages className="h-3 w-3" />{LANG_NAME[result.language] || result.language}</Badge>
                {result.detected_sector && <Badge tone="flag"><Tag className="h-3 w-3" />Detected: {result.detected_sector.name_en}</Badge>}
                {result.category && <Badge tone="slate">Sector: {result.category.name_en}</Badge>}
                <Badge tone="blue"><FlaskConical className="h-3 w-3" />Algorithmic</Badge>
              </div>
              {(result.keywords || []).length > 0 && (
                <div>
                  <p className="mb-1.5 text-[12px] font-bold text-ink-1">Extracted keywords <span className="font-normal text-ink-2">(click to see matching posts)</span></p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.keywords.map((k) => (
                      <Link key={k.keyword} to={`/detected?q=${encodeURIComponent(k.keyword)}`}>
                        <Badge tone="slate"><Hash className="h-3 w-3" />{k.keyword} · {k.frequency}</Badge>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {result.platform_guidance && <p className="text-[11px] leading-relaxed text-ink-2">{platformMeta(platform).label}: {result.platform_guidance.note}</p>}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader title="Suggestions" subtitle={result ? `${suggestions.length} hashtags · ${result.topic || ''}` : 'Generated hashtags will appear here'} />
          {result && (
            <div className="space-y-3 border-b border-line p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {GROUPS.map(([v, l]) => (
                  <button key={v} type="button" onClick={() => setGroup(v)}
                    className={`rounded-lg px-3 py-1.5 text-[12px] font-bold transition ${group === v ? 'bg-primary text-white' : 'bg-background text-ink-2 hover:bg-hover'}`}>
                    {l}{v === 'trending' && result.group_counts?.trending ? ` (${result.group_counts.trending})` : ''}
                  </button>
                ))}
                <Select value={langFilter} onChange={(e) => setLangFilter(e.target.value)} className="ml-auto w-36! py-1.5! text-[12px]!">
                  <option value="all">All languages</option>
                  <option value="en">English</option><option value="ta">Tamil</option><option value="si">Sinhala</option>
                </Select>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" icon={Check} onClick={selectAll}>Select all</Button>
                <Button size="sm" variant="ghost" onClick={deselect}>Deselect</Button>
                <Button size="sm" variant="outline" icon={Copy} onClick={() => doCopy(copyText(selectedTags), `Copied ${selectedTags.length} selected`)}>Copy selected ({selectedTags.length})</Button>
                <Button size="sm" variant="outline" icon={Copy} onClick={() => doCopy(copyText(visible), 'Copied all visible')}>Copy all</Button>
                <Button size="sm" variant="ghost" icon={Download} onClick={() => exportFile('txt')}>TXT</Button>
                <Button size="sm" variant="ghost" icon={Download} onClick={() => exportFile('csv')}>CSV</Button>
                <Button size="sm" variant="flag" icon={Save} onClick={() => setSaveOpen(true)}>Save collection</Button>
                <Button size="sm" variant="ghost" icon={RefreshCw} loading={loading} onClick={() => generate()}>Regenerate</Button>
              </div>
            </div>
          )}

          {loading ? <LoadingState label="Generating…" />
            : !result ? <EmptyState icon={FlaskConical} title="No suggestions yet" hint="Enter content and generate. Suggestions are clearly separated from live trend data." />
            : visible.length === 0 ? <EmptyState icon={Hash} title="No hashtags in this group" hint="Try a different group or language filter." />
            : (
              <div className="divide-y divide-line/60">
                {visible.map((s) => (
                  <div key={s.tag} className="flex items-start gap-3 px-5 py-3">
                    <button type="button" onClick={() => toggle(s.tag)} title="Select"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${selected[s.tag] ? 'border-primary bg-primary text-white' : 'border-line'}`}>
                      {selected[s.tag] && <Check className="h-3 w-3" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link to={`/trending/hashtags/${encodeURIComponent(s.tag)}`} className="text-[15px] font-bold text-primary hover:underline">{s.hashtag}</Link>
                        <Badge tone={SOURCE_META[s.source_type]?.tone || 'slate'}>{SOURCE_META[s.source_type]?.label || s.source_type}</Badge>
                        <TrendBadge trend={s.trend} />
                        <Badge tone="slate">{LANG_LABEL[s.language] || s.language}</Badge>
                        {s.sector_name && <Badge tone="navy">{s.sector_name}</Badge>}
                        {!s.platform_compat && <Badge tone="amber">long for platform</Badge>}
                      </div>
                      <p className="mt-1 text-[12px] text-ink-2">{s.reason}</p>
                      <p className="mt-0.5 text-[11px] text-ink-2">
                        Relevance {s.relevance}/100 (recommendation score)
                        {s.source_type === 'real' && s.posts !== null && <> · {formatNumber(s.posts)} real posts</>}
                        {' · '}{s.char_count} chars
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button onClick={() => doCopy(s.hashtag, `Copied ${s.hashtag}`)} className="rounded-lg p-2 text-ink-2 hover:bg-hover hover:text-primary" title="Copy hashtag"><Copy className="h-4 w-4" /></button>
                      <button onClick={() => removeTag(s.tag)} className="rounded-lg p-2 text-ink-2 hover:bg-hover hover:text-red-600" title="Remove"><X className="h-4 w-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}

          {result && (
            <div className="border-t border-line px-5 py-3 text-[11px] leading-relaxed text-ink-2">
              <p>{result.ranking_note || 'Relevance is an internal recommendation score, not measured popularity.'}</p>
              <p className="mt-1">{suggestions.length} suggestions · {result.group_counts?.real || 0} real · {result.group_counts?.generated || 0} generated · {result.group_counts?.seed || 0} seed · real trend window: {result.real_window || 'last 30 days'}</p>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Generation history" subtitle="View, copy, regenerate or delete past suggestions" action={<History className="h-4 w-4 text-ink-2" />} />
          <div className="p-5">
            {history.loading ? <LoadingState />
              : (history.data?.items || []).length === 0 ? <EmptyState icon={History} title="No generations yet" hint="Generate hashtags to build history." />
              : (
                <ul className="space-y-2.5">
                  {history.data.items.map((h) => (
                    <li key={h.id} className="rounded-xl border border-line px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="max-w-[220px] truncate text-[13px] font-bold text-ink-1">{h.title || h.topic}</span>
                        <Badge tone="slate">{LANG_LABEL[h.language] || h.language}</Badge>
                        <span className="text-[11px] text-ink-2">{h.suggestion_count} tags · {formatDateTime(h.created_at)}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Button size="sm" variant="ghost" icon={Eye} onClick={() => viewHistory(h.id)}>View</Button>
                        <Button size="sm" variant="ghost" icon={Copy} onClick={() => copyHistory(h.id)}>Copy</Button>
                        <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => regenerateHistory(h)}>Regenerate</Button>
                        <Button size="sm" variant="ghost" icon={Trash2} onClick={() => deleteHistory(h.id)}>Delete</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Saved collections" subtitle="Reusable hashtag sets you saved" action={<Save className="h-4 w-4 text-ink-2" />} />
          <div className="p-5">
            {collections.loading ? <LoadingState />
              : (collections.data?.collections || []).length === 0 ? <EmptyState icon={Save} title="No collections yet" hint="Select suggestions and save them as a named collection." />
              : (
                <ul className="space-y-2.5">
                  {collections.data.collections.map((c) => (
                    <li key={c.id} className="rounded-xl border border-line px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-bold text-ink-1">{c.name}</span>
                        <span className="text-[11px] text-ink-2">{c.item_count} tags · {formatDateTime(c.created_at)}</span>
                        <span className="ml-auto flex gap-1.5">
                          <Button size="sm" variant="ghost" icon={Copy} onClick={() => copyCollection(c.id)}>Copy</Button>
                          <Button size="sm" variant="ghost" icon={Trash2} onClick={() => deleteCollection(c.id)}>Delete</Button>
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(c.items || []).slice(0, 12).map((t) => (
                          <Badge key={t.hashtag} tone={SOURCE_META[t.source_type]?.tone || 'slate'}>#{t.hashtag}</Badge>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </Card>
      </div>

      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title="Save hashtag collection" subtitle={`${exportTags.length} hashtags will be saved`}>
        <div className="space-y-4">
          <Field label="Collection name" required>
            <Input value={collectionName} onChange={(e) => setCollectionName(e.target.value)} placeholder="e.g. Fuel campaign tags" autoFocus />
          </Field>
          <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
            {exportTags.slice(0, 40).map((s) => <Badge key={s.tag} tone="slate">{s.hashtag}</Badge>)}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSaveOpen(false)}>Cancel</Button>
            <Button icon={Save} loading={saving} onClick={saveCollection}>Save collection</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}