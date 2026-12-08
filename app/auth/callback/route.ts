import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  const rawNext = searchParams.get('next') ?? '/admin'

  // Blindaje contra Open Redirect: Garantiza que `next` sea estrictamente una ruta interna
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/admin'
  const isRecoveryFlow = type === 'recovery' || safeNext.includes('update-password')
  const finalDestination = isRecoveryFlow ? '/login?mode=update-password' : safeNext

  if (code || (tokenHash && type)) {
    const cookieStore = await cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() { return cookieStore.getAll() },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
            } catch {
              // Manejo de error silencioso en rutas de servidor
            }
          },
        },
      }
    )

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) {
        return NextResponse.redirect(`${origin}${finalDestination}`)
      }
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as 'recovery' | 'signup' | 'email' | 'invite' | 'magiclink',
      })
      if (!error) {
        return NextResponse.redirect(`${origin}${finalDestination}`)
      }
    }
  }

  // Si el enlace de recuperación expiró o ya fue usado, avisamos explícitamente en /login
  if (isRecoveryFlow) {
    return NextResponse.redirect(`${origin}/login?error=recovery-expired`)
  }

  return NextResponse.redirect(`${origin}/login?error=auth-error`)
}