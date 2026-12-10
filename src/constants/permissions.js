export const PERMISSIONS = {
  USER_VIEW: 'user_view',
  USER_CREATE: 'user_create',
  USER_UPDATE: 'user_update',
  USER_DELETE: 'user_delete',
  USER_BLOCK: 'user_block',
  USER_VIEW_ALL: 'user_view_all',
  USER_UPDATE_ALL: 'user_update_all',
  USER_CREATE_ALL: 'user_create_all',
  USER_DELETE_ALL: 'user_delete_all',
  USER_RESTORE: 'user_restore',
  USER_RESTORE_ALL: 'user_restore_all',

  ROLE_VIEW: 'role_view',
  ROLE_CREATE: 'role_create',
  ROLE_UPDATE: 'role_update',
  ROLE_DELETE: 'role_delete',
  ROLE_ASSIGN: 'role_assign',

  PERMISSION_VIEW: 'permission_view',
  PERMISSION_UPDATE: 'permission_update',

  SETTING_VIEW: 'setting_view',
  SETTING_UPDATE: 'setting_update',

  USER_DEPARTMENT_VIEW: 'user_department_view',
  USER_DEPARTMENT_CREATE: 'user_department_create',
  USER_DEPARTMENT_DELETE: 'user_department_delete',
  USER_DEPARTMENT_VIEW_ALL: 'user_department_view_all',
  USER_DEPARTMENT_UPDATE: 'user_department_update',
  USER_DEPARTMENT_CREATE_ALL: 'user_department_create_all',
  USER_DEPARTMENT_UPDATE_ALL: 'user_department_update_all',
  USER_DEPARTMENT_DELETE_ALL: 'user_department_delete_all',

  SYSTEM_VIEW: 'system_view',
  SYSTEM_CREATE: 'system_create',
  SYSTEM_UPDATE: 'system_update',
  SYSTEM_DELETE: 'system_delete',
  SYSTEM_UPLOAD: 'system_upload',

  EMPLOYEE: 'employee',
  EARLY_LEAVE_MINUTES: 'early_leave_minutes',

  INVITATIONS_VIEW_ALL: 'invitations_view_all',
  INVITATIONS_CREATE_ALL: 'invitations_create_all',
  INVITATIONS_UPDATE_ALL: 'invitations_update_all',
  INVITATIONS_DELETE_ALL: 'invitations_delete_all',

  CATEGORY_VIEW: 'category_view',
  CATEGORY_CREATE: 'category_create',
  CATEGORY_UPDATE: 'category_update',
  CATEGORY_DELETE: 'category_delete',

  TEMPLATE_VIEW: 'template_view',
  TEMPLATE_CREATE: 'template_create',
  TEMPLATE_UPDATE: 'template_update',
  TEMPLATE_DELETE: 'template_delete',

  RSVP_VIEW_ALL: 'rsvp_view_all',
  RSVP_DELETE_ALL: 'rsvp_delete_all',

  WISHES_VIEW_ALL: 'wishes_view_all',
  WISHES_DELETE_ALL: 'wishes_delete_all',

  ONLINE_CARD_MANAGEMENT: 'online_card_management',
};

export const PERMISSION_DEFINITIONS = [
  { slug: PERMISSIONS.USER_VIEW, name: 'Xem người dùng', group: 'user' },
  { slug: PERMISSIONS.USER_CREATE, name: 'Tạo người dùng', group: 'user' },
  { slug: PERMISSIONS.USER_UPDATE, name: 'Cập nhật người dùng', group: 'user' },
  { slug: PERMISSIONS.USER_DELETE, name: 'Xóa người dùng', group: 'user' },
  { slug: PERMISSIONS.USER_BLOCK, name: 'Khóa người dùng', group: 'user' },
  { slug: PERMISSIONS.USER_VIEW_ALL, name: 'Xem tất cả người dùng', group: 'user' },
  { slug: PERMISSIONS.USER_UPDATE_ALL, name: 'Cập nhật tất cả người dùng', group: 'user' },
  { slug: PERMISSIONS.USER_CREATE_ALL, name: 'Tạo người dùng (toàn hệ thống)', group: 'user' },
  { slug: PERMISSIONS.USER_DELETE_ALL, name: 'Xóa người dùng (toàn hệ thống)', group: 'user' },
  { slug: PERMISSIONS.USER_RESTORE, name: 'Khôi phục người dùng', group: 'user' },
  { slug: PERMISSIONS.USER_RESTORE_ALL, name: 'Khôi phục người dùng (toàn hệ thống)', group: 'user' },

  { slug: PERMISSIONS.ROLE_VIEW, name: 'Xem vai trò', group: 'role' },
  { slug: PERMISSIONS.ROLE_CREATE, name: 'Tạo vai trò', group: 'role' },
  { slug: PERMISSIONS.ROLE_UPDATE, name: 'Cập nhật vai trò', group: 'role' },
  { slug: PERMISSIONS.ROLE_DELETE, name: 'Xóa vai trò', group: 'role' },
  { slug: PERMISSIONS.ROLE_ASSIGN, name: 'Gán vai trò', group: 'role' },

  { slug: PERMISSIONS.PERMISSION_VIEW, name: 'Xem quyền', group: 'permission' },
  { slug: PERMISSIONS.PERMISSION_UPDATE, name: 'Cập nhật quyền', group: 'permission' },

  { slug: PERMISSIONS.SETTING_VIEW, name: 'Xem cài đặt', group: 'setting' },
  { slug: PERMISSIONS.SETTING_UPDATE, name: 'Cập nhật cài đặt', group: 'setting' },

  { slug: PERMISSIONS.USER_DEPARTMENT_VIEW, name: 'Xem phòng ban', group: 'department' },
  { slug: PERMISSIONS.USER_DEPARTMENT_CREATE, name: 'Tạo phòng ban', group: 'department' },
  { slug: PERMISSIONS.USER_DEPARTMENT_DELETE, name: 'Xóa phòng ban', group: 'department' },
  { slug: PERMISSIONS.USER_DEPARTMENT_VIEW_ALL, name: 'Xem tất cả phòng ban', group: 'department' },
  { slug: PERMISSIONS.USER_DEPARTMENT_UPDATE, name: 'Cập nhật phòng ban', group: 'department' },
  { slug: PERMISSIONS.USER_DEPARTMENT_CREATE_ALL, name: 'Tạo phòng ban (toàn hệ thống)', group: 'department' },
  { slug: PERMISSIONS.USER_DEPARTMENT_UPDATE_ALL, name: 'Cập nhật phòng ban (toàn hệ thống)', group: 'department' },
  { slug: PERMISSIONS.USER_DEPARTMENT_DELETE_ALL, name: 'Xóa phòng ban (toàn hệ thống)', group: 'department' },

  { slug: PERMISSIONS.SYSTEM_VIEW, name: 'Xem hệ thống', group: 'system' },
  { slug: PERMISSIONS.SYSTEM_CREATE, name: 'Tạo hệ thống', group: 'system' },
  { slug: PERMISSIONS.SYSTEM_UPDATE, name: 'Cập nhật hệ thống', group: 'system' },
  { slug: PERMISSIONS.SYSTEM_DELETE, name: 'Xóa hệ thống', group: 'system' },
  { slug: PERMISSIONS.SYSTEM_UPLOAD, name: 'Upload hệ thống', group: 'system' },

  { slug: PERMISSIONS.EMPLOYEE, name: 'Nhân viên', group: 'employee' },
  { slug: PERMISSIONS.EARLY_LEAVE_MINUTES, name: 'Phút về sớm', group: 'employee' },

  { slug: PERMISSIONS.INVITATIONS_VIEW_ALL, name: 'Xem tất cả thiệp', group: 'invitation' },
  { slug: PERMISSIONS.INVITATIONS_CREATE_ALL, name: 'Tạo thiệp (toàn hệ thống)', group: 'invitation' },
  { slug: PERMISSIONS.INVITATIONS_UPDATE_ALL, name: 'Cập nhật thiệp (toàn hệ thống)', group: 'invitation' },
  { slug: PERMISSIONS.INVITATIONS_DELETE_ALL, name: 'Xóa thiệp (toàn hệ thống)', group: 'invitation' },

  { slug: PERMISSIONS.CATEGORY_VIEW, name: 'Xem danh mục', group: 'category' },
  { slug: PERMISSIONS.CATEGORY_CREATE, name: 'Tạo danh mục', group: 'category' },
  { slug: PERMISSIONS.CATEGORY_UPDATE, name: 'Cập nhật danh mục', group: 'category' },
  { slug: PERMISSIONS.CATEGORY_DELETE, name: 'Xóa danh mục', group: 'category' },

  { slug: PERMISSIONS.TEMPLATE_VIEW, name: 'Xem template', group: 'template' },
  { slug: PERMISSIONS.TEMPLATE_CREATE, name: 'Tạo template', group: 'template' },
  { slug: PERMISSIONS.TEMPLATE_UPDATE, name: 'Cập nhật template', group: 'template' },
  { slug: PERMISSIONS.TEMPLATE_DELETE, name: 'Xóa template', group: 'template' },

  { slug: PERMISSIONS.RSVP_VIEW_ALL, name: 'Xem tất cả RSVP', group: 'rsvp' },
  { slug: PERMISSIONS.RSVP_DELETE_ALL, name: 'Xóa RSVP', group: 'rsvp' },

  { slug: PERMISSIONS.WISHES_VIEW_ALL, name: 'Xem tất cả lời chúc', group: 'wishes' },
  { slug: PERMISSIONS.WISHES_DELETE_ALL, name: 'Xóa lời chúc', group: 'wishes' },

  { slug: PERMISSIONS.ONLINE_CARD_MANAGEMENT, name: 'Quản lý thiệp online', group: 'wedding' },
];

export const ROLES = {
  ADMIN: 'admin',
  USER: 'user',
  WEDDING_COLLABORATOR: 'wedding_collaborator',
  ONLINE_CARD_MANAGEMENT: 'online_card_management',
};

export const DEFAULT_ROLE_DEFINITIONS = [
  {
    slug: ROLES.ADMIN,
    name: 'Quản trị viên',
    description: 'Toàn quyền hệ thống',
    isSystem: true,
    permissions: '*',
  },
  {
    slug: ROLES.USER,
    name: 'Người dùng',
    description: 'Tài khoản khách hàng mặc định',
    isSystem: true,
    permissions: [
      PERMISSIONS.USER_VIEW,
      PERMISSIONS.USER_UPDATE,
      PERMISSIONS.INVITATIONS_VIEW_ALL,
      PERMISSIONS.INVITATIONS_CREATE_ALL,
      PERMISSIONS.INVITATIONS_UPDATE_ALL,
      PERMISSIONS.TEMPLATE_VIEW,
      PERMISSIONS.CATEGORY_VIEW,
      PERMISSIONS.ONLINE_CARD_MANAGEMENT,
    ],
  },
  {
    slug: ROLES.WEDDING_COLLABORATOR,
    name: 'Cộng tác viên thiệp cưới',
    description: 'Quản lý và tạo template thiệp',
    isSystem: true,
    permissions: [
      PERMISSIONS.TEMPLATE_VIEW,
      PERMISSIONS.TEMPLATE_CREATE,
      PERMISSIONS.TEMPLATE_UPDATE,
      PERMISSIONS.TEMPLATE_DELETE,
      PERMISSIONS.CATEGORY_VIEW,
      PERMISSIONS.ONLINE_CARD_MANAGEMENT,
    ],
  },
  {
    slug: ROLES.ONLINE_CARD_MANAGEMENT,
    name: 'Quản lý thiệp online',
    description: 'Quản lý thiệp online',
    isSystem: true,
    permissions: [PERMISSIONS.ONLINE_CARD_MANAGEMENT],
  },
];

export const DEFAULT_FEATURES = {
  features: {
    remove_branding: false,
    rsvp: true,
    music: false,
    wishes: true,
    gift: true,
    dresscode: true,
    qr_checkin: false,
    effect_open: true,
    custom_domain: false,
    effect_falling: true,
    editor_drag_drop: true,
    use_full_template: false,
  },
  template: {
    max_templates: 3,
    max_templates_per_template: 2,
    use_full_template: false,
  },
  limits: {
    max_file_size: 10 * 1024 * 1024,
    max_total_size: 500 * 1024 * 1024,
    used_size: 0,
  },
};
