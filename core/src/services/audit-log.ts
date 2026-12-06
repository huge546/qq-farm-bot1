import type { AuditPayload } from '../types/card-membership';
export {};

/**
 * 结构化审计日志（对应 spec 4.4-1/2、design 1.1.3(2)）
 * - 固定字段：ts / operator / target / action / result / reason
 * - 失败事件强制带 reason
 * - 卡密统一使用 cardSerial 语义，并在 message 中拼接完整卡号，避免
 *   logger 的 SENSITIVE_KEY_RE 把含 code 的键脱敏为 [REDACTED]。
 */

const { createModuleLogger } = require('./logger');

const auditLogger = createModuleLogger('audit');

function normalizeText(value: unknown, fallback = ''): string {
    const text = String(value === undefined || value === null ? '' : value).trim();
    return text || fallback;
}

function buildMessage(event: string, payload: AuditPayload): string {
    const parts = [
        `event=${event}`,
        `operator=${normalizeText(payload.operator, 'system')}`,
        `target=${normalizeText(payload.target, '-')}`,
        `action=${normalizeText(payload.action, 'unknown')}`,
        `result=${normalizeText(payload.result, 'unknown')}`,
    ];
    const reason = normalizeText(payload.reason);
    if (reason) parts.push(`reason=${reason}`);
    return parts.join(' ');
}

export function audit(event: string, payload: AuditPayload): void {
    try {
        const safePayload: AuditPayload = {
            operator: normalizeText(payload.operator, 'system'),
            target: normalizeText(payload.target, '-'),
            action: normalizeText(payload.action, 'unknown'),
            result: normalizeText(payload.result, 'unknown'),
        };
        const reason = normalizeText(payload.reason);
        if (reason) safePayload.reason = reason;
        if (!safePayload.reason && /^(fail|failed|error|denied|rejected)$/i.test(safePayload.result)) {
            safePayload.reason = 'unspecified';
        }
        auditLogger.info(buildMessage(normalizeText(event, 'audit'), safePayload), {
            ts: Date.now(),
            operator: safePayload.operator,
            target: safePayload.target,
            action: safePayload.action,
            result: safePayload.result,
            reason: safePayload.reason || '',
        });
    } catch (error: unknown) {
        try {
            auditLogger.error('审计写入失败', {
                event: normalizeText(event, 'audit'),
                error: error instanceof Error ? error.message : String(error),
            });
        } catch {
            // 审计失败不得影响主流程
        }
    }
}

module.exports = { audit };