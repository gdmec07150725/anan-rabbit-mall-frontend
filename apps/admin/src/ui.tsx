import { Alert, Button, Empty, Tag } from 'antd';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { errorText, statusLabels } from './api';
import type { OrderStatus } from './api';

export function Panel({ title, detail, actions, className = '', children }: {
  title?: string; detail?: string; actions?: ReactNode; className?: string; children: ReactNode;
}) {
  return <section className={'panel ' + className}>
    {(title || actions) && <div className="panel-heading">
      <div>{title && <h2>{title}</h2>}{detail && <p>{detail}</p>}</div>
      {actions}
    </div>}
    {children}
  </section>;
}

export function EmptyState({ label, action }: { label: string; action?: ReactNode }) {
  return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={label}>{action}</Empty>;
}

export function Status({ status }: { status: OrderStatus }) {
  return <span className={'order-status status-' + status}><i />{statusLabels[status]}</span>;
}

export function LabelTag({ value, muted = false }: { value: string; muted?: boolean }) {
  return <Tag className={muted ? 'label-tag muted-tag' : 'label-tag'}>{value}</Tag>;
}

export function ErrorBanner({ error, retry }: { error?: string; retry?: () => void }) {
  if (!error) return null;
  return <Alert className="error-banner" showIcon type="error" title={error}
    action={retry && <Button size="small" onClick={retry}>重试</Button>} />;
}

export function useLoad<T>(read: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    read(controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(errorText(reason));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [read, revision]);

  return { data, loading, error, setData, reload: () => setRevision(value => value + 1) };
}

export const tablePagination = {
  pageSize: 10,
  showSizeChanger: false,
  showTotal: (total: number) => '共 ' + total + ' 条',
};

export function Brand() {
  return <div className="brand">
    <span className="brand-mark" aria-hidden="true"><i /><b /></span>
    <div className="brand-name"><strong>安安家的兔毛</strong><span>商家后台</span></div>
  </div>;
}
