export type ErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INSUFFICIENT_STOCK'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'VALIDATION', message, details);
export const unauthenticated = (message = 'Sessão expirada. Entre novamente.') =>
  new AppError(401, 'UNAUTHENTICATED', message);
export const forbidden = (message = 'Você não tem permissão para esta ação.') =>
  new AppError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Registro não encontrado.') =>
  new AppError(404, 'NOT_FOUND', message);
export const conflict = (message: string, details?: unknown) =>
  new AppError(409, 'CONFLICT', message, details);

export interface StockShortage {
  productId: string;
  name: string;
  available: number;
  requested: number;
}

export const insufficientStock = (details: StockShortage[]) =>
  new AppError(
    409,
    'INSUFFICIENT_STOCK',
    details.length === 1
      ? `Estoque insuficiente de "${details[0]!.name}": disponível ${details[0]!.available}, solicitado ${details[0]!.requested}.`
      : 'Estoque insuficiente para alguns itens.',
    details,
  );
