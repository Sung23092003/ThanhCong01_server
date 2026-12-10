import sequelize from '../config/database.js';
import env from '../config/env.js';
import User from '../models/user.model.js';
import Role from '../models/role.model.js';
import Permission from '../models/permission.model.js';
import Wallet from '../models/wallet.model.js';
import {
  DEFAULT_FEATURES,
  DEFAULT_ROLE_DEFINITIONS,
  PERMISSION_DEFINITIONS,
  ROLES,
} from '../constants/permissions.js';
import { validatePasswordStrength } from '../utils/password.js';
import { seedWeddingData } from './wedding.seed.js';

const adminFeatures = {
  ...DEFAULT_FEATURES,
  features: Object.fromEntries(
    Object.keys(DEFAULT_FEATURES.features).map((key) => [key, true]),
  ),
  template: {
    ...DEFAULT_FEATURES.template,
    max_templates: -1,
    max_templates_per_template: -1,
    use_full_template: true,
  },
  limits: {
    ...DEFAULT_FEATURES.limits,
    max_file_size: 100 * 1024 * 1024,
    max_total_size: 20 * 1024 * 1024 * 1024,
  },
};

export const seedDatabase = async (options = {}) => {
  const result = {
    permissions: 0,
    roles: 0,
    admin_created: false,
    categories: 0,
    templates: 0,
  };

  await sequelize.transaction(async (transaction) => {
    // 1. Permissions
    const permissionMap = new Map();

    for (const definition of PERMISSION_DEFINITIONS) {
      const [permission, created] = await Permission.findOrCreate({
        where: { slug: definition.slug },
        defaults: {
          name: definition.name,
          slug: definition.slug,
          group: definition.group,
          description: definition.description || null,
        },
        transaction,
      });

      if (!created) {
        await permission.update(
          {
            name: definition.name,
            group: definition.group,
            description: definition.description || permission.description,
          },
          { transaction },
        );
      }

      permissionMap.set(permission.slug, permission);
      if (created) result.permissions += 1;
    }

    // 2. Roles + role_permissions
    for (const definition of DEFAULT_ROLE_DEFINITIONS) {
      const [role, created] = await Role.findOrCreate({
        where: { slug: definition.slug },
        defaults: {
          name: definition.name,
          slug: definition.slug,
          description: definition.description,
          is_system: definition.isSystem,
        },
        transaction,
      });

      if (!created) {
        await role.update(
          {
            name: definition.name,
            description: definition.description,
            is_system: definition.isSystem,
          },
          { transaction },
        );
      }

      let permissions;
      if (definition.permissions === '*') {
        permissions = Array.from(permissionMap.values());
      } else {
        permissions = definition.permissions
          .map((slug) => permissionMap.get(slug))
          .filter(Boolean);
      }

      await role.setPermissions(permissions, { transaction });
      if (created) result.roles += 1;
    }

    // 3. Admin user

    // 3. Admin user
    const adminRole = await Role.findOne({
      where: { slug: ROLES.ADMIN },
      transaction,
    });

    // Tìm theo username HOẶC email để tránh tạo trùng tài khoản
    const existingAdmin = await User.findOne({
      where: {
        [sequelize.Sequelize.Op.or]: [
          { user_name: env.seed.adminUserName },
          { email: env.seed.adminEmail.toLowerCase() },
        ],
      },
      paranoid: false,
      transaction,
    });

    if (!existingAdmin) {
      const passwordCheck = validatePasswordStrength(env.seed.adminPassword);

      if (!passwordCheck.valid) {
        throw new Error(
          `ADMIN_PASSWORD không đủ mạnh (${passwordCheck.message}). Cần tối thiểu 8 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.`,
        );
      }

      const admin = User.build({
        user_name: env.seed.adminUserName,
        email: env.seed.adminEmail.toLowerCase(),
        first_name: env.seed.adminFirstName,
        last_name: env.seed.adminLastName,
        is_active: true,
        is_verified: true,
        features: adminFeatures,
      });

      await admin.setPassword(env.seed.adminPassword);
      await admin.save({ transaction });
      await admin.setRoles([adminRole], { transaction });
      await Wallet.create({ user_id: admin.id }, { transaction });

      result.admin_created = true;
    } else {
      // Đảm bảo tài khoản hiện có được cấp quyền Admin
      const hasAdminRole = await existingAdmin.hasRole(adminRole);

      if (!hasAdminRole) {
        await existingAdmin.addRole(adminRole, { transaction });
      }
    }

    // 4. Wedding categories + sample templates (mặc định chỉ chạy khi gọi trực tiếp;
    // server/sync truyền seedWeddingTemplates=false để không tự tạo mẫu mặc định)
    if (options.seedWeddingTemplates !== false) {
      const weddingResult = await seedWeddingData(transaction);
      result.categories = weddingResult.categories;
      result.templates = weddingResult.templates;
    }
  });

  return result;
};

export default seedDatabase;
