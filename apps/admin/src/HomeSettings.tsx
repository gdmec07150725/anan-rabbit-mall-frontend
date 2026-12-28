import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, LeftOutlined, MobileOutlined, PictureOutlined, PlusOutlined, RightOutlined, SaveOutlined, UploadOutlined } from '@ant-design/icons';
import { App, Button, Form, Input, Select, Spin, Switch, Upload } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { errorText, productImageTypes, uploadProductImage } from './api';
import type { Api, HomeBanner, HomePromotion, HomeSettingsData, Product } from './api';
import { EmptyState, ErrorBanner, Panel, useLoad } from './ui';

type HomeForm = Pick<HomeSettingsData, 'promotion' | 'banners'>;
const maximumBanners = 8;
const newBanner: HomeBanner = { imageUrl: '', alt: '', enabled: true, productId: null };
const defaultHero = new URL('../../miniprogram/miniprogram/assets/hero.jpg', import.meta.url).href;

function BannerPhoto({ id, value, index, busy, uploading, onUpload }: {
  id?: string;
  value?: string;
  index: number;
  busy: boolean;
  uploading: boolean;
  onUpload: (file: File) => void;
}) {
  return <div className={'home-banner-media' + (value ? '' : ' home-banner-media-empty')}>
    {value && <img src={value} alt="" />}
    <span className="home-banner-position" aria-hidden="true">{index + 1}</span>
    <Upload accept={productImageTypes} disabled={busy} showUploadList={false} beforeUpload={file => {
      onUpload(file);
      return Upload.LIST_IGNORE;
    }}>
      <Button id={id} size="small" disabled={busy} loading={uploading} aria-label={'上传轮播图片 ' + (index + 1)}
        icon={value ? <PictureOutlined /> : <UploadOutlined />}>
        {value ? '更换图片' : '上传图片'}
      </Button>
    </Upload>
  </div>;
}

function HomePreview({ banners, promotion, data, products }: HomeForm & {
  data: HomeSettingsData;
  products?: Pick<Product, 'id' | 'name'>[];
}) {
  const [position, setPosition] = useState(0);
  const visible = banners.filter(banner => banner.enabled && banner.imageUrl &&
    (banner.productId == null || !products || products.some(product => product.id === banner.productId)));
  const index = Math.min(position, Math.max(0, visible.length - 1));
  const slide = visible[index];
  const target = products?.find(product => product.id === slide?.productId);
  const subtitle = promotion.subtitleMode === 'custom' ? promotion.subtitle : promotion.subtitleMode === 'shipping'
    ? data.shippingFeeCents > 0 && data.freeShippingThresholdCents > 0
      ? '商品满 ¥' + (data.freeShippingThresholdCents / 100).toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + ' 包邮'
      : '商品包邮'
    : '';
  const showPromotion = promotion.enabled && (promotion.title?.trim() || subtitle?.trim() || promotion.buttonLabel?.trim());

  return <aside className="home-preview" aria-label="小程序首页预览">
    <Panel className="home-settings-panel" title="首页预览" detail="随编辑更新，保存后在小程序生效。"
      actions={<MobileOutlined className="home-preview-icon" />}>
      <div className="home-preview-body">
        <div className="home-preview-screen">
          <div className="home-preview-nav">安安家的兔毛</div>
          <div className="home-preview-hero">
            <div className="home-preview-slide">
              <img src={slide?.imageUrl ?? defaultHero} alt={slide ? slide.alt : '在干草旁休息的兔兔'} />
              {visible.length > 1 && <div className="home-preview-dots" aria-hidden="true">
                {visible.map((_, offset) => <i className={offset === index ? 'active' : ''} key={offset} />)}
              </div>}
            </div>
            {showPromotion && <div className="home-promotion-card">
              {promotion.title && <strong>{promotion.title}</strong>}
              {(subtitle || promotion.buttonLabel) && <div>
                {subtitle && <span>{subtitle}</span>}
                {promotion.buttonLabel && <b>{promotion.buttonLabel}</b>}
              </div>}
            </div>}
          </div>
        </div>
        <div className="home-preview-controls">
          <span className="home-preview-target">{slide ? (target ? '跳转至 ' + target.name : '仅展示图片') : '默认首页图'}</span>
          {visible.length > 1 && <div className="home-preview-pagination">
            <Button size="small" aria-label="预览上一张" icon={<LeftOutlined />} disabled={index === 0}
              onClick={() => setPosition(index - 1)} />
            <span className="number" aria-live="polite">{index + 1} / {visible.length}</span>
            <Button size="small" aria-label="预览下一张" icon={<RightOutlined />} disabled={index === visible.length - 1}
              onClick={() => setPosition(index + 1)} />
          </div>}
        </div>
      </div>
    </Panel>
  </aside>;
}

export default function HomeSettings({ api }: { api: Api }) {
  const { message } = App.useApp();
  const content = useLoad(useCallback(signal => api.get<HomeSettingsData>('/admin/home-content', signal), [api]));
  const products = useLoad(useCallback(signal => api.get<Pick<Product, 'id' | 'name'>[]>('/products', signal), [api]));
  const [form] = Form.useForm<HomeForm>();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<number>();
  const uploadPending = useRef(false);
  const [error, setError] = useState<string>();
  const loaded = content.data;
  const promotion = Form.useWatch('promotion', form);
  const banners = Form.useWatch('banners', form);
  const productOptions = (products.data || []).map(item => ({ value: item.id, label: item.name }));
  const destinationOptions = (selected: number | null | undefined) => selected && !productOptions.some(option => option.value === selected)
    ? [...productOptions, { value: selected, label: products.data ? '商品 #' + selected + '（已下架）' : '商品 #' + selected, disabled: true }]
    : productOptions;

  useEffect(() => {
    if (loaded) form.setFieldsValue({ promotion: loaded.promotion, banners: loaded.banners });
  }, [loaded, form]);

  async function upload(file: File, index: number) {
    if (uploadPending.current) return;
    uploadPending.current = true;
    setUploading(index);
    try {
      form.setFieldValue(['banners', index, 'imageUrl'], await uploadProductImage(api, file));
    } catch (reason) {
      message.error(errorText(reason));
    } finally {
      uploadPending.current = false;
      setUploading(undefined);
    }
  }

  async function save(values: HomeForm) {
    if (!loaded || uploadPending.current || saving) return;
    setSaving(true);
    setError(undefined);
    try {
      const result = await api.write<HomeSettingsData>('/admin/home-content', 'PUT', {
        revision: loaded.revision,
        promotion: { ...values.promotion, productId: values.promotion.productId ?? null, subtitle: form.getFieldValue(['promotion', 'subtitle']) ?? '' },
        banners: (values.banners ?? []).map(banner => ({ ...banner, productId: banner.productId ?? null, alt: banner.alt ?? '' })),
      });
      content.setData(result);
      message.success('首页内容已保存');
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  const busy = saving || uploading !== undefined;
  return <>
    <ErrorBanner error={content.error} retry={content.reload} />
    <ErrorBanner error={products.error} retry={products.reload} />
    <Spin spinning={content.loading && !loaded}>
      <Form form={form} layout="vertical" requiredMark={false} className="home-settings-form" disabled={!loaded || busy} scrollToFirstError onFinish={save}>
        {loaded && <>
          <div className="home-settings-editor">
            <Form.List name="banners">
              {(fields, { add, move, remove }) => <Panel className="home-settings-panel" title="轮播图片"
                detail="建议使用 3:2 图片，大于等于 5 MB 时自动压缩。"
                actions={<Button icon={<PlusOutlined />} disabled={busy || fields.length >= maximumBanners}
                  onClick={() => add({ ...newBanner })}>添加轮播图</Button>}>
                {fields.length === 0
                  ? <div className="home-banner-empty"><EmptyState label="当前显示默认首页图" /></div>
                  : <div className="home-banner-list">
                    {fields.map(({ key, name }) => <article className="home-banner-row" key={key} aria-label={'第 ' + (name + 1) + ' 张轮播图'}>
                      <Form.Item className="home-banner-image-field" name={[name, 'imageUrl']}
                        rules={[{ required: true, message: '请上传轮播图片' }]}>
                        <BannerPhoto index={name} busy={busy} uploading={uploading === name}
                          onUpload={file => { void upload(file, name); }} />
                      </Form.Item>
                      <div className="home-banner-fields">
                        <Form.Item name={[name, 'productId']} label="跳转商品">
                          <Select optionFilterProp="label" showSearch allowClear loading={products.loading}
                            options={destinationOptions(banners?.[name]?.productId)} placeholder="仅展示图片" />
                        </Form.Item>
                        <Form.Item name={[name, 'alt']} label="图片说明">
                          <Input maxLength={60} placeholder="选填，供读屏使用" />
                        </Form.Item>
                      </div>
                      <div className="home-banner-actions">
                        <div className="home-banner-visibility">
                          <span aria-hidden="true">展示</span>
                          <Form.Item name={[name, 'enabled']} valuePropName="checked">
                            <Switch size="small" aria-label={'展示第 ' + (name + 1) + ' 张轮播图'} />
                          </Form.Item>
                        </div>
                        <div className="home-banner-order">
                          <Button size="small" disabled={busy || name === 0} icon={<ArrowUpOutlined />}
                            aria-label={'上移第 ' + (name + 1) + ' 张轮播图'} title="上移" onClick={() => move(name, name - 1)} />
                          <Button size="small" disabled={busy || name === fields.length - 1} icon={<ArrowDownOutlined />}
                            aria-label={'下移第 ' + (name + 1) + ' 张轮播图'} title="下移" onClick={() => move(name, name + 1)} />
                          <Button size="small" type="text" className="home-banner-delete" icon={<DeleteOutlined />}
                            aria-label={'删除第 ' + (name + 1) + ' 张轮播图'} title="删除" onClick={() => remove(name)} />
                        </div>
                      </div>
                    </article>)}
                  </div>}
              </Panel>}
            </Form.List>

            <Panel className="home-settings-panel" title="首页宣传栏" actions={
              <Form.Item className="home-promotion-toggle" name={['promotion', 'enabled']} valuePropName="checked">
                <Switch aria-label="显示首页宣传栏" />
              </Form.Item>
            }>
              <div className="home-promotion-fields">
                <Form.Item name={['promotion', 'title']} label="宣传栏标题" rules={[{
                  validator: (_, value: string | undefined) => (value?.trim().split('\n').length ?? 0) <= 2
                    ? Promise.resolve() : Promise.reject(new Error('宣传栏标题最多两行')),
                }]}>
                  <Input.TextArea maxLength={30} autoSize={{ minRows: 2, maxRows: 2 }} placeholder="可输入两行" />
                </Form.Item>
                <Form.Item name={['promotion', 'subtitleMode']} label="说明类型">
                  <Select options={[
                    { value: 'shipping', label: '自动显示包邮信息' },
                    { value: 'custom', label: '自定义说明' },
                    { value: 'hidden', label: '隐藏说明' },
                  ]} />
                </Form.Item>
                {promotion?.subtitleMode === 'custom' && <Form.Item name={['promotion', 'subtitle']} label="宣传栏说明"
                  rules={[{ required: true, whitespace: true, message: '请输入宣传栏说明' }]}>
                  <Input maxLength={28} />
                </Form.Item>}
                <Form.Item name={['promotion', 'buttonLabel']} label="按钮文字">
                  <Input maxLength={10} placeholder="留空则隐藏按钮" />
                </Form.Item>
                <Form.Item name={['promotion', 'productId']} label="按钮跳转商品">
                  <Select optionFilterProp="label" showSearch allowClear loading={products.loading}
                    options={destinationOptions(promotion?.productId)} placeholder="浏览全部商品" />
                </Form.Item>
              </div>
            </Panel>
            <div className="home-settings-footer">
              <ErrorBanner error={error} />
              <Button type="primary" icon={<SaveOutlined />} htmlType="submit" loading={saving} disabled={busy}>保存首页内容</Button>
            </div>
          </div>
          <HomePreview banners={banners ?? loaded.banners} promotion={promotion ?? loaded.promotion} data={loaded} products={products.data} />
        </>}
      </Form>
    </Spin>
  </>;
}
