import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import toast from 'react-hot-toast'
import { User, Lock, Save } from 'lucide-react'
import { authService } from '../../services/authService'
import { useAuth } from '../../context/AuthContext'
import { PageHeader, Card, CardHeader, Button, Input, Field, Badge, Avatar } from '../../components/common'
import { formatDateTime } from '../../lib/utils'

const profileSchema = z.object({
  name: z.string().min(2, 'Name required'),
  email: z.string().email('Invalid email'),
})

const passwordSchema = z.object({
  current_password: z.string().min(1, 'Required'),
  new_password: z.string().min(8, 'Min 8 characters'),
  confirm_password: z.string(),
}).refine((v) => v.new_password === v.confirm_password, { message: 'Passwords do not match', path: ['confirm_password'] })

export default function Profile() {
  const { user, refreshUser } = useAuth()
  const profile = useForm({ resolver: zodResolver(profileSchema), defaultValues: { name: user?.name || '', email: user?.email || '' } })
  const password = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { current_password: '', new_password: '', confirm_password: '' } })
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  const saveProfile = async (v) => {
    setSavingProfile(true)
    try {
      await authService.updateProfile(v)
      await refreshUser()
      toast.success('Profile updated')
    } catch (e) { toast.error(e.message) } finally { setSavingProfile(false) }
  }

  const changePassword = async (v) => {
    setSavingPassword(true)
    try {
      await authService.changePassword(v)
      toast.success('Password changed')
      password.reset()
    } catch (e) { toast.error(e.message) } finally { setSavingPassword(false) }
  }

  return (
    <div>
      <PageHeader title="Admin Profile" subtitle="Your account details and security" />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 text-center">
          <div className="mx-auto w-fit">
            <Avatar name={user?.name} src={user?.avatar_url} size="xl" />
          </div>
          <h3 className="mt-3 font-bold text-ink-1">{user?.name}</h3>
          <p className="text-xs text-ink-2">{user?.email}</p>
          <Badge tone="navy" className="mt-2 capitalize">{user?.role?.replace('_', ' ')}</Badge>
          {user?.last_login_at && <p className="mt-3 text-[10px] text-ink-2">Last login: {formatDateTime(user.last_login_at)}</p>}
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6">
            <CardHeader title="Profile details" icon={User} subtitle="Name and email address" />
            <form onSubmit={profile.handleSubmit(saveProfile)} className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" error={profile.formState.errors.name?.message} required>
                <Input {...profile.register('name')} />
              </Field>
              <Field label="Email" error={profile.formState.errors.email?.message} required>
                <Input type="email" {...profile.register('email')} />
              </Field>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" icon={Save} loading={savingProfile}>Save profile</Button>
              </div>
            </form>
          </Card>

          <Card className="p-6">
            <CardHeader title="Change password" icon={Lock} subtitle="Use a strong, unique password" />
            <form onSubmit={password.handleSubmit(changePassword)} className="grid gap-4 sm:grid-cols-2">
              <Field label="Current password" error={password.formState.errors.current_password?.message} required className="sm:col-span-2">
                <Input type="password" {...password.register('current_password')} />
              </Field>
              <Field label="New password" error={password.formState.errors.new_password?.message} required>
                <Input type="password" {...password.register('new_password')} />
              </Field>
              <Field label="Confirm new password" error={password.formState.errors.confirm_password?.message} required>
                <Input type="password" {...password.register('confirm_password')} />
              </Field>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" icon={Save} loading={savingPassword}>Update password</Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  )
}
