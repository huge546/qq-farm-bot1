import type { ApiErrorType, ApiResult } from '../../types/card-membership';
export {};

/**
 * 统一响应封套（对应 design 2.2.1）
 * 固定结构：{ ok, data?, error?, code?, errorType?, remainingMs? }
 * status 仅用于 HTTP 状态码，不进入响应体，避免新增非约定字段。
 */

export interface ApiFailOptions {
    status?: number;
    code?: string;
    errorType?: ApiErrorType;
    remainingMs?: number;
}

export function ok<T>(data?: T): ApiResult<T> {
    return data === undefined ? { ok: true } : { ok: true, data };
}

export function fail(message: string, options: ApiFailOptions = {}): ApiResult<never> {
    const result: ApiResult<never> = { ok: false, error: message };
    if (options.code) result.code = options.code;
    if (options.errorType) result.errorType = options.errorType;
    if (typeof options.remainingMs === 'number' && Number.isFinite(options.remainingMs)) {
        result.remainingMs = options.remainingMs;
    }
    return result;
}

module.exports = { ok, fail };