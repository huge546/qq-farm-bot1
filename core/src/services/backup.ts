import type { BackupSnapshot, BackupScope } from '../types/card-membership';
export {};

/**
 * 卡密与用户数据备份导出（对应 spec 4.4-3、design 1.1.3(1)）
 * - cards 明文完整导出
 * - users 口令保持哈希形态，不回显明文
 * - admin 仅导出 username / password / mustChangePassword
 */

const cardStore = require('../models/card-store');
const userStore = require('../models/user-store');
const adminStore = require('../models/admin-store');
const { version } = require('../../package.json');

const VALID_SCOPES: BackupScope[] = ['all', 'cards', 'users'];

function normalizeScope(raw: unknown): BackupScope {
    const scope = String(raw === undefined || raw === null ? '' : raw).trim().toLowerCase() as BackupScope;
    return VALID_SCOPES.includes(scope) ? scope : 'all';
}

export function exportSnapshot(scopeRaw: unknown = 'all'): BackupSnapshot {
    const scope = normalizeScope(scopeRaw);
    const snapshot: BackupSnapshot = {
        version: String(version || '0.0.0'),
        exportedAt: Date.now(),
    };
    if (scope === 'all' || scope === 'cards') {
        snapshot.cards = cardStore.listCards();
    }
    if (scope === 'all' || scope === 'users') {
        snapshot.users = userStore.loadUsers().users;
        const adminSnapshot = typeof adminStore.getAdminSnapshot === 'function'
            ? adminStore.getAdminSnapshot()
            : null;
        if (adminSnapshot) snapshot.admin = adminSnapshot;
    }
    return snapshot;
}

module.exports = { exportSnapshot, normalizeScope };