import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateAccountSubjectDto, UpdateAccountSubjectDto } from './dto/create-account-subject.dto';

@Injectable()
export class AccountSubjectService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateAccountSubjectDto) {
    const level = dto.level || (dto.parentId ? undefined : 1);
    return this.prisma.accountSubject.create({ data: { ...dto, level: level!, isLeaf: true } });
  }

  async findAll() {
    return this.prisma.accountSubject.findMany({
      where: { deletedAt: null },
      orderBy: { code: 'asc' },
    });
  }

  async findTree() {
    const all = await this.prisma.accountSubject.findMany({
      where: { deletedAt: null, status: 1 },
      orderBy: { code: 'asc' },
    });
    return this.buildTree(all);
  }

  async findOne(id: string) {
    const subj = await this.prisma.accountSubject.findUnique({
      where: { id },
      include: { parent: true, children: true },
    });
    if (!subj || subj.deletedAt) throw new NotFoundException('会计科目不存在');
    return subj;
  }

  async update(id: string, dto: UpdateAccountSubjectDto) {
    await this.findOne(id);
    return this.prisma.accountSubject.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.findOne(id);
    const children = await this.prisma.accountSubject.count({ where: { parentId: id, deletedAt: null } });
    if (children > 0) throw new NotFoundException('存在子级科目，无法删除');
    await this.prisma.accountSubject.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  private buildTree(items: any[]): any[] {
    const map = new Map<string, any>();
    const roots: any[] = [];
    items.forEach((item) => map.set(item.id, { ...item, children: [] }));
    items.forEach((item) => {
      const node = map.get(item.id);
      if (item.parentId && map.has(item.parentId)) {
        map.get(item.parentId).children.push(node);
      } else {
        roots.push(node);
      }
    });
    return roots;
  }
}
