export {};

/**
 * 卡密会员体系领域类型契约（对应 design 2.2.1 / 2.2.2）
 * 命名约定：卡密码字段统一 code，审计场景使用 cardSerial。
 */

export type CardType = 'account' | 'duration';

export type CardStatus = 'active' | 'disabled';

export interface CardRecord {
    code: string;
    type: CardType;
    maxAccounts: number;
    days: number;
    createdAt: number;
    redeemedBy: string | null;
    redeemedAt: number | null;
    status: CardStatus;
}

export interface CardsData {
    cards: CardRecord[];
}

export interface CardStats {
    total: number;
    used: number;
    active: number;
    disabled: number;
}

export interface QuotaSnapshot {
    userId: string;
    maxAccounts: number;
    usedAccounts: number;
    remaining: number;
    baseQuota: number;
    cardBonus: number;
    bonusAccounts: number;
    durationActive: boolean;
    durationEnd: number;
    durationRemainingMs: number;
    expired: boolean;
    exceeded: number;
}

export interface UserRecord {
    id: string;
    username: string;
    password: string;
    role: 'user';
    createdAt: number;
    updatedAt: number;
    cards: string[];
    durationEnd: number;
    bonusAccounts: number;
    offlineReminder?: Record<string, unknown>;
}

export interface UsersData {
    users: UserRecord[];
}

export interface UserPublic {
    id: string;
    username: string;
    role: 'user';
    createdAt: number;
    durationEnd: number;
    bonusAccounts: number;
}

export interface UserListItem extends UserPublic {
    updatedAt: number;
    durationActive: boolean;
    expired: boolean;
    usedAccounts: number;
    maxAccounts: number;
    baseQuota: number;
    cardBonus: number;
    remaining: number;
}

export interface AdminRecord {
    username: string;
    password: string;
    createdAt: number;
    mustChangePassword?: boolean;
}

export interface AdminInfo {
    username: string;
    role: 'admin';
    mustChangePassword: boolean;
}

export type ApiErrorType = 'expired' | 'invalid_credentials' | 'rate_limit' | 'locked';

export interface ApiResult<T> {
    ok: boolean;
    data?: T;
    error?: string;
    code?: string;
    errorType?: ApiErrorType;
    remainingMs?: number;
}

export type BackupScope = 'all' | 'cards' | 'users';

export interface BackupAdminRecord {
    username: string;
    password: string;
    mustChangePassword: boolean;
}

export interface BackupSnapshot {
    version: string;
    exportedAt: number;
    cards?: CardRecord[];
    users?: UserRecord[];
    admin?: BackupAdminRecord;
}

export interface AuditPayload {
    operator?: string;
    target?: string;
    action: string;
    result: string;
    reason?: string;
}