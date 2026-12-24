-- Migration 0031: Align foreign-trade permission ids with their names.
-- 0019 seeded them as 'perm_ft_*', but the API checks role_permissions.permission_id
-- against constants such as 'ft:lc:read'. The mismatch denied every foreign-trade
-- route and made onboarding step 5 fail with an FK violation.
-- Idempotent.

BEGIN;

CREATE TEMP TABLE _ft_grants ON COMMIT DROP AS
SELECT rp.role_id, p.name AS permission_id, rp.tenant_id
FROM role_permissions rp
JOIN permissions p ON p.id = rp.permission_id
WHERE p.id LIKE 'perm\_ft\_%';

DELETE FROM role_permissions WHERE permission_id LIKE 'perm\_ft\_%';
UPDATE permissions SET id = name WHERE id LIKE 'perm\_ft\_%';

INSERT INTO role_permissions (role_id, permission_id, tenant_id)
SELECT role_id, permission_id, tenant_id FROM _ft_grants
ON CONFLICT DO NOTHING;

COMMIT;
