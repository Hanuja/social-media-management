import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Activity, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../context/AuthContext'
import LoginIllustration from '../../components/auth/LoginIllustration'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  remember: z.boolean().optional(),
})

export default function Login() {
  const { user, loading: authLoading, login } = useAuth()
  const navigate = useNavigate()
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const { register, handleSubmit, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', remember: false },
  })

  if (!authLoading && user) {
    return <Navigate to="/" replace />
  }

  const onSubmit = async (values) => {
    setLoading(true)
    try {
      await login(values.email, values.password, values.remember)
      toast.success('Welcome back!')
      navigate('/', { replace: true })
    } catch (e) {
      toast.error(e.message || 'Invalid credentials')
    } finally {
      setLoading(false)
    }
  }

  const fillDemo = () => {
    setValue('email', 'admin@demo.com', { shouldValidate: true })
    setValue('password', 'admin123', { shouldValidate: true })
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4 sm:p-6 lg:p-8">
      {/* Subtle blue ambient glow */}
      <div className="pointer-events-none absolute -right-28 -top-28 h-[420px] w-[420px] rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-hover blur-3xl" />

      <div className="relative z-10 mx-auto grid w-full max-w-[1140px] items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Illustration panel */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="relative hidden flex-col justify-between overflow-hidden rounded-[32px] border border-line bg-hover p-10 text-ink-1 shadow-card lg:col-span-6 lg:flex xl:p-12"
        >
          {/* Decorative soft highlights */}
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-light/20 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-secondary/10 blur-3xl" />

          <div className="relative z-10">
            <motion.h2
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-[34px] font-extrabold leading-[1.16] tracking-tight text-ink-1 xl:text-[38px]"
            >
              Simplify<br />
              management with<br />
              <span className="text-primary">our dashboard</span>
            </motion.h2>
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="mt-4 max-w-[340px] text-[13px] leading-relaxed text-ink-1"
            >
              Simplify your political social media monitoring, approvals, and
              publishing with our user-friendly admin dashboard.
            </motion.p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.5 }}
            className="relative z-10 mt-6 flex flex-1 items-end justify-center pt-2"
          >
            <LoginIllustration />
          </motion.div>
        </motion.div>

        {/* Sign-in form */}
        <div className="flex min-w-0 flex-col justify-center rounded-[32px] border border-line bg-surface px-5 py-8 shadow-card sm:px-8 lg:col-span-6 lg:px-10 xl:px-14">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            className="mx-auto w-full max-w-[390px]"
          >
            {/* Brand Header */}
            <div className="mb-8 flex flex-col items-center text-center">
              <div className="mb-5 flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary shadow-md shadow-primary/20">
                  <Activity className="h-5 w-5 text-surface" strokeWidth={2.5} />
                </div>
                <div className="text-left">
                  <span className="block text-[15px] font-extrabold leading-tight tracking-tight text-ink-1">
                    PolityWatch
                  </span>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-2">
                    Social Media
                  </span>
                </div>
              </div>

              <h1 className="text-[28px] font-extrabold tracking-tight text-ink-1 sm:text-[32px]">
                Welcome Back
              </h1>
              <p className="mt-1 text-xs font-medium text-ink-2">
                Please Login to your account
              </p>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="Email address"
                  aria-label="Email address"
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? 'login-email-error' : undefined}
                  className="h-12 w-full rounded-xl border border-line bg-background px-4 text-sm font-medium text-ink-1 placeholder:text-ink-2 outline-none transition focus:border-primary focus:bg-surface focus:ring-2 focus:ring-primary/10"
                  {...register('email')}
                />
                {errors.email?.message && (
                  <p id="login-email-error" role="alert" className="mt-1.5 pl-1 text-[11px] font-semibold text-ink-1">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Password"
                    aria-label="Password"
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? 'login-password-error' : undefined}
                    className="h-12 w-full rounded-xl border border-line bg-background pl-4 pr-11 text-sm font-medium text-ink-1 placeholder:text-ink-2 outline-none transition focus:border-primary focus:bg-surface focus:ring-2 focus:ring-primary/10"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-2 transition hover:text-primary"
                    aria-label="Toggle password visibility"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password?.message && (
                  <p id="login-password-error" role="alert" className="mt-1.5 pl-1 text-[11px] font-semibold text-ink-1">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-2">
                  <input
                    type="checkbox"
                    {...register('remember')}
                    className="h-4 w-4 rounded border-line accent-primary"
                  />
                  Remember me
                </label>
                <p className="text-xs text-ink-2">Need access? Contact your workspace administrator.</p>
              </div>

              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-surface shadow-lg shadow-primary/25 ring-1 ring-inset ring-primary transition hover:bg-hover hover:text-ink-1 active:bg-active disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Login
              </motion.button>
            </form>

            {/* Divider + Demo Credentials */}
            {import.meta.env.DEV && <button type="button" onClick={fillDemo}
              className="mt-6 w-full rounded-xl border border-line bg-background px-4 py-3 text-left text-xs font-bold text-primary transition hover:border-primary hover:bg-hover active:bg-active">
              Fill local demo credentials
            </button>}

            <p className="mt-6 text-center text-[11px] text-ink-2">
              © {new Date().getFullYear()} PolityWatch · Authorized personnel only
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  )
}
