import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { Save } from 'lucide-react'
import { settingsService } from '../../services/settingsService'
import { useFetch } from '../../hooks/useFetch'
import { useAuth } from '../../context/AuthContext'
import { PageHeader, Card, CardHeader, Button, Input, Select, Field, LoadingState, ErrorState } from '../../components/common'

export default function GeneralSettings() {
  const { user } = useAuth()
  const canManage = ['admin', 'super_admin'].includes(user?.role)
  const { data, loading, error, reload } = useFetch(() => settingsService.get())

  return (
    <div>
      <PageHeader title="General Settings" subtitle="Application preferences" />
      {loading ? <Card><LoadingState /></Card>
        : error ? <Card><ErrorState message={error.message} onRetry={reload} /></Card>
        : <GeneralForm initial={data || {}} onSaved={reload} canManage={canManage} />}
    </div>
  )
}

function GeneralForm({ initial, onSaved, canManage }) {
  const timezones = ['UTC', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'America/New_York', 'America/Los_Angeles']
  const formats = ['Y-m-d H:i', 'd/m/Y H:i', 'M j, Y g:i A', 'Y-m-d']
  const { register, handleSubmit, formState: { isSubmitting } } = useForm({
    defaultValues: {
      app_name: initial.app_name || 'Political Social Media Management',
      timezone: initial.timezone || 'UTC',
      date_format: formats.includes(initial.date_format) ? initial.date_format : formats[0],
      notify_approvals: initial.notify_approvals !== 'false',
    },
  })

  const submit = async (v) => {
    if (!canManage) return
    try {
      await settingsService.update(v)
      toast.success('Settings saved')
      onSaved()
    } catch (e) { toast.error(e.message) }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="max-w-2xl">
      <Card className="p-6">
        <CardHeader title="Application" subtitle={canManage ? 'Workspace preferences' : 'Read-only workspace preferences'} />
        <fieldset disabled={!canManage} className="grid min-w-0 gap-5 sm:grid-cols-2">
          <Field label="Application name" required>
            <Input {...register('app_name')} required maxLength={120} />
          </Field>
          <Field label="Timezone">
            <Select {...register('timezone')}>
              {[...new Set([...timezones, initial.timezone || 'UTC'])].map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          <Field label="Date format">
            <Select {...register('date_format')}>
              {formats.map((f) => <option key={f} value={f}>{f}</option>)}
            </Select>
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink-1">
            <input type="checkbox" className="h-4 w-4 accent-primary" {...register('notify_approvals')} />
            Notify authors of approval decisions
          </label>
        </fieldset>
      </Card>

      <Card className="mt-6 p-6">
        <CardHeader title="Current values" subtitle="Read from backend" />
        <div className="grid gap-3 sm:grid-cols-3">
          {Object.entries(initial).map(([k, v]) => (
            <div key={k} className="rounded-xl bg-background px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-ink-2">{k.replace(/_/g, ' ')}</p>
              <p className="mt-1 truncate text-sm font-semibold text-ink-1">{String(v ?? '—')}</p>
            </div>
          ))}
          {Object.keys(initial).length === 0 && <p className="text-xs text-ink-2">No settings stored yet — saving will create them.</p>}
        </div>
      </Card>

      {canManage && <div className="mt-6 flex justify-end">
        <Button type="submit" icon={Save} loading={isSubmitting}>Save settings</Button>
      </div>}
    </form>
  )
}
