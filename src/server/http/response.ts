import { NextResponse } from 'next/server';
import { ApiError } from './errors';

export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}

export async function handleApi(
  fallback: string | Record<string, unknown>,
  handler: () => Promise<unknown>,
): Promise<NextResponse> {
  try {
    const result = await handler();
    return result instanceof NextResponse ? result : json(result);
  } catch (error) {
    const failure = typeof fallback === 'string' ? { error: fallback } : fallback;
    if (error instanceof ApiError) {
      return json({ ...failure, error: error.message }, error.status);
    }
    // Provider and database errors may contain credentials or submitted answers.
    console.error(
      '[API]',
      failure.error ?? 'Không thể xử lý yêu cầu.',
      error instanceof Error ? error.name : 'UnknownError',
    );
    return json(failure, 500);
  }
}
