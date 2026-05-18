import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { QueryInvoiceDto } from './dto/query-invoice.dto';
import { WriteOffInvoiceDto } from './dto/write-off-invoice.dto';
import { InvoiceStatus, Prisma } from '@prisma/client';

@Injectable()
export class InvoiceService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async create(dto: CreateInvoiceDto, userId: string) {
    const localAmount = dto.currencyCode && dto.currencyCode !== 'CNY' && dto.exchangeRate
      ? dto.totalAmount * dto.exchangeRate
      : undefined;

    return this.prisma.$transaction(async (tx) => {
      // 在事务内检查重复（仅检查 NORMAL 状态的发票，已作废的不算重复），防止并发创建
      const existing = await tx.invoice.findFirst({
        where: {
          invoiceNo: dto.invoiceNo,
          invoiceCode: dto.invoiceCode || { not: null }, // 避免空字符串匹配 null
          status: InvoiceStatus.NORMAL,
          deletedAt: null,
        },
      });
      if (existing) {
        throw new BadRequestException('发票已存在，请勿重复录入');
      }

      const invoice = await tx.invoice.create({
        data: {
          invoiceNo: dto.invoiceNo,
          invoiceCode: dto.invoiceCode,
          invoiceType: dto.invoiceType as any,
          issuerName: dto.issuerName,
          issuerTaxId: dto.issuerTaxId,
          issuerAddress: dto.issuerAddress,
          issuerBank: dto.issuerBank,
          issuerBankAccount: dto.issuerBankAccount,
          buyerName: dto.buyerName,
          buyerTaxId: dto.buyerTaxId,
          issueDate: new Date(dto.issueDate),
          amount: dto.amount,
          taxAmount: dto.taxAmount || 0,
          totalAmount: dto.totalAmount,
          taxRate: dto.taxRate || 0,
          currencyCode: dto.currencyCode || 'CNY',
          originalAmount: dto.originalAmount,
          exchangeRate: dto.exchangeRate,
          localAmount,
          imageUrl: dto.imageUrl,
          remark: dto.remark,
          status: InvoiceStatus.NORMAL,
          createdBy: userId,
          items: dto.items?.length
            ? { create: dto.items.map((item) => ({
                itemName: item.itemName,
                specification: item.specification,
                unit: item.unit,
                quantity: item.quantity || null,
                unitPrice: item.unitPrice || null,
                amount: item.amount,
                taxRate: item.taxRate || 0,
                taxAmount: item.taxAmount || 0,
              })) }
            : undefined,
        },
        include: { items: true },
      });

      await this.audit.log({
        action: 'CREATE',
        entityType: 'INVOICE',
        entityId: invoice.id,
        entityNo: invoice.invoiceNo,
        snapshotAfter: { status: 'NORMAL', totalAmount: Number(invoice.totalAmount) },
      }, tx);

      return invoice;
    });
  }

  async findAll(query: QueryInvoiceDto) {
    const { keyword, invoiceType, status, issuerName, startDate, endDate, page = 1, pageSize = 10 } = query;
    const where: any = { deletedAt: null };

    if (invoiceType) where.invoiceType = invoiceType;
    if (status) where.status = status;
    if (issuerName) where.issuerName = { contains: issuerName };
    if (startDate || endDate) {
      where.issueDate = {};
      if (startDate) where.issueDate.gte = new Date(startDate);
      if (endDate) where.issueDate.lte = new Date(endDate);
    }
    if (keyword) {
      where.OR = [
        { invoiceNo: { contains: keyword } },
        { issuerName: { contains: keyword } },
        { buyerName: { contains: keyword } },
      ];
    }

    const [list, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { issueDate: 'desc' },
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  async findOne(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        items: true,
        writeOffs: true,
        reimbursementLinks: { include: { reimbursement: { select: { requestNo: true, title: true } } } },
      },
    });
    if (!invoice || invoice.deletedAt) throw new NotFoundException('发票不存在');
    return invoice;
  }

  async update(id: string, dto: UpdateInvoiceDto) {
    const existing = await this.findOne(id);
    if (existing.status !== InvoiceStatus.NORMAL) {
      throw new BadRequestException('只有正常状态的发票可以修改');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.items) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      }

      const updateData: any = {};
      if (dto.invoiceNo !== undefined) updateData.invoiceNo = dto.invoiceNo;
      if (dto.invoiceCode !== undefined) updateData.invoiceCode = dto.invoiceCode;
      if (dto.invoiceType !== undefined) updateData.invoiceType = dto.invoiceType;
      if (dto.issuerName !== undefined) updateData.issuerName = dto.issuerName;
      if (dto.issuerTaxId !== undefined) updateData.issuerTaxId = dto.issuerTaxId;
      if (dto.buyerName !== undefined) updateData.buyerName = dto.buyerName;
      if (dto.amount !== undefined) updateData.amount = dto.amount;
      if (dto.taxAmount !== undefined) updateData.taxAmount = dto.taxAmount;
      if (dto.totalAmount !== undefined) updateData.totalAmount = dto.totalAmount;
      if (dto.taxRate !== undefined) updateData.taxRate = dto.taxRate;
      if (dto.issueDate !== undefined) updateData.issueDate = new Date(dto.issueDate);
      if (dto.remark !== undefined) updateData.remark = dto.remark;
      if (dto.imageUrl !== undefined) updateData.imageUrl = dto.imageUrl;

      return tx.invoice.update({
        where: { id },
        data: {
          ...updateData,
          items: dto.items
            ? { create: dto.items.map((item) => ({
                itemName: item.itemName,
                specification: item.specification,
                unit: item.unit,
                quantity: item.quantity || null,
                unitPrice: item.unitPrice || null,
                amount: item.amount,
                taxRate: item.taxRate || 0,
                taxAmount: item.taxAmount || 0,
              })) }
            : undefined,
        },
        include: { items: true },
      });
    });
  }

  async void(id: string) {
    const invoice = await this.findOne(id);
    if (invoice.status !== InvoiceStatus.NORMAL) {
      throw new BadRequestException('只有正常状态的发票可以作废');
    }

    return this.prisma.invoice.update({
      where: { id },
      data: { status: InvoiceStatus.VOID },
    });
  }

  /** 核销处理 */
  async writeOff(id: string, dto: WriteOffInvoiceDto, userId: string) {
    const invoice = await this.findOne(id);
    if (invoice.status !== InvoiceStatus.NORMAL) {
      throw new BadRequestException('发票状态不允许核销');
    }

    // 计算已核销金额
    const totalWrittenOff = invoice.writeOffs
      .reduce((sum, wo) => sum + Number(wo.writeOffAmount), 0);

    const remaining = Number(invoice.totalAmount) - totalWrittenOff;
    if (dto.writeOffAmount > remaining) {
      throw new BadRequestException('核销金额超过发票剩余金额');
    }

    return this.prisma.$transaction(async (tx) => {
      const writeOff = await tx.invoiceWriteOff.create({
        data: {
          invoiceId: id,
          writeOffType: dto.writeOffType,
          writeOffAmount: dto.writeOffAmount,
          writeOffDate: dto.writeOffDate ? new Date(dto.writeOffDate) : new Date(),
          sourceType: dto.sourceType,
          sourceId: dto.sourceId,
          createdBy: userId,
        },
      });

      await this.audit.log({
        action: 'UPDATE',
        entityType: 'INVOICE',
        entityId: id,
        entityNo: invoice.invoiceNo,
        changes: { writeOffAmount: { old: totalWrittenOff, new: totalWrittenOff + dto.writeOffAmount } },
      }, tx);

      return writeOff;
    });
  }

  /** 查验状态更新 */
  async updateVerifyStatus(id: string, status: string, result?: string) {
    await this.findOne(id);
    return this.prisma.invoice.update({
      where: { id },
      data: {
        verifyStatus: status as any,
        verifyResult: result,
      },
    });
  }

  /** 获取发票剩余可核销金额 */
  async getRemainingAmount(id: string) {
    const invoice = await this.findOne(id);
    const totalWrittenOff = invoice.writeOffs
      .reduce((sum, wo) => sum + Number(wo.writeOffAmount), 0);
    return {
      totalAmount: Number(invoice.totalAmount),
      writtenOff: totalWrittenOff,
      remaining: Number(invoice.totalAmount) - totalWrittenOff,
    };
  }
}
