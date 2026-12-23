import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// ============================================================================
// 🛡️ MOTOR DE CIBERSEGURIDAD EN MEMORIA (EDGE) V2
// ============================================================================
const rateLimitMap = new Map<string, { count: number; startTime: number }>()
const bannedIPs = new Map<string, number>() // 🚀 AHORA GUARDA UN TIMESTAMP DE CADUCIDAD

const WINDOW_MS = 10000 // Ventana de 10 segundos
const MAX_REQUESTS = 80 // 🚀 AUMENTADO: Da margen a las precargas (Prefetching) de Next.js
const BAN_DURATION_MS = 3 * 60 * 1000 // 🚀 NUEVO: Castigo de 3 minutos, luego se libera automático

export async function proxy(request: NextRequest) {
  const forwardedFor = request.headers.get('x-forwarded-for')
  const ip = forwardedFor ? forwardedFor.split(',')[0].trim() : request.headers.get('x-real-ip') || 'unknown_ip'
  const pathname = request.nextUrl.pathname

  const isProtectedRoute = pathname.startsWith('/admin') || pathname.startsWith('/boss')
  const isLoginRoute = pathname.startsWith('/login')
  const isSensitiveRoute = isProtectedRoute || isLoginRoute

  // --------------------------------------------------------------------------
  // 0. ESCUDO DE LISTA NEGRA Y RATE LIMITER (CON CADUCIDAD)
  // --------------------------------------------------------------------------
  if (isSensitiveRoute) {
    const now = Date.now()
    const banExpiration = bannedIPs.get(ip)

    // 🚀 NUEVA LÓGICA DE AMNISTÍA: Si está baneado pero ya pasó el tiempo, lo liberamos
    if (banExpiration) {
      if (now < banExpiration) {
        return new NextResponse('Medida de Seguridad: Hemos detectado demasiadas peticiones. Por favor, espera unos minutos y recarga la pagina.', { status: 429 })
      } else {
        bannedIPs.delete(ip) // El castigo expiró
      }
    }

    const ipData = rateLimitMap.get(ip)

    if (!ipData) {
      rateLimitMap.set(ip, { count: 1, startTime: now })
    } else {
      if (now - ipData.startTime > WINDOW_MS) {
        rateLimitMap.set(ip, { count: 1, startTime: now })
      } else {
        ipData.count++
        if (ipData.count > MAX_REQUESTS) {
          bannedIPs.set(ip, now + BAN_DURATION_MS) // 🚀 Se aplica el castigo de 3 minutos
          logThreatToSupabase(ip, request.headers.get('user-agent') || 'unknown', pathname)
          return new NextResponse('Medida de Seguridad: Hemos detectado demasiadas peticiones. Por favor, espera unos minutos y recarga la pagina.', { status: 429 })
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // LÓGICA ORIGINAL DE PREZISO (MANTÉN TODO TU CÓDIGO DE AQUÍ HACIA ABAJO IGUAL)
  // --------------------------------------------------------------------------
  let response = NextResponse.next({
    request: { headers: request.headers },
  })

  // ... (El resto de tu archivo proxy.ts desde "const hostname =" en adelante)
  const hostname = request.headers.get('host') || ''
  const currentEnvDomain = process.env.NODE_ENV === 'production' ? 'preziso.shop' : 'localhost:3000'
  const cookieDomain = process.env.NODE_ENV === 'production' ? '.preziso.shop' : undefined

  // Captura de código de afiliado (?ref=)
  const ref = request.nextUrl.searchParams.get('ref')
  if (ref) {
    response.cookies.set('preziso_ref', ref, {
      maxAge: 60 * 60 * 24 * 60,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      domain: cookieDomain,
    })
  }

  // 1. ESCUDO ANTI-BOTS (Fast Path para Auth)
  const hasSessionCookie = request.cookies.getAll().some(cookie => 
    cookie.name.startsWith('sb-') && cookie.name.includes('-auth-token')
  )

  if (isProtectedRoute && !hasSessionCookie) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // 2. SUPABASE LAZY AUTH
  if ((isProtectedRoute && hasSessionCookie) || (isLoginRoute && hasSessionCookie)) {
    const proxyUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://wandering-surf-2d0c.quanzosinc-179.workers.dev";

    const supabase = createServerClient(
      proxyUrl,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          get(name: string) { return request.cookies.get(name)?.value },
          set(name: string, value: string, options: CookieOptions) {
            request.cookies.set({ name, value, ...options })
            response = NextResponse.next({ request: { headers: request.headers } })
            response.cookies.set({ name, value, ...options })
            
            if (ref) {
              response.cookies.set('preziso_ref', ref, {
                maxAge: 60 * 60 * 24 * 60,
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                domain: cookieDomain,
              })
            }
          },
          remove(name: string, options: CookieOptions) {
            request.cookies.set({ name, value: '', ...options })
            response = NextResponse.next({ request: { headers: request.headers } })
            response.cookies.set({ name, value: '', ...options })
          },
        },
      }
    )

    const { data: { user } } = await supabase.auth.getUser()

   const isPasswordRecoveryMode =
      isLoginRoute && request.nextUrl.searchParams.get('mode') === 'update-password'

    if (isProtectedRoute && !user) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    if (isLoginRoute && user && !isPasswordRecoveryMode) {
      return NextResponse.redirect(new URL('/admin', request.url))
    }
  }

   // 3. MOTOR DE SUBDOMINIOS (Soporta Localhost, sslip.io y Producción)
  let isSubdomain = false;
  let subdomain = "";

  // Extraemos el host limpio de puertos (ej: "theo.192.168.1.8.sslip.io:3000" -> "theo.192.168.1.8.sslip.io")
  const cleanHost = hostname.split(':')[0];

  if (process.env.NODE_ENV === 'production') {
    isSubdomain = cleanHost !== 'preziso.shop' && 
                  cleanHost !== 'www.preziso.shop' && 
                  cleanHost.endsWith('.preziso.shop');
    if (isSubdomain) {
      subdomain = cleanHost.replace('.preziso.shop', '');
    }
  } else {
    // 🖥️ ENTORNO DE DESARROLLO (Celular o PC)
    if (cleanHost.endsWith('.sslip.io')) {
      // Para la URL de tu teléfono: theo.192.168.1.8.sslip.io
      // Removemos la parte final fija para obtener el subdominio dinámicamente
      const baseDomain = "192.168.1.8.sslip.io"; 
      
      if (cleanHost !== baseDomain) {
        isSubdomain = true;
        subdomain = cleanHost.replace(`.${baseDomain}`, ''); // Resultado: "theo"
      }
    } else {
      // Caso estándar en tu PC: theo.localhost
      isSubdomain = cleanHost.endsWith('.localhost');
      if (isSubdomain) {
        subdomain = cleanHost.replace('.localhost', '');
      }
    }
  }

  if (isSubdomain && subdomain) {
    if (!pathname.startsWith('/_next') && !pathname.startsWith('/api') && !pathname.includes('.')) {
        const targetPath = `/${subdomain}${pathname === '/' ? '' : pathname}${request.nextUrl.search}`
        const rewriteResponse = NextResponse.rewrite(new URL(targetPath, request.url))
        
        if (ref) {
          rewriteResponse.cookies.set('preziso_ref', ref, {
            maxAge: 60 * 60 * 24 * 60,
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            domain: cookieDomain,
          })
        }
        return rewriteResponse
    }
  }


  return response
}

// 📡 FUNCIÓN DE AUDITORÍA ASÍNCRONA
function logThreatToSupabase(ip: string, userAgent: string, path: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) return

  fetch(`${supabaseUrl}/rest/v1/security_blocked_ips`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': supabaseKey,
      'Authorization': `Bearer ${supabaseKey}`
    },
    body: JSON.stringify({
      ip_address: ip,
      user_agent: userAgent,
      path_attempted: path,
      threat_level: 'high'
    }),
    keepalive: true 
  }).catch(err => console.error('Error logging threat:', err))
}

export const config = {
    matcher: [
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
}