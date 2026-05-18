import React, { useEffect, useState } from 'react';
import { Card, Descriptions, Tag, Button, Space, Spin, message, Timeline, Table, Modal, Input, Form, Result } from 'antd';
import { ArrowLeftOutlined, CheckCircleOutlined, CloseCircleOutlined, EditOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { getApplication, createApproval } from '../../api/travel';
import type { TravelApplication } from '../../types/travel';
import { TravelStatus, TravelStatusLabel, TravelStatusColors, ApprovalStatus, ApprovalStatusLabel, BudgetCategoryLabel } from '../../types/travel';

const Detail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<TravelApplication | null>(null);
  const [approveLoading, setApproveLoading] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectForm] = Form.useForm();

  const fetchData = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await getApplication(id);
      setData(res);
    } catch (err: any) {
      message.error(err?.response?.data?.message || '获取详情失败');
      navigate('/travel');
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, [id]);

  const handleApprove = async () => {
    setApproveLoading(true);
    try { await createApproval({ applicationId: id!, status: 'APPROVED' }); message.success('审批通过'); fetchData(); }
    catch (err: any) { message.error(err?.response?.data?.message || '操作失败'); }
    finally { setApproveLoading(false); }
  };

  const handleReject = async () => {
    const values = await rejectForm.validateFields();
    setApproveLoading(true);
    try { await createApproval({ applicationId: id!, status: 'REJECTED', comment: values.comment }); message.success('已驳回'); setRejectModalOpen(false); fetchData(); }
    catch (err: any) { message.error(err?.response?.data?.message || '操作失败'); }
    finally { setApproveLoading(false); }
  };

  if (loading) return <Card><Spin style={{ display: 'block', padding: 100 }} /></Card>;
  if (!data) return null;

  const totalEstimated = data.budgets.reduce((sum, b) => sum + Number(b.estimatedAmount), 0);

  const approvalStatusColor: Record<string, string> = {
    [ApprovalStatus.PENDING]: 'orange',
    [ApprovalStatus.APPROVED]: 'green',
    [ApprovalStatus.REJECTED]: 'red',
  };

  return (
    <div>
      <Card>
        <Space style={{ marginBottom: 16 }}>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/travel')}>返回</Button>
          {data.status === TravelStatus.DRAFT && <Button icon={<EditOutlined />} onClick={() => navigate(`/travel/${id}/edit`)}>编辑</Button>}
        </Space>
        <Descriptions title={<Space><span>差旅申请详情</span><Tag color={TravelStatusColors[data.status]}>{TravelStatusLabel[data.status]}</Tag></Space>} bordered column={2}>
          <Descriptions.Item label="出差事由" span={2}>{data.title}</Descriptions.Item>
          <Descriptions.Item label="申请人">{data.applicant.realName}</Descriptions.Item>
          <Descriptions.Item label="所属部门">{data.applicant.department?.name || '-'}</Descriptions.Item>
          <Descriptions.Item label="目的地">{data.destination}</Descriptions.Item>
          <Descriptions.Item label="交通工具">{data.transportation}</Descriptions.Item>
          <Descriptions.Item label="出发日期">{dayjs(data.departureDate).format('YYYY-MM-DD')}</Descriptions.Item>
          <Descriptions.Item label="返回日期">{dayjs(data.returnDate).format('YYYY-MM-DD')}</Descriptions.Item>
          <Descriptions.Item label="出差天数">{data.duration} 天</Descriptions.Item>
          <Descriptions.Item label="创建时间">{dayjs(data.createdAt).format('YYYY-MM-DD HH:mm')}</Descriptions.Item>
          <Descriptions.Item label="备注说明" span={2}>{data.description || '-'}</Descriptions.Item>
        </Descriptions>
      </Card>

      <Card title="预算明细" style={{ marginTop: 16 }}>
        <Table dataSource={data.budgets} rowKey="id" pagination={false}
          columns={[
            { title: '预算类别', dataIndex: 'category', width: 100, render: (v: string) => BudgetCategoryLabel[v] || v },
            { title: '预算金额', dataIndex: 'estimatedAmount', width: 120, align: 'right', render: (v: any) => `¥${Number(v).toLocaleString()}` },
            { title: '实际金额', dataIndex: 'actualAmount', width: 120, align: 'right', render: (v: any) => v != null ? `¥${Number(v).toLocaleString()}` : '-' },
            { title: '说明', dataIndex: 'description' },
          ]}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0}><strong>合计</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={1} align="right"><strong>¥{totalEstimated.toLocaleString()}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={2} />
              <Table.Summary.Cell index={3} />
            </Table.Summary.Row>
          )} />
      </Card>

      <Card title="审批记录" style={{ marginTop: 16 }}>
        {data.approvals.length > 0 ? (
          <Timeline items={data.approvals.map(a => ({
            color: a.status === ApprovalStatus.APPROVED ? 'green' : a.status === ApprovalStatus.REJECTED ? 'red' : 'gray',
            children: (
              <div>
                <Space>
                  <strong>{a.approver.realName}</strong>
                  <Tag color={approvalStatusColor[a.status]}>{ApprovalStatusLabel[a.status]}</Tag>
                  <span style={{ color: '#999', fontSize: 12 }}>{dayjs(a.createdAt).format('YYYY-MM-DD HH:mm')}</span>
                </Space>
                {a.comment && <div style={{ marginTop: 4, color: '#666' }}>意见：{a.comment}</div>}
              </div>
            ),
          }))} />
        ) : (
          <Result status="info" title="暂无审批记录" subTitle="申请尚未进入审批流程" />
        )}
      </Card>

      {data.status === TravelStatus.PENDING && (
        <Card style={{ marginTop: 16, textAlign: 'center' }}>
          <Space size={16}>
            <Button type="primary" icon={<CheckCircleOutlined />} loading={approveLoading} onClick={handleApprove} style={{ height: 40, paddingInline: 32 }}>审批通过</Button>
            <Button danger icon={<CloseCircleOutlined />} onClick={() => { rejectForm.resetFields(); setRejectModalOpen(true); }} style={{ height: 40, paddingInline: 32 }}>驳回</Button>
          </Space>
        </Card>
      )}

      <Modal title="驳回申请" open={rejectModalOpen} onOk={handleReject} onCancel={() => setRejectModalOpen(false)} confirmLoading={approveLoading}>
        <Form form={rejectForm} layout="vertical">
          <Form.Item name="comment" label="驳回原因" rules={[{ required: true, message: '请输入驳回原因' }]}>
            <Input.TextArea rows={3} placeholder="请说明驳回原因..." />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Detail;
