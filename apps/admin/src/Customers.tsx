import { App, Button, Drawer, Form, Input, Modal, Select, Space, Table, Tabs } from 'antd';
import type { TableColumnsType } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { useCallback, useState } from 'react';
import { displayDate, errorText, query } from './api';
import type { Api, Customer, CustomerDetail, Group } from './api';
import { OrderHistory } from './Orders';
import { EmptyState, ErrorBanner, LabelTag, Panel, tablePagination, useLoad } from './ui';

type SearchFilters = { phone?: string; q?: string; groupId?: number };
type GroupOption = { value: number; label: string };

export default function Customers({ api }: { api: Api }) {
  const [tab, setTab] = useState('customers');
  const [filters, setFilters] = useState<SearchFilters>({});
  const [activeCustomer, setActiveCustomer] = useState<Customer>();
  const [editingMembership, setEditingMembership] = useState<Customer>();
  const [groupEditor, setGroupEditor] = useState<Group | 'new'>();
  const [form] = Form.useForm<SearchFilters>();
  const customers = useLoad(useCallback(signal => api.get<Customer[]>(query('/admin/customers', filters), signal), [api, filters]));
  const groups = useLoad(useCallback(signal => api.get<Group[]>('/admin/groups', signal), [api]));
  const groupOptions = (groups.data ?? []).map(group => ({ value: group.id, label: group.name }));

  function membershipSaved(updated: Customer) {
    setEditingMembership(undefined);
    setActiveCustomer(current => current?.id === updated.id ? updated : current);
    customers.setData(current => filters.groupId && updated.groupId !== filters.groupId
      ? current?.filter(customer => customer.id !== updated.id)
      : current?.map(customer => customer.id === updated.id ? updated : customer));
    customers.reload();
  }

  const columns: TableColumnsType<Customer> = [
    { title: '顾客', dataIndex: 'name', render: (name, customer) => <button type="button" className="text-action"
      onClick={() => setActiveCustomer(customer)}>{name || '顾客 #' + customer.id}</button> },
    { title: '绑定手机号', dataIndex: 'phone', render: number => number || '未绑定' },
    { title: '所属客户组', dataIndex: 'groupName', render: name => <LabelTag value={name || '未分组'} muted={!name} /> },
    { title: '注册时间', dataIndex: 'createdAt', render: displayDate },
    { title: '操作', width: 170, render: (_, customer) => <Space size={12} wrap>
      <button type="button" className="text-action" onClick={() => setActiveCustomer(customer)}>查看详情</button>
      <button type="button" className="text-action" onClick={() => setEditingMembership(customer)}>更改分组</button>
    </Space> },
  ];

  const groupColumns: TableColumnsType<Group> = [
    { title: '客户组名称', dataIndex: 'name', render: name => <strong>{name}</strong> },
    { title: '操作', width: 190, render: (_, group) => <Space size={16}>
      <button type="button" className="text-action" onClick={() => {
        setTab('customers');
        form.setFieldsValue({ phone: undefined, q: undefined, groupId: group.id });
        setFilters({ groupId: group.id });
      }}>查看成员</button>
      <button type="button" className="text-action" onClick={() => setGroupEditor(group)}>编辑</button>
    </Space> },
  ];

  return <>
    <ErrorBanner error={customers.error} retry={customers.reload} />
    <ErrorBanner error={groups.error} retry={groups.reload} />
    <Panel className="table-panel">
      <Tabs className="section-tabs" activeKey={tab} items={[{ key: 'customers', label: '客户列表' }, { key: 'groups', label: '客户组' }]}
        onChange={setTab} tabBarExtraContent={tab === 'groups'
          ? <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => setGroupEditor('new')}>新增客户组</Button>
          : undefined} />
      {tab === 'customers' ? <>
        <Form form={form} className="list-filters expanded-filters customer-filters" layout="vertical" requiredMark={false}
          onFinish={(values: SearchFilters) => setFilters({ ...values, phone: values.phone?.trim(), q: values.q?.trim() })}>
          <Form.Item name="phone" label="手机号"><Input allowClear inputMode="tel" placeholder="输入绑定手机号" /></Form.Item>
          <Form.Item name="q" label="订单关键词"><Input allowClear placeholder="收货人、商品名或快递单号" /></Form.Item>
          <Form.Item name="groupId" label="客户组"><Select allowClear options={groupOptions} placeholder="全部客户组" /></Form.Item>
          <Space className="filter-actions">
            <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>查询</Button>
            <Button onClick={() => { form.resetFields(); setFilters({}); }}>重置</Button>
          </Space>
        </Form>
        <Table rowKey="id" columns={columns} dataSource={customers.data} loading={customers.loading}
          scroll={{ x: 750 }} pagination={tablePagination} locale={{ emptyText: <EmptyState label="没有符合条件的顾客" /> }} />
      </> : <Table rowKey="id" columns={groupColumns} dataSource={groups.data} loading={groups.loading}
        scroll={{ x: 360 }} pagination={tablePagination} locale={{ emptyText: <EmptyState label="暂无客户组" /> }} />}
    </Panel>
    {activeCustomer && <CustomerDrawer key={activeCustomer.id} api={api} entry={activeCustomer}
      onClose={() => setActiveCustomer(undefined)} onEditGroup={setEditingMembership} />}
    {editingMembership && <CustomerGroupEditor key={editingMembership.id} api={api} customer={editingMembership}
      options={groupOptions} loading={groups.loading} onClose={() => setEditingMembership(undefined)} onSave={membershipSaved} />}
    {groupEditor && <GroupEditor api={api} value={groupEditor === 'new' ? undefined : groupEditor}
      onClose={() => setGroupEditor(undefined)} onSave={() => {
        setGroupEditor(undefined);
        groups.reload();
        customers.reload();
      }} />}
  </>;
}

function CustomerDrawer({ api, entry, onClose, onEditGroup }: {
  api: Api; entry: Customer; onClose: () => void; onEditGroup: (customer: Customer) => void;
}) {
  const detail = useLoad(useCallback(signal => api.get<CustomerDetail>('/admin/customers/' + entry.id, signal), [api, entry]));
  const customer = detail.data;

  return <Drawer open onClose={onClose} size={650} title="客户详情">
    <ErrorBanner error={detail.error} retry={detail.reload} />
    {detail.loading && !customer && <div className="page-loading" role="status">正在读取顾客信息…</div>}
    {customer && <>
      <div className="detail-summary"><div><h2>{customer.name || '顾客 #' + customer.id}</h2>
        <p>{customer.phone || '未绑定手机号'}　·　注册于 {displayDate(customer.createdAt)}</p></div>
        <Space size={8} wrap>
          <LabelTag value={customer.groupName || '未分组'} muted={!customer.groupName} />
          <Button size="small" disabled={detail.loading} onClick={() => onEditGroup(customer)}>更改分组</Button>
        </Space>
      </div>
      <section className="detail-section">
        <h3>历史订单</h3>
        <OrderHistory orders={customer.orders} />
      </section>
    </>}
  </Drawer>;
}

function CustomerGroupEditor({ api, customer, options, loading, onClose, onSave }: {
  api: Api; customer: Customer; options: GroupOption[]; loading: boolean; onClose: () => void; onSave: (customer: Customer) => void;
}) {
  const { message } = App.useApp();
  const initialGroup = customer.groupId ?? 0;
  const [group, setGroup] = useState(initialGroup);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const choices = [{ value: 0, label: '未分组' }, ...options];
  if (initialGroup && !options.some(option => option.value === initialGroup)) {
    choices.push({ value: initialGroup, label: customer.groupName || '客户组 #' + initialGroup });
  }

  async function save() {
    if (saving || group === initialGroup) return;
    setSaving(true);
    setError(undefined);
    try {
      const updated = await api.write<Customer>('/admin/customers/' + customer.id + '/group', 'PUT', { groupId: group || null });
      message.success('客户分组已更新');
      onSave(updated);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  return <Modal open title="更改分组" onCancel={onClose} onOk={save} okText="保存分组"
    confirmLoading={saving} okButtonProps={{ disabled: group === initialGroup }} closable={!saving} keyboard={!saving}
    mask={{ closable: !saving }} cancelButtonProps={{ disabled: saving }}>
    <ErrorBanner error={error} />
    <div className="customer-group-form">
      <div className="two-line">
        <strong>{customer.name || '顾客 #' + customer.id}</strong>
        <span>{customer.phone || '未绑定手机号'}</span>
      </div>
      <label htmlFor="customer-group">所属客户组</label>
      <Select id="customer-group" options={choices} value={group} onChange={setGroup}
        loading={loading} disabled={saving} showSearch optionFilterProp="label" />
    </div>
  </Modal>;
}

function GroupEditor({ api, value, onClose, onSave }: { api: Api; value?: Group; onClose: () => void; onSave: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ name: string }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  async function save({ name }: { name: string }) {
    setSaving(true);
    setError(undefined);
    try {
      await api.write('/admin/groups' + (value ? '/' + value.id : ''), value ? 'PUT' : 'POST', { name: name.trim() });
      message.success(value ? '客户组已更新' : '客户组已创建');
      onSave();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  return <Modal open title={value ? '编辑客户组' : '新增客户组'} onCancel={onClose} onOk={() => form.submit()}
    okText="保存客户组" confirmLoading={saving} closable={!saving} mask={{ closable: !saving }} cancelButtonProps={{ disabled: saving }}>
    <ErrorBanner error={error} />
    <Form form={form} layout="vertical" className="modal-form" initialValues={value} onFinish={save} requiredMark={false}>
      <Form.Item label="客户组名称" name="name" rules={[{ required: true, whitespace: true, message: '请输入客户组名称' }]}>
        <Input placeholder="输入客户组名称" />
      </Form.Item>
    </Form>
  </Modal>;
}
