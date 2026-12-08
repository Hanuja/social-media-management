import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Check, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { authService } from '../../services/authService'
import { Button, Input, Field } from '../../components/common'

const schema = z.object({
  password: z.string().min(8, 'At least 8 characters'),
  password_confirm: z.string(),
}).refine((d) => d.password === d.password_confirm, {
  message: 'Passwords do not match', path: ['password_confirm'],
})

function strength(pw = '') {
  let score = 0
  if (pw.length >= 8) score++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  return score
}

export default function ResetPassword() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const { register, handleSubmit, watch, formState: { errors } } = useForm({ resolver: zodResolver(schema) })
  const pw = watch('password', '')
  const score = strength(pw)

  const onSubmit = async (values) => {
    if (!token) { toast.error('Missing reset token'); return }
    setLoading(true)
    try {
      await authService.resetPassword(token, values.password, values.password_confirm)
      toast.success('Password updated — please sign in')
      navigate('/login')
    } catch (e) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  const bars = [
    { label: 'Too weak', color: 'bg-ink-1' },
    { label: 'Weak', color: 'bg-ink-2' },
    { label: 'Fair', color: 'bg-primary' },
    { label: 'Good', color: 'bg-primary' },
    { label: 'Strong', color: 'bg-primary' },
  ]

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <motion.div
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 shadow-card"
      >
        <h1 className="text-2xl font-extrabold tracking-tight text-ink-1">Reset password</h1>
        <p className="mt-1 text-sm text-ink-2">Choose a strong new password for your account.</p>

        {!token && (
          <div className="mt-4 rounded-xl border border-line bg-hover px-4 py-3 text-xs font-medium text-ink-1">
            This link is missing its reset token. Request a new reset link.
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <Field label="New password" error={errors.password?.message} required>
            <Input type="password" autoComplete="new-password" {...register('password')} />
          </Field>
          {pw && (
            <div>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= score ? bars[score].color : 'bg-line'}`} />
                ))}
              </div>
              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-ink-2">
                {score >= 3 ? <Check className="h-3 w-3 text-primary" /> : <X className="h-3 w-3 text-ink-1" />}
                Strength: {bars[Math.max(0, score - 1) + (score === 0 ? 0 : 0)]?.label || 'Too weak'}
              </p>
            </div>
          )}
          <Field label="Confirm password" error={errors.password_confirm?.message} required>
            <Input type="password" autoComplete="new-password" {...register('password_confirm')} />
          </Field>
          <Button type="submit" loading={loading} disabled={!token} className="w-full" size="lg">
            Reset password
          </Button>
        </form>

        <Link to="/login" className="mt-6 flex items-center justify-center gap-2 text-sm font-bold text-ink-1 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
      </motion.div>
    </div>
  )
}
