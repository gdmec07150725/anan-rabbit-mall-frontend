import { App, Button, Form, InputNumber, Spin, Tabs } from 'antd';
import { CarOutlined, SaveOutlined } from '@ant-design/icons';
import { useCallback, useEffect, useState } from 'react';
import { errorText, money } from './api';
import type { Api, ShopSettings } from './api';
import { ErrorBanner, Panel, useLoad } from './ui';
import HomeSettings from './HomeSettings';

type SettingsForm = { shippingFee: number; freeShippingThreshold: number };

export default function Settings({ api }: { api: Api }) {
  return <Tabs className="settings-tabs" items={[
    { key: 'shipping', label: '配送设置', children: <ShippingSettings api={api} /> },
    { key: 'home', label: '小程序首页', children: <HomeSettings api={api} /> },
  ]} />;
}

function ShippingSettings({ api }: { api: Api }) {
  const { message } = App.useApp();
  const settings = useLoad(useCallback(signal => api.get<ShopSettings>('/settings', signal), [api]));
  const [form] = Form.useForm<SettingsForm>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const loaded = settings.data;

  useEffect(() => {
    if (loaded) form.setFieldsValue({
      shippingFee: loaded.shippingFeeCents / 100,
      freeShippingThreshold: loaded.freeShippingThresholdCents / 100,
    });
  }, [form, loaded]);

  async function save(values: SettingsForm) {
    setSaving(true);
    setError(undefined);
    try {
      const result = await api.write<ShopSettings>('/admin/settings', 'PUT', {
        shippingFeeCents: Math.round(values.shippingFee * 100),
        freeShippingThresholdCents: Math.round(values.freeShippingThreshold * 100),
      });
      settings.setData(result);
      message.success('运费设置已保存');
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  return <>
    <ErrorBanner error={settings.error} retry={settings.reload} />
    <ErrorBanner error={error} />
    <div className="settings-layout">
      <Panel title="运费规则" detail="按优惠前的商品金额判断是否达到包邮门槛。">
        <Spin spinning={settings.loading}>
          <Form form={form} layout="vertical" className="settings-form" requiredMark={false} disabled={!loaded || saving} onFinish={save}>
            <div className="form-grid">
              <Form.Item label="基础运费（元）" name="shippingFee" rules={[{ required: true, message: '请输入基础运费' }]}>
                <InputNumber min={0} precision={2} step={0.01} />
              </Form.Item>
              <Form.Item label="包邮门槛（元）" name="freeShippingThreshold" rules={[{ required: true, message: '请输入包邮门槛' }]}>
                <InputNumber min={0} precision={2} step={0.01} />
              </Form.Item>
            </div>
            <Button type="primary" icon={<SaveOutlined />} loading={saving} htmlType="submit">保存设置</Button>
          </Form>
        </Spin>
      </Panel>
      <Panel className="settings-current" title="当前配送规则" actions={<CarOutlined />}>
        <dl>
          <div><dt>基础运费</dt><dd>{loaded ? money(loaded.shippingFeeCents) : '—'}</dd></div>
          <div><dt>包邮门槛</dt><dd>{loaded ? money(loaded.freeShippingThresholdCents) : '—'}</dd></div>
        </dl>
      </Panel>
    </div>
  </>;
}
