import type { Application, Request, Response } from 'express';
import type { AdminContext } from './context';
export {};

/**
 * 卡密与用户数据备份导出接口（对应 design 2.2.2(6)）
 * GET /api/admin/backup/export?scope=all|cards|users
 */

const { exportSnapshot } = require('../../services/backup');
const { audit } = require('../../services/audit-log');
const { ok, fail } = require('./api-result');
const { createAdminRequired, getAuthSession } = require('./middleware');

function mountBackupRoutes(app: Application, ctx: AdminContext): void {
    const adminRequired = createAdminRequired(ctx);

    app.get('/api/admin/backup/export', adminRequired, (req: Request, res: Response) => {
        try {
            const scope = String((req.query || {}).scope || 'all');
            const snapshot = exportSnapshot(scope);
            const session = getAuthSession(req);
            audit('backup.export', {
                operator: session && session.role === 'admin' ? 'admin' : 'unknown',
                target: String(scope || 'all'),
                action: 'export',
                result: 'ok',
            });
            res.json(ok({ snapshot }));
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            audit('backup.export', {
                operator: 'admin',
                target: 'all',
                action: 'export',
                result: 'failed',
                reason: message,
            });
            res.status(500).json(fail('导出备份失败', { code: 'backup_failed' }));
        }
    });
}

module.exports = { mountBackupRoutes };