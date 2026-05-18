import React, { useEffect, useState } from 'react';
import { Card, Table, Button, Space, Tag, Input, Select, DatePicker, Form, Row, Col, Statistic, Modal, message, Tooltip } from 'antd';
import { PlusOutlined, SearchOutlined, EyeOutlined, EditOutlined, DeleteOutlined, CheckCircleOutlined, CloseCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import type { ColumnsType } from 'antd/es/table';
import { getApplications, deleteApplication, submitApplication, cancelApplication, getStats } from '../../api/travel';
import type { TravelApplication, QueryParams, TravelStats } from '../../types/travel';
import { TravelStatus, TravelStatusLabel, TravelStatusColors } from '../../types/travel';

const TravelList: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<TravelApplication[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<TravelStats | null>(null);
  const [params, setParams] = useState<QueryParams>({ page: 1, pageSize: 10 });
  const [searchForm] = Form.useForm();

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await getApplications(params);
      setData(res.list);
      setTotal(res.total);
    } catch (err: any) {
      message.error(err?.response?.data?.message || '获取列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const res = await getStats();
      setStats(res);
    } catch { /* stats are optional */ }
  };

  useEffect(() => { fetchData(); fetchStats(); }, [params]);

  const handleSearch = (values: any) => {
    setParams(prev => ({
      ...prev, page: 1,
      keyword: values.keyword,
      status: values.status || undefined,
      startDate: values.dateRange?.[0]?.toISOString(),
      endDate: values.dateRange?.[1]?.toISOString(),
    }));
  };

  const handleReset = () => {
    searchForm.resetFields();
    setParams({ page: 1, pageSize: 10 });
  };

  const handleDelete = (id: string) => {
    Modal.confirm({
      title: '确认删除',
      content: '确定要删除该差旅申请吗？',
      onOk: async () => {
        try {
          await deleteApplication(id);
          message.success('删除成功');
          fetchData();
          fetchStats();
        } catch (err: any) {
          message.error(err?.response?.data?.message || '删除失败');
        }
      },
    });
  };

  const handleSubmit = (id: string) => {
    Modal.confirm({
      title: '确认提交',
      content: '提交后将进入审批流程，确定提交吗？',
      onOk: async () => {
        try {
          await submitApplication(id);
          message.success('提交成功');
          fetchData();
          fetchStats();
        } catch (err: any) {
          message.error(err?.response?.data?.message || '提交失败');
        }
      },
    });
  };

  const handleCancel = (id: string) => {
    Modal.confirm({
      title: '确认撤销',
      content: '确定要撤销该申请吗？',
      onOk: async () => {
        try {
          await cancelApplication(id);
          message.success('撤销成功');
          fetchData();
          fetchStats();
        } catch (err: any) {
          message.error(err?.response?.data?.message || '撤销失败');
        }
      },
    });
  };

  const columns: ColumnsType<TravelApplication> = [
    { title: '出差事由', dataIndex: 'title', width: 200, ellipsis: true },
    { title: '申请人', dataIndex: ['applicant', 'realName'], width: 100 },
    { title: '目的地', dataIndex: 'destination', width: 120 },
    { title: '出发日期', dataIndex: 'departureDate', width: 120, render: (v) => dayjs(v).format('YYYY-MM-DD') },
    { title: '返回日期', dataIndex: 'returnDate', width: 120, render: (v) => dayjs(v).format('YYYY-MM-DD') },
    { title: '天数', dataIndex: 'duration', width: 60, align: 'center' },
    { title: '状态', dataIndex: 'status', width: 100, render: (s: TravelStatus) => <Tag color={TravelStatusColors[s]}>{TravelStatusLabel[s]}</Tag> },
    { title: '创建时间', dataIndex: 'createdAt', width: 160, render: (v) => dayjs(v).format('YYYY-MM-DD HH:mm') },
    {
      title: '操作', key: 'action', width: 240, fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Tooltip title="查看"><Button type="link" size="small" icon={<EyeOutlined />} onClick={() => navigate(`/travel/${record.id}`)} /></Tooltip>
          {record.status === TravelStatus.DRAFT && (
            <>
              <Tooltip title="编辑"><Button type="link" size="small" icon={<EditOutlined />} onClick={() => navigate(`/travel/${record.id}/edit`)} /></Tooltip>
              <Tooltip title="提交审批"><Button type="link" size="small" icon={<CheckCircleOutlined />} onClick={() => handleSubmit(record.id)} /></Tooltip>
              <Tooltip title="删除"><Button type="link" size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)} /></Tooltip>
            </>
          )}
          {record.status === TravelStatus.PENDING && (
            <Tooltip title="撤销"><Button type="link" size="small" icon={<CloseCircleOutlined />} onClick={() => handleCancel(record.id)} /></Tooltip>
          )}
        </Space>
      ),
    },
  ];

  const items = stats ? [
    { title: '总计', value: stats.total, color: '#1677ff' },
    { title: '草稿', value: stats.draft, color: '#999' },
    { title: '待审批', value: stats.pending, color: '#1677ff' },
    { title: '已通过', value: stats.approved, color: '#52c41a' },
    { title: '已驳回', value: stats.rejected, color: '#ff4d4f' },
    { title: '已结算', value: stats.settled, color: '#722ed1' },
  ] : [];

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Row gutter={16}>
          {items.map(item => (
            <Col span={4} key={item.title}>
              <Statistic title={item.title} value={item.value} valueStyle={{ color: item.color }} />
            </Col>
          ))}
        </Row>
      </Card>

      <Card>
        <Form form={searchForm} layout="inline" onFinish={handleSearch} style={{ marginBottom: 16 }}>
          <Form.Item name="keyword">
            <Input placeholder="搜索事由/目的地" prefix={<SearchOutlined />} allowClear style={{ width: 200 }} />
          </Form.Item>
          <Form.Item name="status">
            <Select placeholder="审批状态" allowClear style={{ width: 140 }}
              options={Object.entries(TravelStatusLabel).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
          <Form.Item name="dateRange">
            <DatePicker.RangePicker style={{ width: 240 }} />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Form.Item>
        </Form>

        <Row justify="space-between" style={{ marginBottom: 16 }}>
          <Col />
          <Col>
            <Space>
              <Button icon={<ReloadOutlined />} onClick={fetchData}>刷新</Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/travel/create')}>新建申请</Button>
            </Space>
          </Col>
        </Row>

        <Table columns={columns} dataSource={data} rowKey="id" loading={loading} scroll={{ x: 1200 }}
          pagination={{ current: params.page, pageSize: params.pageSize, total, showSizeChanger: true, showTotal: (t) => `共 ${t} 条`,
            onChange: (page, pageSize) => setParams(prev => ({ ...prev, page, pageSize })) }} />
      </Card>
    </div>
  );
};

export default TravelList;
