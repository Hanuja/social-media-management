import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, MailCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { authService } from '../../services/authService'
import { Button, Input, Field } from '../../components/common'

const schema = z.object({ email: z.string().email('Enter a valid email address') })

export default function ForgotPassword() {
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(schema) })

  const onSubmit = async ({ email }) => {
    setLoading(true)
    try {
      const res = await authService.forgotPassword(email)
      toast.success(res.message || 'Reset link generated')
      setSent(true)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <motion.div
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 shadow-card"
      >
        {sent ? (
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-active text-ink-1">
              <MailCheck className="h-8 w-8" />
            </div>
            <h1 className="mt-5 text-xl font-extrabold text-ink-1">Check your email</h1>
            <p className="mt-2 text-sm text-ink-2">
              If that email is registered, a password reset link has been generated.
              The link expires in 1 hour.
            </p>
            <Link to="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-ink-1 hover:underline">
              <ArrowLeft className="h-4 w-4" /> Back to sign in
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink-1">Forgot password</h1>
            <p className="mt-1 text-sm text-ink-2">Enter your admin email and we'll generate a reset link.</p>
            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              <Field label="Email address" error={errors.email?.message} required>
                <Input type="email" placeholder="admin@example.com" {...register('email')} />
              </Field>
              <Button type="submit" loading={loading} className="w-full" size="lg">Send reset link</Button>
            </form>
            <Link to="/login" className="mt-6 flex items-center justify-center gap-2 text-sm font-bold text-ink-1 hover:underline">
              <ArrowLeft className="h-4 w-4" /> Back to sign in
            </Link>
          </>
        )}
      </motion.div>
    </div>
  )
}
