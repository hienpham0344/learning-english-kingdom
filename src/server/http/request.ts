import { badRequest } from './errors';

export async function parseJsonBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw badRequest('Nội dung JSON không hợp lệ.');
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Nội dung yêu cầu phải là một đối tượng JSON.');
  }
  return body as T;
}
