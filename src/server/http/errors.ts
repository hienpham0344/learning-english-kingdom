export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export const badRequest = (message: string) => new ApiError(400, message);
export const unauthorized = (message: string) => new ApiError(401, message);
export const notFound = (message: string) => new ApiError(404, message);
export const conflict = (message: string) => new ApiError(409, message);
export const archivedClassroom = () => conflict(
  'Lớp học này đã khép lại và được lưu trữ chỉ đọc. Vui lòng tham gia lớp học hiện tại.',
);
