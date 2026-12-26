import { App, Button, Drawer, Form, Input, InputNumber, Select, Space, Switch, Table } from 'antd';
import type { TableColumnsType } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { useCallback, useState } from 'react';
import { displayDate, errorText, localDateTime, money, storeTimestamp } from './api';
import type { Api, Coupon, Group } from './api';
import { EmptyState, ErrorBanner, LabelTag, Panel, tablePagination, useLoad } from './ui';

type CouponInput = Omit<Coupon, 'id' | 'claimedCount'>;
type CouponForm = Omit<CouponInput, 'valueCents' | 'minSpendCents'> & { value: number; minimum: number };

function writeData({ groupId, name, valueCents, minSpendCents, startsAt, endsAt, quantity, active }: CouponInput): CouponInput {
  return { groupId, name, valueCents, minSpendCents, startsAt, endsAt, quantity, active };
}

function couponState(coupon: Coupon) {
  if (!coupon.active) return { text: '已停用', muted: true };
  const now = Date.now();
  if (new Date(coupon.endsAt).getTime() <= now) return { text: '已结束', muted: true };
  if (new Date(coupon.startsAt).getTime() > now) return { text: '待开始', muted: true };
  if (coupon.quantity <= coupon.claimedCount) return { text: '已领完', muted: true };
  return { text: '可领取', muted: false };
}

export default function Coupons({ api }: { api: Api }) {
  const { message } = App.useApp();
  const [keyword, setKeyword] = useState('');
  const [group, setGroup] = useState<number>();
  const [editor, setEditor] = useState<Coupon | 'new'>();
  const [savingId, setSavingId] = useState<number>();
  const coupons = useLoad(useCallback(signal => api.get<Coupon[]>('/admin/coupons', signal), [api]));
  const groups = useLoad(useCallback(signal => api.get<Group[]>('/admin/groups', signal), [api]));
  const groupOptions = (groups.data ?? []).map(item => ({ value: item.id, label: item.name }));
  const groupNames = new Map(groupOptions.map(item => [item.value, item.label]));
  const search = keyword.trim().toLocaleLowerCase();
  const displayed = (coupons.data ?? []).filter(coupon =>
    (!search || coupon.name.toLocaleLowerCase().includes(search)) && (!group || coupon.groupId === group),
  );

  async function toggle(coupon: Coupon) {
    setSavingId(coupon.id);
    try {
      await api.write('/admin/coupons/' + coupon.id, 'PUT', writeData({ ...coupon, active: !coupon.active }));
      coupons.reload();
      message.success(coupon.active ? '优惠券已停用' : '优惠券已启用');
    } catch (reason) {
      message.error(errorText(reason));
    } finally {
      setSavingId(undefined);
    }
  }

  const columns: TableColumnsType<Coupon> = [
    { title: '优惠券', dataIndex: 'name', render: name => <strong>{name}</strong> },
    { title: '客户组', dataIndex: 'groupId', render: id => groupNames.get(id) ?? '—' },
    { title: '优惠金额', dataIndex: 'valueCents', align: 'right', render: money },
    { title: '使用门槛', dataIndex: 'minSpendCents', align: 'right', render: cents => cents ? '满 ' + money(cents) : '无门槛' },
    { title: '领取情况', render: (_, coupon) => <span className="number">{coupon.claimedCount} / {coupon.quantity}</span> },
    { title: '有效时间', render: (_, coupon) => <div className="two-line"><time dateTime={coupon.startsAt}>{displayDate(coupon.startsAt)}</time>
      <span>至 {displayDate(coupon.endsAt)}</span></div> },
    { title: '状态', render: (_, coupon) => {
      const state = couponState(coupon);
      return <LabelTag value={state.text} muted={state.muted} />;
    } },
    { title: '操作', width: 126, render: (_, coupon) => <Space size={8}>
      <button type="button" className="text-action" disabled={savingId !== undefined} onClick={() => setEditor(coupon)}>编辑</button>
      <Button type="link" size="small" className="compact-action" loading={savingId === coupon.id}
        disabled={savingId !== undefined && savingId !== coupon.id} onClick={() => toggle(coupon)}>{coupon.active ? '停用' : '启用'}</Button>
    </Space> },
  ];

  return <>
    <ErrorBanner error={coupons.error} retry={coupons.reload} />
    <ErrorBanner error={groups.error} retry={groups.reload} />
    <Panel className="table-panel">
      <div className="list-filters">
        <Input className="filter-search" prefix={<SearchOutlined />} allowClear value={keyword} onChange={event => setKeyword(event.target.value)}
          placeholder="搜索优惠券名称" aria-label="搜索优惠券" />
        <Select className="filter-select" options={groupOptions} allowClear value={group} onChange={setGroup}
          placeholder="全部客户组" aria-label="筛选优惠券客户组" />
        <Button className="list-create" type="primary" icon={<PlusOutlined />} onClick={() => setEditor('new')}>新增优惠券</Button>
      </div>
      <Table rowKey="id" columns={columns} dataSource={displayed} loading={coupons.loading}
        scroll={{ x: 900 }} pagination={tablePagination} locale={{ emptyText: <EmptyState label={search || group ? '没有符合条件的优惠券' : '暂无优惠券'} /> }} />
    </Panel>
    {editor && <CouponEditor api={api} value={editor === 'new' ? undefined : editor} groups={groupOptions}
      onClose={() => setEditor(undefined)} onSave={() => {
        setEditor(undefined);
        coupons.reload();
      }} />}
  </>;
}

function CouponEditor({ api, value, groups, onClose, onSave }: {
  api: Api; value?: Coupon; groups: { value: number; label: string }[]; onClose: () => void; onSave: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<CouponForm>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const until = new Date();
  until.setDate(until.getDate() + 7);
  const initial = value ? {
    ...value, value: value.valueCents / 100, minimum: value.minSpendCents / 100,
    startsAt: localDateTime(value.startsAt), endsAt: localDateTime(value.endsAt),
  } : {
    minimum: 0, quantity: 1, startsAt: localDateTime(new Date()), endsAt: localDateTime(until), active: false,
  };

  async function save(values: CouponForm) {
    setSaving(true);
    setError(undefined);
    try {
      await api.write('/admin/coupons' + (value ? '/' + value.id : ''), value ? 'PUT' : 'POST', writeData({
        ...values,
        name: values.name.trim(),
        valueCents: Math.round(values.value * 100),
        minSpendCents: Math.round(values.minimum * 100),
        startsAt: storeTimestamp(values.startsAt, value?.startsAt),
        endsAt: storeTimestamp(values.endsAt, value?.endsAt),
      }));
      message.success(value ? '优惠券已更新' : '优惠券已创建');
      onSave();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  return <Drawer open title={value ? '编辑优惠券' : '新增优惠券'} onClose={onClose} size={540}
    closable={!saving} mask={{ closable: !saving }} footer={<div className="drawer-actions">
      <Button disabled={saving} onClick={onClose}>取消</Button>
      <Button type="primary" loading={saving} onClick={() => form.submit()}>保存优惠券</Button>
    </div>}>
    <ErrorBanner error={error} />
    <Form form={form} layout="vertical" initialValues={initial} onFinish={save} requiredMark={false}>
      <Form.Item label="优惠券名称" name="name" rules={[{ required: true, whitespace: true, message: '请输入优惠券名称' }]}>
        <Input placeholder="输入优惠券名称" />
      </Form.Item>
      <Form.Item label="适用客户组" name="groupId" rules={[{ required: true, message: '请选择客户组' }]}
        extra={groups.length === 0 ? '请先在客户管理中新增客户组。' : undefined}>
        <Select options={groups} placeholder="选择客户组" />
      </Form.Item>
      <div className="form-grid">
        <Form.Item label="优惠金额（元）" name="value" rules={[{ required: true, message: '请输入优惠金额' }]}>
          <InputNumber min={0.01} step={0.01} precision={2} />
        </Form.Item>
        <Form.Item label="最低商品金额（元）" name="minimum" rules={[{ required: true, message: '请输入最低商品金额' }]}>
          <InputNumber min={0} step={0.01} precision={2} />
        </Form.Item>
      </div>
      <div className="form-grid">
        <Form.Item label="开始时间（北京时间）" name="startsAt" rules={[{ required: true, message: '请选择开始时间' }]}><Input type="datetime-local" /></Form.Item>
        <Form.Item label="结束时间（北京时间）" name="endsAt" dependencies={['startsAt']} rules={[
          { required: true, message: '请选择结束时间' },
          ({ getFieldValue }) => ({ validator: (_, end) => !end || !getFieldValue('startsAt') || end > getFieldValue('startsAt')
            ? Promise.resolve() : Promise.reject(new Error('结束时间须晚于开始时间')) }),
        ]}><Input type="datetime-local" /></Form.Item>
      </div>
      <Form.Item label="发放总量" name="quantity" extra="同一活动每位合资格顾客可领一张。"
        rules={[{ required: true, message: '请输入发放数量' }]}>
        <InputNumber min={value?.claimedCount ?? 0} precision={0} />
      </Form.Item>
      <Form.Item label="启用优惠券" name="active" valuePropName="checked"><Switch /></Form.Item>
    </Form>
  </Drawer>;
}
