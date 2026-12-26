import { RightOutlined } from '@ant-design/icons';
import { displayDate, money, refundLabels, statusLabels } from './api';
import type { OrderAmounts, OrderAuditEntry, OrderAuditSnapshot, OrderItem, Parcel } from './api';

const actionLabels: Record<string, string> = {
  create: '创建订单', status: '更新订单状态', items: '调整订单商品', package: '更新发货包裹',
  'package.add': '添加包裹', 'package.update': '编辑包裹', 'package.delete': '移除包裹',
};

const amountLabels: Record<keyof OrderAmounts, string> = {
  subtotalCents: '商品小计', discountCents: '优惠', shippingCents: '运费', totalCents: '应付金额',
};

type Change = { key: string; label: string; before?: string; after?: string };

function itemValues(items: OrderItem[] = []) {
  return new Map(items.map(item => [item.skuId, {
    label: item.productName + ' / ' + item.skuName,
    value: '数量 ' + item.quantity + '，单价 ' + money(item.priceCents) + '，小计 ' + money(item.priceCents * item.quantity),
  }]));
}

function parcelValues(packages: Parcel[] = []) {
  return new Map(packages.map(parcel => [parcel.id, {
    label: '包裹 #' + parcel.id,
    value: parcel.carrier + ' ' + parcel.trackingNumber + '\n发出于 ' + displayDate(parcel.shippedAt),
  }]));
}

function difference(
  group: string,
  before: Map<number, { label: string; value: string }>,
  after: Map<number, { label: string; value: string }>,
): Change[] {
  return Array.from(new Set([...before.keys(), ...after.keys()]), id => {
    const old = before.get(id);
    const next = after.get(id);
    return {
      key: group + id,
      label: next?.label ?? old?.label ?? '',
      before: old?.value,
      after: next?.value,
    };
  });
}

function amountSnapshot(snapshot: OrderAuditSnapshot): Partial<OrderAmounts> {
  return {
    ...snapshot,
    subtotalCents: snapshot.subtotalCents ?? snapshot.items?.reduce((sum, item) => sum + item.priceCents * item.quantity, 0),
  };
}

function changesFor({ before, after }: OrderAuditEntry) {
  const previous = amountSnapshot(before);
  const next = amountSnapshot(after);
  const changes: Change[] = [
    ...difference('item-', itemValues(before.items), itemValues(after.items)),
    ...difference('parcel-', parcelValues(before.packages), parcelValues(after.packages)),
    ...Object.entries(amountLabels).map(([key, label]) => {
      const from = previous[key as keyof OrderAmounts];
      const to = next[key as keyof OrderAmounts];
      return { key, label, before: from === undefined ? undefined : money(from), after: to === undefined ? undefined : money(to) };
    }),
    {
      key: 'refund', label: '退款状态',
      before: before.refundStatus && refundLabels[before.refundStatus],
      after: after.refundStatus && refundLabels[after.refundStatus],
    },
    {
      key: 'status', label: '订单状态',
      before: before.status && statusLabels[before.status],
      after: after.status && statusLabels[after.status],
    },
  ];
  return changes.filter(change => change.before !== change.after);
}

export default function OrderAudit({ entries }: { entries: OrderAuditEntry[] }) {
  return <section className="detail-section">
    <h3>操作记录</h3>
    <ul className="audit-list">{entries.map((entry, index) => {
      const changes = changesFor(entry);
      return <li key={entry.id ?? entry.createdAt + index}>
        <details className="audit-entry">
          <summary>
            <RightOutlined className="audit-chevron" aria-hidden="true" />
            <span className="audit-summary-label">
              <strong>{actionLabels[entry.action] ?? entry.action}</strong>
              <span>{entry.actorAccount ? '操作账号 ' + entry.actorAccount : '未记录操作账号'}</span>
            </span>
            <time dateTime={entry.createdAt}>{displayDate(entry.createdAt)}</time>
          </summary>
          {changes.length ? <div className="audit-diff">
            <table aria-label="修改前后差异">
              <thead><tr><th scope="col">变更项</th><th scope="col">修改前</th><th scope="col">修改后</th></tr></thead>
              <tbody>{changes.map(change => <tr key={change.key}>
                <th scope="row">{change.label}</th><td>{change.before ?? '—'}</td><td>{change.after ?? '—'}</td>
              </tr>)}</tbody>
            </table>
          </div> : <p className="audit-empty">这条记录没有可显示的差异。</p>}
        </details>
      </li>;
    })}</ul>
  </section>;
}
