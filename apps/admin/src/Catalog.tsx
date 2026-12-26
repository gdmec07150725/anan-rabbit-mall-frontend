import { App, Button, Drawer, Form, Image, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tabs, Upload } from 'antd';
import type { TableColumnsType } from 'antd';
import { EditOutlined, MinusCircleOutlined, PictureOutlined, PlusOutlined, SearchOutlined, UploadOutlined } from '@ant-design/icons';
import { lazy, Suspense, useCallback, useState } from 'react';
import { errorText, money, productImageTypes, uploadProductImage } from './api';
import type { Api, Category, Product } from './api';
import { EmptyState, ErrorBanner, LabelTag, Panel, tablePagination, useLoad } from './ui';

const ProductDescription = lazy(() => import('./ProductDescription').then(module => ({ default: module.ProductDescription })));

type CatalogTab = 'products' | 'categories';
type ProductForm = Omit<Product, 'id' | 'frozen' | 'skus' | 'descriptionHtml' | 'description'> & {
  skus: { id?: number; name: string; price?: number }[];
};
type SaleFilter = 'on-sale' | 'unpublished' | 'frozen';
type CategoryForm = Omit<Category, 'id'>;

export default function Catalog({ api }: { api: Api }) {
  const { message } = App.useApp();
  const products = useLoad(useCallback(signal => api.get<Product[]>('/admin/products', signal), [api]));
  const categories = useLoad(useCallback(signal => api.get<Category[]>('/categories', signal), [api]));
  const [tab, setTab] = useState<CatalogTab>('products');
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState<number>();
  const [status, setStatus] = useState<SaleFilter>();
  const [productEditor, setProductEditor] = useState<Product | 'new'>();
  const [categoryEditor, setCategoryEditor] = useState<Category | 'new'>();
  const [savingAvailability, setSavingAvailability] = useState<number>();
  const categoryOptions = (categories.data ?? []).map(item => ({ value: item.id, label: item.name }));
  const categoryNames = new Map(categoryOptions.map(item => [item.value, item.label]));
  const search = keyword.trim().toLocaleLowerCase();
  const filteredProducts = (products.data ?? []).filter(product =>
    (!search || product.name.toLocaleLowerCase().includes(search) || product.skus.some(sku => sku.name.toLocaleLowerCase().includes(search))) &&
    (!category || product.categoryId === category) &&
    (!status || (status === 'frozen' && product.frozen) || (status === 'unpublished' && !product.published) ||
      (status === 'on-sale' && product.published && !product.frozen)),
  );

  async function changeAvailability(product: Product) {
    setSavingAvailability(product.id);
    try {
      const result = await api.write<Pick<Product, 'id' | 'frozen'>>(
        '/admin/products/' + product.id + '/availability', 'PATCH', { frozen: !product.frozen },
      );
      products.setData(current => current?.map(item => item.id === result.id ? { ...item, frozen: result.frozen } : item));
      message.success(result.frozen ? '商品已冻结' : '已解除商品冻结');
    } catch (reason) {
      message.error(errorText(reason));
    } finally {
      setSavingAvailability(undefined);
    }
  }

  async function deleteCategory(item: Category) {
    try {
      await api.write('/admin/categories/' + item.id, 'DELETE');
      if (category === item.id) setCategory(undefined);
      categories.reload();
      message.success('分类已删除');
    } catch (reason) {
      message.error(errorText(reason));
    }
  }

  const productColumns: TableColumnsType<Product> = [
    { title: '商品', width: 250, render: (_, item) => <div className="product-cell">
      {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <span className="product-placeholder"><PictureOutlined /></span>}
      <div><strong>{item.name}</strong><span>{item.description || '—'}</span></div>
    </div> },
    { title: '分类', dataIndex: 'categoryId', width: 112, render: id => categoryNames.get(id) || '—' },
    { title: '规格与售价', width: 190, render: (_, item) => <div className="sku-lines">
      {item.skus.map(sku => <div key={sku.id}><span>{sku.name}</span><strong className="number">{money(sku.priceCents)}</strong></div>)}
    </div> },
    { title: '销售状态', width: 116, render: (_, item) => <Space size={4} wrap>
      {item.published ? <LabelTag value="已上架" /> : <LabelTag value="未上架" muted />}
      {item.frozen && <span className="order-status status-pending"><i />已冻结</span>}
    </Space> },
    { title: '陈列', width: 130, render: (_, item) => <div className="display-order">
      <span>首页 {item.homeOrder} · 分类 {item.categoryOrder}</span>
      {item.recommended && <LabelTag value="首页推荐" />}
    </div> },
    { title: '操作', width: 150, render: (_, item) => <Space size={12} wrap>
      <button className="text-action" type="button" onClick={() => setProductEditor(item)}>编辑</button>
      <Button className="compact-action" type="link" danger={!item.frozen} size="small"
        disabled={savingAvailability !== undefined && savingAvailability !== item.id} loading={savingAvailability === item.id}
        onClick={() => changeAvailability(item)}>{item.frozen ? '解除冻结' : '冻结商品'}</Button>
    </Space> },
  ];

  const categoryColumns: TableColumnsType<Category> = [
    { title: '分类名称', dataIndex: 'name', render: name => <strong>{name}</strong> },
    { title: '展示顺序', dataIndex: 'sortOrder' },
    { title: '商品数', render: (_, item) => products.data?.filter(product => product.categoryId === item.id).length ?? '—' },
    { title: '操作', width: 145, render: (_, item) => <Space size={14}>
      <button className="text-action" type="button" onClick={() => setCategoryEditor(item)}>编辑</button>
      <Popconfirm title="删除这个分类？" description="分类中没有商品时可以删除。"
        okText="删除" okButtonProps={{ danger: true }} onConfirm={() => deleteCategory(item)}>
        <Button type="link" size="small" danger className="compact-action">删除</Button>
      </Popconfirm>
    </Space> },
  ];

  return <>
    <ErrorBanner error={products.error} retry={products.reload} />
    <ErrorBanner error={categories.error} retry={categories.reload} />
    <Panel className="table-panel">
      <Tabs className="section-tabs" activeKey={tab} items={[{ key: 'products', label: '商品列表' }, { key: 'categories', label: '商品分类' }]}
        onChange={value => setTab(value as CatalogTab)}
        tabBarExtraContent={<Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => tab === 'products'
          ? setProductEditor('new') : setCategoryEditor('new')}>{tab === 'products' ? '新增商品' : '新增分类'}</Button>} />
      {tab === 'products' ? <>
        <div className="list-filters">
          <Input className="filter-search" prefix={<SearchOutlined />} value={keyword} onChange={event => setKeyword(event.target.value)}
            allowClear aria-label="搜索商品" placeholder="搜索商品或规格" />
          <Select className="filter-select" allowClear options={categoryOptions} value={category} onChange={setCategory}
            placeholder="全部分类" aria-label="筛选商品分类" />
          <Select className="filter-select" allowClear value={status} onChange={setStatus} placeholder="全部状态" aria-label="筛选销售状态"
            options={[{ value: 'on-sale', label: '在售' }, { value: 'unpublished', label: '未上架' }, { value: 'frozen', label: '已冻结' }]} />
        </div>
        <Table rowKey="id" columns={productColumns} dataSource={filteredProducts} loading={products.loading}
          scroll={{ x: 948 }} pagination={tablePagination}
          locale={{ emptyText: <EmptyState label={search || category || status ? '没有符合筛选条件的商品' : '暂无商品'} /> }} />
      </> : <Table rowKey="id" columns={categoryColumns} dataSource={categories.data} loading={categories.loading}
        scroll={{ x: 480 }} pagination={tablePagination} locale={{ emptyText: <EmptyState label="暂无商品分类" /> }} />}
    </Panel>
    {productEditor && <ProductEditor api={api} value={productEditor === 'new' ? undefined : productEditor}
      categories={categoryOptions} onClose={() => setProductEditor(undefined)} onSave={() => {
        setProductEditor(undefined);
        products.reload();
      }} />}
    {categoryEditor && <CategoryEditor api={api} value={categoryEditor === 'new' ? undefined : categoryEditor}
      onClose={() => setCategoryEditor(undefined)} onSave={() => {
        setCategoryEditor(undefined);
        categories.reload();
      }} />}
  </>;
}

function ProductEditor({ api, value, categories, onClose, onSave }: {
  api: Api; value?: Product; categories: { value: number; label: string }[]; onClose: () => void; onSave: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<ProductForm>();
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'cover' | 'detail'>();
  const initialHtml = value?.descriptionHtml ?? '';
  const [descriptionHtml, setDescriptionHtml] = useState(initialHtml);
  const uploading = uploadingTarget !== undefined;
  const [error, setError] = useState<string>();
  const imageUrl = Form.useWatch('imageUrl', form);
  const initial = value ? {
    ...value, skus: value.skus.map(sku => ({ id: sku.id, name: sku.name, price: sku.priceCents / 100 })),
  } : {
    imageUrl: '', categoryId: categories[0]?.value, published: false,
    homeOrder: 0, categoryOrder: 0, recommended: false, skus: [{ name: '' }],
  };

  async function upload(file: File, target: 'cover' | 'detail') {
    if (uploading) return;
    setUploadingTarget(target);
    setError(undefined);
    try {
      const url = await uploadProductImage(api, file);
      if (target === 'cover') form.setFieldValue('imageUrl', url);
      message.success('图片已上传');
      return url;
    } catch (reason) {
      message.error(errorText(reason));
    } finally {
      setUploadingTarget(undefined);
    }
  }

  async function save(values: ProductForm) {
    if (uploading || saving) return;
    setSaving(true);
    setError(undefined);
    try {
      await api.write('/admin/products' + (value ? '/' + value.id : ''), value ? 'PUT' : 'POST', {
        ...values,
        name: values.name.trim(),
        descriptionHtml,
        imageUrl: values.imageUrl?.trim() || '',
        skus: values.skus.map(sku => ({ id: sku.id, name: sku.name.trim(), priceCents: Math.round(Number(sku.price) * 100) })),
      });
      message.success(value ? '商品已更新' : '商品已创建');
      onSave();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  return <Drawer open onClose={onClose} size={624} title={value ? '编辑商品' : '新增商品'}
    closable={!saving && !uploading} mask={{ closable: !saving && !uploading }}
    footer={<div className="drawer-actions">
      <Button onClick={onClose} disabled={saving || uploading}>取消</Button>
      <Button type="primary" loading={saving} disabled={uploading} onClick={() => form.submit()}>保存商品</Button>
    </div>}>
    <ErrorBanner error={error} />
    <Form form={form} layout="vertical" initialValues={initial} onFinish={save} requiredMark={false}>
      <div className="form-grid">
        <Form.Item label="商品名称" name="name" rules={[{ required: true, whitespace: true, message: '请输入商品名称' }]}>
          <Input placeholder="输入商品名称" />
        </Form.Item>
        <Form.Item label="商品分类" name="categoryId" rules={[{ required: true, message: '请选择商品分类' }]}
          extra={categories.length === 0 ? '请先在商品分类中新增分类。' : undefined}>
          <Select options={categories} placeholder="选择分类" />
        </Form.Item>
      </div>
      <div className="image-editor">
        {imageUrl ? <Image width={84} height={84} src={imageUrl} alt="商品图片预览" />
          : <span className="image-preview-placeholder"><PictureOutlined /></span>}
        <div>
          <Form.Item label="商品图片链接" name="imageUrl"><Input placeholder="上传图片或粘贴图片链接" /></Form.Item>
          <Upload accept={productImageTypes} disabled={uploading || saving} showUploadList={false} beforeUpload={file => {
            void upload(file, 'cover');
            return Upload.LIST_IGNORE;
          }}>
            <Button size="small" icon={<UploadOutlined />} disabled={uploading || saving} loading={uploadingTarget === 'cover'}>上传主图</Button>
          </Upload>
        </div>
      </div>
      <Suspense fallback={<div className="page-loading" role="status">正在加载商品详情编辑器…</div>}>
        <ProductDescription initialHtml={initialHtml} onChange={setDescriptionHtml} disabled={uploading || saving}
          uploading={uploadingTarget === 'detail'} uploadImage={file => upload(file, 'detail')} />
      </Suspense>
      <div className="form-section">
        <h3>规格与售价</h3>
        <Form.List name="skus">
          {(fields, { add, remove }) => <>
            <div className="sku-editor-labels"><span>规格名称</span><span>售价（元）</span></div>
            {fields.map(field => <div className="sku-editor-row" key={field.key}>
              <Form.Item name={[field.name, 'id']} hidden><Input /></Form.Item>
              <Form.Item name={[field.name, 'name']} rules={[{ required: true, whitespace: true, message: '请输入规格名称' }]}>
                <Input placeholder="规格名称" aria-label="规格名称" />
              </Form.Item>
              <Form.Item name={[field.name, 'price']} rules={[{ required: true, message: '请输入售价' }]}>
                <InputNumber min={0} step={0.01} precision={2} placeholder="0.00" aria-label="售价（元）" />
              </Form.Item>
              <Button type="text" danger icon={<MinusCircleOutlined />} aria-label="移除此规格" disabled={fields.length <= 1} onClick={() => remove(field.name)} />
            </div>)}
            <Button type="dashed" block icon={<PlusOutlined />} onClick={() => add({ name: '' })}>添加规格</Button>
          </>}
        </Form.List>
      </div>
      <div className="form-section">
        <h3>商品陈列</h3>
        <div className="form-grid">
          <Form.Item label="首页排序" name="homeOrder" rules={[{ required: true }]}><InputNumber precision={0} /></Form.Item>
          <Form.Item label="分类页排序" name="categoryOrder" rules={[{ required: true }]}><InputNumber precision={0} /></Form.Item>
        </div>
        <div className="form-grid">
          <Form.Item label="上架销售" name="published" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item label="首页推荐" name="recommended" valuePropName="checked"><Switch /></Form.Item>
        </div>
      </div>
    </Form>
  </Drawer>;
}

function CategoryEditor({ api, value, onClose, onSave }: { api: Api; value?: Category; onClose: () => void; onSave: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<CategoryForm>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  async function save(values: CategoryForm) {
    setSaving(true);
    setError(undefined);
    try {
      await api.write('/admin/categories' + (value ? '/' + value.id : ''), value ? 'PUT' : 'POST', {
        ...values, name: values.name.trim(),
      });
      message.success(value ? '分类已更新' : '分类已创建');
      onSave();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  return <Modal open onCancel={onClose} onOk={() => form.submit()} title={value ? '编辑分类' : '新增分类'}
    okText="保存分类" confirmLoading={saving} closable={!saving} mask={{ closable: !saving }} cancelButtonProps={{ disabled: saving }}>
    <ErrorBanner error={error} />
    <Form form={form} layout="vertical" className="modal-form" onFinish={save} initialValues={value ?? { sortOrder: 0 }} requiredMark={false}>
      <Form.Item label="分类名称" name="name" rules={[{ required: true, whitespace: true, message: '请输入分类名称' }]}>
        <Input prefix={<EditOutlined />} placeholder="输入分类名称" />
      </Form.Item>
      <Form.Item label="展示顺序" name="sortOrder" rules={[{ required: true, message: '请输入展示顺序' }]}>
        <InputNumber precision={0} />
      </Form.Item>
    </Form>
  </Modal>;
}
