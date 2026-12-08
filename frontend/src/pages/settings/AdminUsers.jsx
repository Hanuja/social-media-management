import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import toast from 'react-hot-toast'
import { UserPlus, Pencil, ShieldCheck } from 'lucide-react'
import { adminService } from '../../services/adminService'
import { useAuth } from '../../context/AuthContext'
import { useFetch } from '../../hooks/useFetch'
import {
  PageHeader, Card, Button, Badge, Input, Select, Field, Modal, Toggle,
  LoadingState, ErrorState, EmptyState, Avatar,
} from '../../components/common'
import { formatDateTime } from '../../lib/utils'

const schema = z.object({
  name: z.string().min(2, 'Name required'),
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Min 8 characters').optional().or(z.literal('')),
  role: z.string(),
})

const ROLES = ['super_admin', 'admin', 'editor', 'viewer']
const ROLE_DESC = {
  super_admin: 'Full access including user management',
  admin: 'Manage content, monitoring and settings',
  editor: 'Create and edit content',
  viewer: 'Read-only dashboard access',
}

export default function AdminUsers() {
  const { user } = useAuth()
  const { data, loading, error, reload } = useFetch(() => adminService.list())
  const [modal, setModal] = useState(null) // 'create' | admin
  const [busy, setBusy] = useState(null)

  const items = data?.items || []
  const canManage = user?.role === 'super_admin'

  const toggleActive = async (a) => {
    setBusy(a.id)
    try {
      await adminService.update(a.id, { is_active: !a.is_active })
      toast.success(a.is_active ? 'User disabled' : 'User enabled')
      reload()
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  return (
    <div>
      <PageHeader
        title="Admin Users & Roles"
        subtitle="Manage dashboard access and permissions"
        actions={user?.role === 'super_admin' ? <Button icon={UserPlus} onClick={() => setModal('create')}>Add Admin</Button> : null}
      />

      <Card>
        {loading ? <LoadingState />
          : error ? <ErrorState message={error.message} onRetry={reload} />
          : items.length === 0 ? <EmptyState title="No admins" />
          : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[15px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[13px] font-semibold uppercase tracking-wide text-[#6B7280]">
                    <th className="px-5 py-3.5">User</th>
                    <th className="px-4 py-3.5">Role</th>
                    <th className="px-4 py-3.5">Last Login</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((a) => (
                    <tr key={a.id} className="border-b border-[#E5E7EB]/70 transition hover:bg-[#F8FAFC]">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={a.name} src={a.avatar_url} size="sm" />
                          <div>
                            <p className="text-[15px] font-semibold text-[#111827]">{a.name} {a.id === user?.id && <span className="text-[13px] font-medium text-[#6B7280]">(you)</span>}</p>
                            <p className="text-[14px] text-[#6B7280]">{a.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <Badge tone={a.role === 'super_admin' ? 'flag' : a.role === 'admin' ? 'navy' : 'slate'} className="capitalize">{a.role?.replace('_', ' ')}</Badge>
                        <p className="mt-1.5 max-w-[240px] text-[13px] text-[#6B7280]">{ROLE_DESC[a.role]}</p>
                      </td>
                      <td className="px-4 py-4 text-[14px] text-[#6B7280]">{a.last_login_at ? formatDateTime(a.last_login_at) : 'Never'}</td>
                      <td className="px-4 py-4">
                        <Badge tone={a.is_active ? 'green' : 'red'}>{a.is_active ? 'Active' : 'Disabled'}</Badge>
                      </td>
                      <td className="px-4 py-4">
                        {canManage && a.id !== user?.id && (
                          <div className="flex justify-end gap-1.5">
                            <button onClick={() => setModal(a)} className="rounded-lg p-2 text-[#6B7280] hover:bg-[#EFF6FF] hover:text-[#2563EB]"><Pencil className="h-4 w-4" /></button>
                            <button onClick={() => toggleActive(a)} disabled={busy === a.id}
                              className={`rounded-lg px-3 py-1.5 text-[14px] font-semibold ${a.is_active ? 'text-[#111827] hover:bg-[#F8FAFC]' : 'text-[#2563EB] hover:bg-[#EFF6FF]'}`}>
                              {a.is_active ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Card>

      {modal && <AdminModal admin={modal === 'create' ? null : modal} open onClose={() => setModal(null)} onDone={() => { setModal(null); reload() }} />}
    </div>
  )
}

function AdminModal({ admin, open, onClose, onDone }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: admin?.name || '', email: admin?.email || '', password: '', role: admin?.role || 'editor' },
  })

  const submit = async (v) => {
    try {
      const payload = { ...v, password: v.password || undefined }
      if (admin) {
        await adminService.update(admin.id, payload)
        toast.success('Admin updated')
      } else {
        await adminService.create(payload)
        toast.success('Admin created')
      }
      onDone()
    } catch (e) { toast.error(e.message) }
  }

  return (
    <Modal open={open} onClose={onClose} title={admin ? 'Edit Admin' : 'Add Admin'} subtitle="JWT-secured dashboard access">
      <form onSubmit={handleSubmit(submit)} className="space-y-4">
        <Field label="Full name" error={errors.name?.message} required><Input {...register('name')} /></Field>
        <Field label="Email" error={errors.email?.message} required><Input type="email" {...register('email')} readOnly={!!admin} /></Field>
        <Field label={admin ? 'New password (leave blank to keep)' : 'Password'} error={errors.password?.message}>
          <Input type="password" {...register('password')} placeholder="Min 8 characters" />
        </Field>
        <Field label="Role" error={errors.role?.message} required>
          <Select {...register('role')}>
            {ROLES.map((r) => <option key={r} value={r} className="capitalize">{r.replace('_', ' ')}</option>)}
          </Select>
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={isSubmitting}>{admin ? 'Save' : 'Create admin'}</Button>
        </div>
      </form>
    </Modal>
  )
}
