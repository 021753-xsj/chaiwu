import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // ── 0. 创建数据库序列（用于单号生成） ──
  try {
    await prisma.$executeRawUnsafe(`CREATE SEQUENCE IF NOT EXISTS seq_business_no START 1 INCREMENT 1`);
  } catch {
    // sequence may already exist
  }

  // ── 0.1 初始化财务基础数据 ──
  await seedFinance();

  // ── 1. 创建部门 ──
  const deptFinance = await prisma.department.create({
    data: {
      name: '财务部',
      code: 'FINANCE',
      sort: 1,
      leader: '系统管理员',
    },
  });

  const deptHR = await prisma.department.create({
    data: {
      name: '人事部',
      code: 'HR',
      sort: 2,
    },
  });

  const deptTravel = await prisma.department.create({
    data: {
      name: '差旅管理组',
      code: 'TRAVEL',
      parentId: deptFinance.id,
      sort: 1,
    },
  });

  // ── 2. 创建API权限树 ──
  // 用户管理模块
  const userModule = await prisma.permission.create({
    data: { name: '用户管理', code: 'user', type: 1, sort: 1 },
  });
  const userQuery = await prisma.permission.create({
    data: { name: '用户查询', code: 'user:query', parentId: userModule.id, type: 3, sort: 1, method: 'GET', path: '/api/users' },
  });
  const userCreate = await prisma.permission.create({
    data: { name: '用户新增', code: 'user:create', parentId: userModule.id, type: 3, sort: 2, method: 'POST', path: '/api/users' },
  });
  const userUpdate = await prisma.permission.create({
    data: { name: '用户修改', code: 'user:update', parentId: userModule.id, type: 3, sort: 3, method: 'PATCH', path: '/api/users/:id' },
  });
  const userDelete = await prisma.permission.create({
    data: { name: '用户删除', code: 'user:delete', parentId: userModule.id, type: 3, sort: 4, method: 'DELETE', path: '/api/users/:id' },
  });

  // 角色管理模块
  const roleModule = await prisma.permission.create({
    data: { name: '角色管理', code: 'role', type: 1, sort: 2 },
  });
  const roleQuery = await prisma.permission.create({
    data: { name: '角色查询', code: 'role:query', parentId: roleModule.id, type: 3, sort: 1 },
  });
  const roleCreate = await prisma.permission.create({
    data: { name: '角色新增', code: 'role:create', parentId: roleModule.id, type: 3, sort: 2 },
  });
  const roleUpdate = await prisma.permission.create({
    data: { name: '角色修改', code: 'role:update', parentId: roleModule.id, type: 3, sort: 3 },
  });
  const roleDelete = await prisma.permission.create({
    data: { name: '角色删除', code: 'role:delete', parentId: roleModule.id, type: 3, sort: 4 },
  });

  // 部门管理模块
  const deptModule = await prisma.permission.create({
    data: { name: '部门管理', code: 'dept', type: 1, sort: 3 },
  });
  await prisma.permission.create({
    data: { name: '部门查询', code: 'dept:query', parentId: deptModule.id, type: 3, sort: 1 },
  });
  await prisma.permission.create({
    data: { name: '部门新增', code: 'dept:create', parentId: deptModule.id, type: 3, sort: 2 },
  });
  await prisma.permission.create({
    data: { name: '部门修改', code: 'dept:update', parentId: deptModule.id, type: 3, sort: 3 },
  });
  await prisma.permission.create({
    data: { name: '部门删除', code: 'dept:delete', parentId: deptModule.id, type: 3, sort: 4 },
  });

  // 菜单管理模块
  const menuModule = await prisma.permission.create({
    data: { name: '菜单管理', code: 'menu', type: 1, sort: 4 },
  });
  await prisma.permission.create({
    data: { name: '菜单查询', code: 'menu:query', parentId: menuModule.id, type: 3, sort: 1 },
  });
  await prisma.permission.create({
    data: { name: '菜单新增', code: 'menu:create', parentId: menuModule.id, type: 3, sort: 2 },
  });
  await prisma.permission.create({
    data: { name: '菜单修改', code: 'menu:update', parentId: menuModule.id, type: 3, sort: 3 },
  });
  await prisma.permission.create({
    data: { name: '菜单删除', code: 'menu:delete', parentId: menuModule.id, type: 3, sort: 4 },
  });

  // 权限管理模块
  const permModule = await prisma.permission.create({
    data: { name: '权限管理', code: 'perm', type: 1, sort: 5 },
  });
  await prisma.permission.create({
    data: { name: '权限查询', code: 'perm:query', parentId: permModule.id, type: 3, sort: 1 },
  });
  await prisma.permission.create({
    data: { name: '权限新增', code: 'perm:create', parentId: permModule.id, type: 3, sort: 2 },
  });
  await prisma.permission.create({
    data: { name: '权限修改', code: 'perm:update', parentId: permModule.id, type: 3, sort: 3 },
  });
  await prisma.permission.create({
    data: { name: '权限删除', code: 'perm:delete', parentId: permModule.id, type: 3, sort: 4 },
  });

  // ── 3. 创建菜单树 ──
  // 系统管理目录
  const sysDir = await prisma.menu.create({
    data: { name: '系统管理', type: 0, path: '/system', icon: 'setting', sort: 1 },
  });

  const userMenu = await prisma.menu.create({
    data: { name: '用户管理', type: 1, parentId: sysDir.id, path: '/system/users', component: 'system/user/index', perm: 'user:query', icon: 'user', sort: 1 },
  });
  await prisma.menu.create({
    data: { name: '用户查询', type: 2, parentId: userMenu.id, perm: 'user:query', sort: 1 },
  });
  await prisma.menu.create({
    data: { name: '用户新增', type: 2, parentId: userMenu.id, perm: 'user:create', sort: 2 },
  });
  await prisma.menu.create({
    data: { name: '用户修改', type: 2, parentId: userMenu.id, perm: 'user:update', sort: 3 },
  });
  await prisma.menu.create({
    data: { name: '用户删除', type: 2, parentId: userMenu.id, perm: 'user:delete', sort: 4 },
  });

  const roleMenu = await prisma.menu.create({
    data: { name: '角色管理', type: 1, parentId: sysDir.id, path: '/system/roles', component: 'system/role/index', perm: 'role:query', icon: 'team', sort: 2 },
  });
  await prisma.menu.create({
    data: { name: '角色查询', type: 2, parentId: roleMenu.id, perm: 'role:query', sort: 1 },
  });
  await prisma.menu.create({
    data: { name: '角色新增', type: 2, parentId: roleMenu.id, perm: 'role:create', sort: 2 },
  });
  await prisma.menu.create({
    data: { name: '角色修改', type: 2, parentId: roleMenu.id, perm: 'role:update', sort: 3 },
  });
  await prisma.menu.create({
    data: { name: '角色删除', type: 2, parentId: roleMenu.id, perm: 'role:delete', sort: 4 },
  });

  const deptMenu = await prisma.menu.create({
    data: { name: '部门管理', type: 1, parentId: sysDir.id, path: '/system/depts', component: 'system/dept/index', perm: 'dept:query', icon: 'apartment', sort: 3 },
  });

  const menuMenu = await prisma.menu.create({
    data: { name: '菜单管理', type: 1, parentId: sysDir.id, path: '/system/menus', component: 'system/menu/index', perm: 'menu:query', icon: 'menu', sort: 4 },
  });

  const permMenu = await prisma.menu.create({
    data: { name: '权限管理', type: 1, parentId: sysDir.id, path: '/system/permissions', component: 'system/permission/index', perm: 'perm:query', icon: 'safety', sort: 5 },
  });

  // ── 4. 创建角色 ──
  const adminRole = await prisma.role.create({
    data: { name: 'admin', label: '超级管理员', sort: 1, remark: '系统超级管理员，拥有所有权限' },
  });

  const financeRole = await prisma.role.create({
    data: { name: 'finance_manager', label: '财务经理', sort: 2, remark: '财务部门经理' },
  });

  const employeeRole = await prisma.role.create({
    data: { name: 'employee', label: '普通员工', sort: 3, remark: '普通员工' },
  });

  // ── 5. 为 admin 角色分配所有菜单和权限 ──
  const allMenus = await prisma.menu.findMany({ where: { deletedAt: null } });
  const allPermissions = await prisma.permission.findMany({ where: { deletedAt: null } });

  for (const menu of allMenus) {
    await prisma.roleMenu.create({ data: { roleId: adminRole.id, menuId: menu.id } });
  }
  for (const perm of allPermissions) {
    await prisma.rolePermission.create({
      data: { roleId: adminRole.id, permissionId: perm.id },
    });
  }

  // 为财务经理分配部分权限
  const financePerms = await prisma.permission.findMany({
    where: { code: { in: ['user:query', 'dept:query'] } },
  });
  for (const perm of financePerms) {
    await prisma.rolePermission.create({
      data: { roleId: financeRole.id, permissionId: perm.id },
    });
  }

  // ── 6. 创建默认管理员用户 ──
  const hashedPassword = await bcrypt.hash('admin123', 10);

  await prisma.user.create({
    data: {
      username: 'admin',
      password: hashedPassword,
      realName: '系统管理员',
      email: 'admin@example.com',
      phone: '13800000000',
      status: 1,
      departmentId: deptFinance.id,
      roles: {
        create: [{ roleId: adminRole.id }],
      },
    },
  });

  // 创建一个普通测试用户
  const userPassword = await bcrypt.hash('user123', 10);
  await prisma.user.create({
    data: {
      username: 'zhangsan',
      password: userPassword,
      realName: '张三',
      email: 'zhangsan@example.com',
      status: 1,
      departmentId: deptTravel.id,
      roles: {
        create: [{ roleId: employeeRole.id }],
      },
    },
  });

  console.log('✅ 种子数据创建完成');
  console.log('管理员账号: admin / admin123');
  console.log('测试账号: zhangsan / user123');
}

/** 初始化财务基础数据 */
async function seedFinance() {
  // 币种
  const cny = await prisma.currency.upsert({
    where: { code: 'CNY' },
    update: {},
    create: { code: 'CNY', name: '人民币', symbol: '¥', decimalPlaces: 2, isActive: true, sort: 1 },
  });
  await prisma.currency.upsert({
    where: { code: 'USD' },
    update: {},
    create: { code: 'USD', name: '美元', symbol: '$', decimalPlaces: 2, isActive: true, sort: 2 },
  });
  await prisma.currency.upsert({
    where: { code: 'EUR' },
    update: {},
    create: { code: 'EUR', name: '欧元', symbol: '€', decimalPlaces: 2, isActive: true, sort: 3 },
  });

  // 汇率 CNY→USD
  await prisma.exchangeRate.create({
    data: { fromCurrency: 'CNY', toCurrency: 'USD', rate: 0.138, effectiveDate: new Date(), source: 'MANUAL' },
  });

  // 费用类型
  const travelParent = await prisma.expenseType.upsert({
    where: { code: 'TRAVEL' },
    update: {},
    create: { code: 'TRAVEL', name: '差旅费', hasInvoice: true, budgetCategory: 'TRAVEL', sort: 1 },
  });
  await prisma.expenseType.upsert({
    where: { code: 'TRAVEL_MEAL' },
    update: {},
    create: { code: 'TRAVEL_MEAL', name: '餐费', parentId: travelParent.id, hasInvoice: true, budgetCategory: 'TRAVEL', sort: 1 },
  });
  await prisma.expenseType.upsert({
    where: { code: 'TRAVEL_TRANSPORT' },
    update: {},
    create: { code: 'TRAVEL_TRANSPORT', name: '交通费', parentId: travelParent.id, hasInvoice: true, budgetCategory: 'TRAVEL', sort: 2 },
  });
  await prisma.expenseType.upsert({
    where: { code: 'TRAVEL_ACCOMMODATION' },
    update: {},
    create: { code: 'TRAVEL_ACCOMMODATION', name: '住宿费', parentId: travelParent.id, hasInvoice: true, budgetCategory: 'TRAVEL', sort: 3 },
  });

  const officeParent = await prisma.expenseType.upsert({
    where: { code: 'OFFICE' },
    update: {},
    create: { code: 'OFFICE', name: '办公费', hasInvoice: true, budgetCategory: 'OFFICE', sort: 2 },
  });
  await prisma.expenseType.upsert({
    where: { code: 'OFFICE_SUPPLIES' },
    update: {},
    create: { code: 'OFFICE_SUPPLIES', name: '办公用品', parentId: officeParent.id, hasInvoice: true, budgetCategory: 'OFFICE', sort: 1 },
  });

  const entertainmentParent = await prisma.expenseType.upsert({
    where: { code: 'ENTERTAINMENT' },
    update: {},
    create: { code: 'ENTERTAINMENT', name: '招待费', hasInvoice: true, budgetCategory: 'ENTERTAINMENT', sort: 3 },
  });

  console.log('✅ 财务基础数据初始化完成');
}

main()
  .catch((e) => {
    console.error('❌ 种子数据创建失败:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
