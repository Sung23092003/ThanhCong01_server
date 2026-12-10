import Category from '../models/category.model.js';
import Template from '../models/template.model.js';

const CATEGORY_DEFINITIONS = [
  { name: 'Thiệp cưới', slug: 'thiep-cuoi', description: 'Mẫu thiệp cưới', display_order: 1 },
  { name: 'Thôi nôi', slug: 'thoi-noi', description: 'Mẫu thiệp thôi nôi', display_order: 2 },
  { name: 'Sinh nhật', slug: 'sinh-nhat', description: 'Mẫu thiệp sinh nhật', display_order: 3 },
  { name: 'Năm mới', slug: 'nam-moi', description: 'Mẫu thiệp năm mới', display_order: 4 },
];

// Các slug phong cách cũ từng được seed như danh mục. Giữ lại để dọn dữ liệu dev
// nhưng không tạo mới; phong cách của template được lưu trong `tags`.
const LEGACY_STYLE_CATEGORY_SLUGS = [
  'sang-trong',
  'hien-dai',
  'lang-man',
  'co-dien',
  'tu-nhien',
  'dang-cap-the-gioi',
];

// Lưu ý: hệ thống KHÔNG còn seed mẫu thiệp mặc định (đã xóa bộ templates.json).
// Template chỉ được tạo qua admin/upload; seed ở đây chỉ tạo danh mục mặc định.
export const seedWeddingData = async (transaction = null) => {
  const result = {
    categories: 0,
    templates: 0,
  };

  const categoryMap = new Map();

  for (const definition of CATEGORY_DEFINITIONS) {
    // Category cũng dùng paranoid:true — xử lý row đã xoá mềm như Template.
    let category = await Category.findOne({
      where: { slug: definition.slug },
      paranoid: false,
      transaction,
    });
    let created = false;

    if (category) {
      if (category.deleted_at) {
        await category.restore({ transaction });
        created = true;
      }
    } else {
      category = await Category.create(
        {
          name: definition.name,
          slug: definition.slug,
          description: definition.description,
          display_order: definition.display_order,
          is_active: true,
        },
        { transaction },
      );
      created = true;
    }

    if (created) {
      result.categories += 1;
    } else if (!category.name) {
      await category.update({ name: definition.name }, { transaction });
    }

    categoryMap.set(definition.slug, category);
  }

  // Dọn các danh mục phong cách cũ nếu không còn template nào tham chiếu.
  for (const slug of LEGACY_STYLE_CATEGORY_SLUGS) {
    const category = await Category.findOne({ where: { slug }, transaction });
    if (!category) continue;

    const templateCount = await Template.count({
      where: { category_id: category.id },
      transaction,
    });

    if (templateCount === 0) await category.destroy({ transaction });
  }

  return result;
};

export default seedWeddingData;
