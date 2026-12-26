import { ArrowRightOutlined, BarsOutlined, CalendarOutlined, ClockCircleOutlined, DownloadOutlined, InboxOutlined, WalletOutlined } from '@ant-design/icons';
import { App, Button, Input, Segmented, Spin, Table, Tooltip } from 'antd';
import type { TableColumnsType } from 'antd';
import { useCallback, useState } from 'react';
import { chartDays, displayDate, errorText, money, query, recentDays } from './api';
import type { Api, DateRange, DayStats, Order, Reports } from './api';
import { EmptyState, ErrorBanner, Panel, Status, useLoad } from './ui';

const recentColumns: TableColumnsType<Order> = [
  { title: '订单编号', dataIndex: 'orderNumber', render: (number: string, order) =>
    <a className="table-link number" href={'#orders?id=' + order.id}>{number}</a> },
  { title: '顾客', dataIndex: 'customerName', render: (name: string, order) => name || order.address.name },
  { title: '状态', dataIndex: 'status', render: status => <Status status={status} /> },
  { title: '应付金额', dataIndex: 'totalCents', align: 'right', render: (value: number) => <strong className="number">{money(value)}</strong> },
  { title: '下单时间', dataIndex: 'createdAt', responsive: ['xl'], render: displayDate },
];

function chartLimit(value: number) {
  if (value === 0) return 10_000;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  return Math.max(100, Math.ceil(value / magnitude) * magnitude);
}

function Trend({ days }: { days: DayStats[] }) {
  const max = chartLimit(Math.max(0, ...days.map(day => day.totalCents)));
  const labels = [max, max / 2, 0];
  const axisNumber = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });

  if (days.length === 0) return <EmptyState label="该日期范围暂无经营记录" />;

  return <div className="trend" aria-label="每日订单金额趋势">
    <div className="trend-axis" aria-hidden="true">{labels.map(value => <span key={value}>¥{axisNumber.format(value / 100)}</span>)}</div>
    <div className="trend-plot">
      <div className="trend-rules" aria-hidden="true"><i /><i /><i /></div>
      <div className="trend-bars">
        {days.map(day => <Tooltip key={day.date} title={day.date + '　' + money(day.totalCents) + '　' + day.orderCount + ' 单'}>
          <div className="trend-column" tabIndex={0} role="img" aria-label={day.date + '，' + money(day.totalCents) + '，' + day.orderCount + ' 单'}>
            <span className={'trend-bar' + (day.totalCents ? '' : ' trend-zero')}
              style={{ height: day.totalCents ? Math.max(1, day.totalCents / max * 100) + '%' : '1px' }} />
          </div>
        </Tooltip>)}
      </div>
      <div className="trend-dates" aria-hidden="true">
        {days.map((day, index) => index % Math.ceil(days.length / 7) === 0 && <span key={day.date}
          style={{ left: ((index + 0.5) / days.length * 100) + '%' }}>{day.date.slice(5).replace('-', '/')}</span>)}
      </div>
    </div>
  </div>;
}

export default function Overview({ api }: { api: Api }) {
  const { message } = App.useApp();
  const [period, setPeriod] = useState<number | 'custom'>(7);
  const [range, setRange] = useState<DateRange>(() => recentDays(7));
  const [draft, setDraft] = useState(range);
  const [exporting, setExporting] = useState(false);
  const reports = useLoad(useCallback(signal => api.get<Reports>(query('/admin/reports', range), signal), [api, range]));
  const orders = useLoad(useCallback(signal => api.get<Order[]>('/admin/orders', signal), [api]));
  const summary = reports.data?.summary;
  const recent = (orders.data ?? []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const pending = orders.data?.filter(order => order.status === 'pending').length;
  const confirmed = orders.data?.filter(order => order.status === 'confirmed').length;

  function preset(value: number | 'custom') {
    setPeriod(value);
    if (value === 'custom') return;
    const dates = recentDays(value);
    setRange(dates);
    setDraft(dates);
  }

  async function download() {
    setExporting(true);
    try {
      const blob = await api.download(query('/admin/reports.xlsx', range));
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = '经营报表_' + range.from + '_' + range.to + '.xlsx';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      message.error(errorText(reason));
    } finally {
      setExporting(false);
    }
  }

  return <>
    <div className="report-filter">
      <div className="report-dates"><CalendarOutlined /><span>{range.from.replaceAll('-', '.')} <span className="date-divider">至</span> {range.to.replaceAll('-', '.')}</span></div>
      <div className="report-actions">
        <Segmented value={period} options={[
          { label: '近 7 天', value: 7 }, { label: '近 30 天', value: 30 }, { label: '自定义', value: 'custom' },
        ]} onChange={preset} aria-label="经营数据日期范围" />
        <Button icon={<DownloadOutlined />} loading={exporting} onClick={download}>导出报表</Button>
      </div>
    </div>
    {period === 'custom' && <form className="date-form" onSubmit={event => {
      event.preventDefault();
      if (draft.from && draft.to && draft.from <= draft.to) setRange({ ...draft });
    }}>
      <label>开始日期<Input required type="date" value={draft.from} max={draft.to || undefined} onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
      <label>结束日期<Input required type="date" value={draft.to} min={draft.from || undefined} onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
      <Button type="primary" htmlType="submit">应用</Button>
    </form>}
    <ErrorBanner error={reports.error} retry={reports.reload} />
    <div className="panel sales-summary" aria-label="经营指标">
      <div className="sales-metric featured-metric">
        <span><WalletOutlined />订单金额</span>
        <strong>{summary ? money(summary.totalCents) : '—'}</strong>
      </div>
      <div className="sales-metric">
        <span><BarsOutlined />有效订单</span>
        <strong>{summary?.orderCount ?? '—'}{summary && <small>单</small>}</strong>
      </div>
      <a className="sales-metric queue-metric" href="#orders?status=pending">
        <span><ClockCircleOutlined />待确认订单</span>
        <strong>{pending ?? '—'}<ArrowRightOutlined className="queue-arrow" /></strong>
      </a>
      <a className="sales-metric queue-metric" href="#orders?status=confirmed">
        <span><InboxOutlined />待发货订单</span>
        <strong>{confirmed ?? '—'}<ArrowRightOutlined className="queue-arrow" /></strong>
      </a>
    </div>
    <Panel className="sales-panel" title="订单金额走势">
      <Spin spinning={reports.loading}><Trend days={reports.data ? chartDays(reports.data.days, range) : []} /></Spin>
    </Panel>
    <ErrorBanner error={orders.error} retry={orders.reload} />
    <Panel title="最近订单" className="table-panel overview-orders"
      actions={<a className="table-link" href="#orders">全部订单 <ArrowRightOutlined /></a>}>
      <Table rowKey="id" columns={recentColumns} dataSource={recent} loading={orders.loading} pagination={false} size="small"
        scroll={{ x: 490 }} locale={{ emptyText: <EmptyState label="暂无订单" /> }} />
    </Panel>
  </>;
}
