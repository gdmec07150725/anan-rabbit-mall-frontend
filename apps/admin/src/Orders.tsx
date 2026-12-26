import { App, AutoComplete, Button, Drawer, Form, Input, Modal, Popconfirm, Select, Space, Table } from 'antd';
import type { TableColumnsType } from 'antd';
import { CopyOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { displayDate, errorText, localDateTime, money, query, refundLabels, statusLabels, storeTimestamp } from './api';
import type { Api, Order, OrderAmounts, OrderItem, OrderStatus, Parcel } from './api';
import { EmptyState, ErrorBanner, Panel, Status, tablePagination, useLoad } from './ui';
import { carrierNames, guessCarrier } from './shippingCarriers';
import OrderAudit from './OrderAudit';

type SearchFilters = { orderNumber?: string; phone?: string; status?: OrderStatus; from?: string; to?: string };
type ParcelForm = Omit<Parcel, 'id'>;
const statusOptions = Object.entries(statusLabels).map(([value, label]) => ({ value, label }));
const allowedStatus = new Set(Object.keys(statusLabels));

export function OrderHistory({ orders }: { orders: Order[] }) {
  const columns: TableColumnsType<Order> = [
    { title: '订单编号', dataIndex: 'orderNumber', render: (number, order) =>
      <a className="table-link number" href={'#orders?id=' + order.id}>{number}</a> },
    { title: '下单时间', dataIndex: 'createdAt', render: displayDate },
    { title: '订单状态', dataIndex: 'status', render: status => <Status status={status} /> },
    { title: '应付金额', dataIndex: 'totalCents', align: 'right', render: money },
  ];
  return <Table rowKey="id" columns={columns} dataSource={orders} pagination={tablePagination} size="small"
    scroll={{ x: 465 }} locale={{ emptyText: <EmptyState label="该顾客暂无订单" /> }} />;
}

export default function Orders({ api, params }: { api: Api; params: URLSearchParams }) {
  const [filters, setFilters] = useState<SearchFilters>({});
  const [drawerId, setDrawerId] = useState<number>();
  const [form] = Form.useForm<SearchFilters>();
  const orders = useLoad(useCallback(signal => api.get<Order[]>(query('/admin/orders', filters), signal), [api, filters]));
  const urlStatus = params.get('status') ?? '';
  const urlId = Number(params.get('id'));

  useEffect(() => {
    form.resetFields();
    if (allowedStatus.has(urlStatus)) {
      const status = urlStatus as OrderStatus;
      form.setFieldValue('status', status);
      setFilters({ status });
    } else {
      setFilters({});
    }
  }, [form, urlStatus]);

  useEffect(() => {
    if (Number.isSafeInteger(urlId) && urlId > 0) setDrawerId(urlId);
  }, [urlId]);

  function closeDrawer() {
    setDrawerId(undefined);
    if (urlId > 0) {
      const suffix = urlStatus ? '?status=' + urlStatus : '';
      window.location.replace('#orders' + suffix);
    }
  }

  function applyFilters(values: SearchFilters) {
    setFilters({ ...values, orderNumber: values.orderNumber?.trim(), phone: values.phone?.trim() });
  }

  const columns: TableColumnsType<Order> = [
    { title: '订单编号', dataIndex: 'orderNumber', render: (number, order) =>
      <button type="button" className="text-action number" onClick={() => setDrawerId(order.id)}>{number}</button> },
    { title: '顾客', render: (_, order) => <div className="two-line"><strong>{order.customerName || order.address.name}</strong>
      <span>{order.customerPhone || order.address.phone || '—'}</span></div> },
    { title: '订单状态', dataIndex: 'status', render: status => <Status status={status} /> },
    { title: '商品数', align: 'right', render: (_, order) => order.items.reduce((total, item) => total + item.quantity, 0) },
    { title: '应付金额', dataIndex: 'totalCents', align: 'right', render: (value: number) => <strong className="number">{money(value)}</strong> },
    { title: '下单时间', dataIndex: 'createdAt', render: displayDate },
    { title: '操作', render: (_, order) => <button type="button" className="text-action" onClick={() => setDrawerId(order.id)}>查看详情</button> },
  ];

  return <>
    <ErrorBanner error={orders.error} retry={orders.reload} />
    <Panel className="table-panel">
      <Form form={form} className="list-filters expanded-filters" onFinish={applyFilters} layout="vertical" requiredMark={false}>
        <Form.Item name="orderNumber" label="订单编号"><Input allowClear placeholder="输入订单编号" /></Form.Item>
        <Form.Item name="phone" label="手机号"><Input allowClear inputMode="tel" placeholder="输入顾客或收货手机号" /></Form.Item>
        <Form.Item name="status" label="订单状态"><Select allowClear options={statusOptions} placeholder="全部状态" /></Form.Item>
        <Form.Item name="from" label="开始日期"><Input type="date" /></Form.Item>
        <Form.Item name="to" label="结束日期" dependencies={['from']} rules={[({ getFieldValue }) => ({
          validator: (_, value) => !value || !getFieldValue('from') || value >= getFieldValue('from')
            ? Promise.resolve() : Promise.reject(new Error('结束日期不能早于开始日期')),
        })]}><Input type="date" /></Form.Item>
        <Space className="filter-actions">
          <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>查询</Button>
          <Button onClick={() => { form.resetFields(); setFilters({}); }}>重置</Button>
        </Space>
      </Form>
      <Table rowKey="id" columns={columns} dataSource={orders.data} loading={orders.loading} pagination={tablePagination}
        scroll={{ x: 790 }} locale={{ emptyText: <EmptyState label="没有符合条件的订单" /> }} />
    </Panel>
    {drawerId && <OrderDrawer key={drawerId} api={api} id={drawerId} onClose={closeDrawer}
      onChange={order => orders.setData(current => filters.status && order.status !== filters.status
        ? current?.filter(item => item.id !== order.id)
        : current?.map(item => item.id === order.id ? order : item))} />}
  </>;
}

const itemColumns: TableColumnsType<OrderItem> = [
  { title: '商品与规格', render: (_, item) => <div className="two-line"><strong>{item.productName}</strong><span>{item.skuName}</span></div> },
  { title: '单价', dataIndex: 'priceCents', align: 'right', render: money },
  { title: '数量', dataIndex: 'quantity', align: 'right' },
  { title: '小计', align: 'right', render: (_, item) => money(item.priceCents * item.quantity) },
];

function OrderTotals({ amounts }: { amounts: OrderAmounts }) {
  return <dl className="order-totals">
    <div><dt>商品小计</dt><dd>{money(amounts.subtotalCents)}</dd></div>
    <div><dt>优惠</dt><dd>{amounts.discountCents > 0 ? '−' : ''}{money(amounts.discountCents)}</dd></div>
    <div><dt>运费</dt><dd>{money(amounts.shippingCents)}</dd></div>
    <div className="grand-total"><dt>应付金额</dt><dd>{money(amounts.totalCents)}</dd></div>
  </dl>;
}

function OrderDrawer({ api, id, onClose, onChange }: { api: Api; id: number; onClose: () => void; onChange: (order: Order) => void }) {
  const { message } = App.useApp();
  const detail = useLoad(useCallback(signal => api.get<Order>('/admin/orders/' + id, signal), [api, id]));
  const [parcelEditor, setParcelEditor] = useState<Parcel | 'new'>();
  const [saving, setSaving] = useState(false);
  const [changeError, setChangeError] = useState<string>();
  const order = detail.data;
  const hasPackages = !!order?.packages.length;
  const canCancel = !!order && !order.wechatPaid && (order.status === 'pending' || order.status === 'confirmed') && !hasPackages;
  const confirmed = order?.status === 'confirmed' && !order.refundStatus;
  const canMaintainPackages = !order?.refundStatus && (confirmed || order?.status === 'shipped');
  const canRefund = confirmed && order.wechatPaid && !hasPackages;
  const address = order?.address;
  const fullAddress = address ? [address.province, address.city, address.district, address.detail].filter(Boolean).join(' ') : '';

  async function copyAddress(button: HTMLElement) {
    if (!address) return;
    const text = [address.name, address.phone, fullAddress].filter(Boolean).join(' ');
    try {
      if (!navigator.clipboard) throw new Error();
      await navigator.clipboard.writeText(text);
    } catch {
      const field = document.createElement('textarea');
      field.value = text;
      field.readOnly = true;
      field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      button.parentElement?.append(field);
      field.select();
      try {
        if (!document.execCommand('copy')) throw new Error();
      } catch {
        message.error('复制失败，请选中收货信息后手动复制');
        return;
      } finally {
        field.remove();
        button.focus();
      }
    }
    message.success('收货信息已复制');
  }

  function update(value: Order) {
    detail.setData(value);
    onChange(value);
  }

  async function mutate(path: string, method: 'PATCH' | 'DELETE' | 'POST' | 'GET', success: string, data?: unknown) {
    setSaving(true);
    setChangeError(undefined);
    try {
      const endpoint = '/admin/orders/' + id + path;
      let updated = method === 'GET' ? await api.get<Order>(endpoint) : await api.write<Order>(endpoint, method, data);
      update(updated);
      if (updated.wechatPaid && updated.status === 'shipped' && path === '/status') {
        updated = await api.write<Order>('/admin/orders/' + id + '/wechat-shipping', 'POST');
        update(updated);
      }
      message.success(path === '/refund' && updated.refundStatus ? refundLabels[updated.refundStatus] : success);
    } catch (reason) {
      setChangeError(errorText(reason));
      if (path === '/refund') detail.reload();
    } finally {
      setSaving(false);
    }
  }

  return <Drawer open title="订单详情" size={710} onClose={onClose} closable={!saving} mask={{ closable: !saving }}
    footer={order && <div className="drawer-actions">
      {canCancel && <Popconfirm title="取消此订单？" description="已取消的订单无法继续确认或发货。" okText="取消订单"
        okButtonProps={{ danger: true }} onConfirm={() => mutate('/status', 'PATCH', '订单已取消', { status: 'cancelled' })}>
        <Button danger disabled={saving}>取消订单</Button>
      </Popconfirm>}
      {(canRefund || order.refundStatus === 'requesting') && <Popconfirm title="确认原路退回全款？"
        description={'退款金额 ' + money(order.totalCents) + '。请核对订单后再申请。'} okText="确认退款"
        okButtonProps={{ danger: true }} onConfirm={() => mutate('/refund', 'POST', '已提交退款申请')}>
        <Button danger disabled={saving}>{order.refundStatus === 'requesting' ? '重试退款申请' : '申请全额退款'}</Button>
      </Popconfirm>}
      {order.refundStatus && order.refundStatus !== 'success' &&
        <Button disabled={saving} onClick={() => mutate('/refund', 'GET', '退款状态已更新')}>查询退款状态</Button>}
      {order.status === 'pending' && <Button type="primary" loading={saving}
        onClick={() => mutate('/status', 'PATCH', '订单已确认', { status: 'confirmed' })}>确认订单</Button>}
      {confirmed && <Popconfirm title="确认整单发货？" description="请核对所有包裹的快递单号。" okText="确认发货"
        onConfirm={() => mutate('/status', 'PATCH', '订单已发货', { status: 'shipped' })}>
        <Button type="primary" disabled={saving || !hasPackages}>确认整单发货</Button>
      </Popconfirm>}
    </div>}>
    <ErrorBanner error={detail.error} retry={detail.reload} />
    <ErrorBanner error={changeError} />
    {detail.loading && <div className="page-loading" role="status">正在读取订单…</div>}
    {order && address && <>
      <div className="detail-summary">
        <div><h2 className="number">{order.orderNumber}</h2><p>下单于 {displayDate(order.createdAt)}</p></div>
        {order.refundStatus ? <span role="status">{refundLabels[order.refundStatus]}</span> : <Status status={order.status} />}
      </div>
      <section className="detail-section order-contacts">
        <div>
          <h3>下单账号</h3>
          <dl className="order-account-fields">
            <dt>账号名称</dt><dd>{order.customerName || '未填写'}</dd>
            <dt>绑定手机号</dt><dd>{order.customerPhone || '未绑定'}</dd>
            <dt>顾客编号</dt><dd>{order.customerId ?? '—'}</dd>
          </dl>
        </div>
        <div className="address-block">
          <div className="detail-section-heading address-heading">
            <h3>收货信息</h3>
            <Button size="small" icon={<CopyOutlined />} onClick={event => void copyAddress(event.currentTarget)}>
              复制收货信息
            </Button>
          </div>
          <div className="address-recipient"><strong>{address.name}</strong><span>{address.phone}</span></div>
          <p>{fullAddress}</p>
        </div>
      </section>
      <section className="detail-section">
        <h3>商品明细</h3>
        <Table size="small" rowKey="skuId" columns={itemColumns} dataSource={order.items} pagination={false} scroll={{ x: 380 }} />
        <OrderTotals amounts={order} />
      </section>
      <section className="detail-section">
        <div className="detail-section-heading"><h3>发货包裹{hasPackages ? '（' + order.packages.length + '）' : ''}</h3>
          {canMaintainPackages && <Button size="small" icon={<PlusOutlined />} disabled={saving} onClick={() => setParcelEditor('new')}>添加包裹</Button>}
        </div>
        {order.wechatPaid && order.status === 'shipped' && <div className="detail-section-heading">
          <span className="subtle-text">{order.wechatShippingSyncedAt ? '已同步至微信' : '待同步至微信'}</span>
          {!order.wechatShippingSyncedAt && <Button size="small" disabled={saving}
            onClick={() => mutate('/wechat-shipping', 'POST', '发货信息已同步至微信')}>同步微信发货</Button>}
        </div>}
        {hasPackages ? <ul className="parcel-list">
          {order.packages.map(parcel => <li key={parcel.id}>
            <div className="two-line parcel-details"><strong>{parcel.carrier} <span className="number">{parcel.trackingNumber}</span></strong><span>{displayDate(parcel.shippedAt)}</span></div>
            {canMaintainPackages && <Space className="parcel-actions" size={12}>
              <button type="button" className="text-action" disabled={saving} onClick={() => setParcelEditor(parcel)}>编辑</button>
              <Popconfirm title="移除此包裹？" okText="移除" okButtonProps={{ danger: true }}
                description={order.status === 'shipped' && order.packages.length === 1 ? '移除最后一个包裹后，订单将回到待发货。' : undefined}
                onConfirm={() => mutate('/packages/' + parcel.id, 'DELETE', '包裹记录已移除')}>
                <Button size="small" type="link" danger className="compact-action" disabled={saving}>移除</Button>
              </Popconfirm>
            </Space>}
          </li>)}
        </ul> : <p className="subtle-text">{confirmed ? '添加包裹后，可确认整单发货。' : '暂无发货包裹'}</p>}
      </section>
      {!!order.audit?.length && <OrderAudit entries={order.audit} />}
    </>}
    {order && parcelEditor && <ParcelEditor api={api} id={order.id} value={parcelEditor === 'new' ? undefined : parcelEditor}
      onClose={() => setParcelEditor(undefined)} onSave={value => {
        update(value);
        setParcelEditor(undefined);
      }} />}
  </Drawer>;
}

function ParcelEditor({ api, id, value, onClose, onSave }: {
  api: Api; id: number; value?: Parcel; onClose: () => void; onSave: (order: Order) => void;
}) {
  const [form] = Form.useForm<ParcelForm>();
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const manualCarrier = useRef(Boolean(value?.carrier));
  const trackingNumber = Form.useWatch('trackingNumber', form) ?? value?.trackingNumber ?? '';
  const carrier = Form.useWatch('carrier', form) ?? value?.carrier ?? '';
  const guess = guessCarrier(trackingNumber);
  const options = [
    ...(guess ? [guess.name] : []),
    ...carrierNames.filter(name => name !== guess?.name),
  ].map(name => ({ value: name }));
  const guidance = guess
    ? (guess.autoFill && carrier === guess.name ? '按单号识别为 ' : '建议核对是否为 ') + guess.name
    : !carrier.trim() && trackingNumber.trim().length >= 8 ? '未识别，请选择或输入快递公司。' : undefined;

  function updateCarrier(changed: Partial<ParcelForm>) {
    if (changed.carrier !== undefined) {
      manualCarrier.current = Boolean(changed.carrier.trim());
    }
    if (changed.trackingNumber !== undefined && !manualCarrier.current) {
      const identified = guessCarrier(changed.trackingNumber);
      form.setFieldValue('carrier', identified?.autoFill ? identified.name : '');
    }
  }

  async function save(values: ParcelForm) {
    setSaving(true);
    setError(undefined);
    try {
      const updated = await api.write<Order>('/admin/orders/' + id + '/packages' + (value ? '/' + value.id : ''), value ? 'PUT' : 'POST', {
        carrier: values.carrier.trim(), trackingNumber: values.trackingNumber.trim(), shippedAt: storeTimestamp(values.shippedAt, value?.shippedAt),
      });
      message.success(value ? '包裹已更新' : '包裹已添加');
      onSave(updated);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  return <Modal open title={value ? '编辑包裹' : '添加包裹'} onCancel={onClose} onOk={() => form.submit()}
    okText="保存包裹" confirmLoading={saving} closable={!saving} mask={{ closable: !saving }} cancelButtonProps={{ disabled: saving }}>
    <ErrorBanner error={error} />
    <Form form={form} layout="vertical" className="modal-form" onFinish={save} onValuesChange={updateCarrier}
      requiredMark={false} disabled={saving}
      initialValues={{ ...value, shippedAt: localDateTime(value?.shippedAt ?? new Date()) }}>
      <Form.Item label="快递单号" name="trackingNumber"
        rules={[{ required: true, whitespace: true, message: '请输入快递单号' }]}
        extra={guidance && <span role="status">{guidance}</span>}>
        <Input placeholder="输入或粘贴快递单号" autoComplete="off" />
      </Form.Item>
      <Form.Item label="快递公司" name="carrier" getValueFromEvent={(name?: string) => name ?? ''}
        rules={[{ required: true, whitespace: true, message: '请选择或输入快递公司' }]}>
        <AutoComplete allowClear options={options} placeholder="选择常用快递或手动输入"
          showSearch={{ filterOption: (query, option) => {
            const keyword = query.trim().toUpperCase();
            const name = String(option?.value ?? '').toUpperCase();
            return carrierNames.some(company => company.toUpperCase() === keyword) || name.includes(keyword);
          } }} />
      </Form.Item>
      <Form.Item label="发出时间（北京时间）" name="shippedAt" rules={[{ required: true, message: '请选择发出时间' }]}>
        <Input type="datetime-local" />
      </Form.Item>
    </Form>
  </Modal>;
}
