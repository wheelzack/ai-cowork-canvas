import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Basic in-memory rate limiting store (for demonstration/edge environments)
// Note: In a true Vercel Edge environment, this memory maps per-isolate. 
// For production distributed rate-limiting, use Redis (e.g. Upstash).
const requestCounts = new Map<string, { count: number; timestamp: number }>();

const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 10;

export function middleware(request: NextRequest) {
  // Only apply rate limiting to our chat API
  if (request.nextUrl.pathname.startsWith('/api/chat')) {
    const ip = request.headers.get('x-forwarded-for') || '127.0.0.1';
    const now = Date.now();
    const windowStart = now - RATE_LIMIT_WINDOW_MS;

    const record = requestCounts.get(ip);

    if (!record || record.timestamp < windowStart) {
      // Reset or initialize window
      requestCounts.set(ip, { count: 1, timestamp: now });
    } else {
      if (record.count >= MAX_REQUESTS_PER_WINDOW) {
        return new NextResponse(
          JSON.stringify({ error: 'Too many requests. Please try again later.' }),
          { status: 429, headers: { 'Content-Type': 'application/json' } }
        );
      }
      // Increment count
      record.count += 1;
      requestCounts.set(ip, record);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: '/api/:path*',
};
