import React, { useEffect, useState } from 'react';
import { Card, Form, Input, InputNumber, DatePicker, Select, Button, Space, message, Spin, Divider, Table, Modal } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { createApplication, updateApplication, getApplication } from '../../api/travel';
import { BudgetCategoryLabel } from '../../types/travel';

interface BudgetItem {
  key: string;
  category: string;
  estimatedAmount: number;
  description?: string;
}

const TravelForm: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEdit = !!id;
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetItem | null>(null);
  const [budgetForm] = Form.useForm();

  useEffect(() => {
    if (isEdit) {
      setLoading(true);
      getApplication(id!)
        .then(res => {
          form.setFieldsValue({ ...res, departureDate: dayjs(res.departureDate), returnDate: dayjs(res.returnDate) });
          setBudgets(res.budgets.map(b => ({ key: b.id, category: b.category, estimatedAmount: Number(b.estimatedAmount), description: b.description })));
        })
        .catch(err => { message.error(err?.response?.data?.message || '获取申请失败'); navigate('/travel'); })
        .finally(() => setLoading(false));
    }
  }, [id]);

  const handleSubmit = async (values: any) => {
    if (budgets.length === 0) { message.warning('请至少添加一项预算'); return; }
    setSubmitting(true);
    try {
      const payload = {
        ...values,
        departureDate: values.departureDate.toISOString(),
        returnDate: values.returnDate.toISOString(),
        budgets: budgets.map(b => ({ category: b.category, estimatedAmount: b.estimatedAmount, description: b.description })),
      };
      if (isEdit) { await updateApplication(id!, payload); message.success('更新成功'); }
      else { await createApplication(payload); message.success('创建成功'); }
      navigate('/travel');
    } catch (err: any) { message.error(err?.response?.data?.message || '提交失败'); }
    finally { setSubmitting(false); }
  };

  const handleAddBudget = () => { setEditingBudget(null); budgetForm.resetFields(); setBudgetModalVisible(true); };
  const handleEditBudget = (record: BudgetItem) => { setEditingBudget(record); budgetForm.setFieldsValue(record); setBudgetModalVisible(true); };
  const handleSaveBudget = () => {
    budgetForm.validateFields().then((values: any) => {
      if (editingBudget) setBudgets(prev => prev.map(b => b.key === editingBudget.key ? { ...b, ...values } : b));
      else setBudgets(prev => [...prev, { ...values, key: Date.now().toString() }]);
      setBudgetModalVisible(false);
    });
  };

  const budgetColumns = [
    { title: '预算类别', dataIndex: 'category', width: 120, render: (v: string) => BudgetCategoryLabel[v] || v },
    { title: '预算金额', dataIndex: 'estimatedAmount', width: 120, render: (v: number) => `¥${v.toLocaleString()}` },
    { title: '说明', dataIndex: 'description', ellipsis: true },
    {
      title: '操作', key: 'action', width: 120,
      render: (_: any, record: BudgetItem) => (
        <Space>
          <Button type="link" size="small" onClick={() => handleEditBudget(record)}>编辑</Button>
          <Button type="link" size="small" danger icon={<DeleteOutlined />} onClick={() => setBudgets(prev => prev.filter(b => b.key !== record.key))}>删除</Button>
        </Space>
      ),
    },
  ];

  if (loading) return <Card><Spin style={{ display: 'block', padding: 100 }} /></Card>;

  return (
    <Card title={isEdit ? '编辑差旅申请' : '新建差旅申请'}>
      <Form form={form} layout="vertical" onFinish={handleSubmit} initialValues={{ transportation: '高铁' }} style={{ maxWidth: 800 }}>
        <Form.Item name="title" label="出差事由" rules={[{ required: true, message: '请输入出差事由' }]}>
          <Input placeholder="请输入出差事由" maxLength={100} />
        </Form.Item>
        <Form.Item name="destination" label="目的地" rules={[{ required: true, message: '请输入目的地' }]}>
          <Input placeholder="请输入目的地" />
        </Form.Item>
        <Space style={{ width: '100%' }} size={16} align="start">
          <Form.Item name="departureDate" label="出发日期" rules={[{ required: true, message: '请选择出发日期' }]}>
            <DatePicker />
          </Form.Item>
          <Form.Item name="returnDate" label="返回日期" rules={[{ required: true, message: '请选择返回日期' }]}>
            <DatePicker />
          </Form.Item>
          <Form.Item name="duration" label="出差天数" rules={[{ required: true, message: '请输入天数' }]}>
            <InputNumber min={1} max={365} />
          </Form.Item>
        </Space>
        <Form.Item name="transportation" label="交通工具" rules={[{ required: true, message: '请选择交通工具' }]}>
          <Select options={[{ value: '飞机', label: '飞机' }, { value: '高铁', label: '高铁' }, { value: '火车', label: '火车' }, { value: '汽车', label: '汽车' }, { value: '轮船', label: '轮船' }, { value: '其他', label: '其他' }]} style={{ width: 200 }} />
        </Form.Item>
        <Form.Item name="description" label="备注说明">
          <Input.TextArea rows={3} maxLength={500} />
        </Form.Item>

        <Divider>预算明细</Divider>
        <Table columns={budgetColumns} dataSource={budgets} rowKey="key" pagination={false} style={{ marginBottom: 16 }}
          locale={{ emptyText: '暂无预算项，请点击下方按钮添加' }} />
        <Button type="dashed" icon={<PlusOutlined />} onClick={handleAddBudget}>添加预算项</Button>
        <Divider />
        <Space>
          <Button type="primary" htmlType="submit" loading={submitting}>{isEdit ? '保存' : '创建'}</Button>
          <Button onClick={() => navigate('/travel')}>取消</Button>
        </Space>
      </Form>

      <Modal title={editingBudget ? '编辑预算项' : '添加预算项'} open={budgetModalVisible} onOk={handleSaveBudget} onCancel={() => setBudgetModalVisible(false)}>
        <Form form={budgetForm} layout="vertical">
          <Form.Item name="category" label="预算类别" rules={[{ required: true, message: '请选择类别' }]}>
            <Select options={Object.entries(BudgetCategoryLabel).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
          <Form.Item name="estimatedAmount" label="预算金额" rules={[{ required: true, message: '请输入金额' }]}>
            <InputNumber min={0} precision={2} prefix="¥" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="description" label="说明">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
};

export default TravelForm;
