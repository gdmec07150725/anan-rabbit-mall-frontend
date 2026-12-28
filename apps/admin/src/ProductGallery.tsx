import { App, Button, Dropdown, Image, Input, Modal } from 'antd';
import {
  ArrowLeftOutlined, ArrowRightOutlined, DeleteOutlined, LinkOutlined,
  LoadingOutlined, MoreOutlined, PictureOutlined, PlusOutlined, SwapOutlined,
} from '@ant-design/icons';
import { useRef, useState } from 'react';
import { errorText, productImageTypes, uploadProductImage } from './api';
import type { Api } from './api';

const limit = 9;

function imageLink(value: string) {
  const url = value.trim();
  if (/^\/uploads\/[a-z0-9_-]+\.(jpe?g|png|webp)$/i.test(url)) return url;
  try {
    const parsed = new URL(url);
    if (['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password) return parsed.href;
  } catch { /* Show the validation message in the dialog. */ }
  return '';
}

type Props = {
  api: Api;
  images: string[];
  onChange: (images: string[]) => void;
  disabled: boolean;
  onUploading: (busy: boolean) => void;
};

export function ProductGallery({ api, images, onChange, disabled, onUploading }: Props) {
  const { message } = App.useApp();
  const picker = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState('');
  const [linkIndex, setLinkIndex] = useState<number>();
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const full = images.length >= limit;

  function move(from: number, to: number) {
    const next = [...images];
    const [photo] = next.splice(from, 1);
    next.splice(to, 0, photo);
    onChange(next);
  }

  function choose(index: number) {
    const input = picker.current!;
    input.multiple = index === images.length;
    input.dataset.index = String(index);
    input.click();
  }

  async function upload(files: File[], index: number) {
    if (!files.length || disabled) return;
    if (index === images.length && files.length + index > limit) {
      message.warning('还可以添加 ' + (limit - index) + ' 张图片，请重新选择');
      return;
    }
    onUploading(true);
    const next = [...images];
    try {
      for (const [i, file] of files.entries()) {
        setProgress((i + 1) + '/' + files.length);
        try {
          next[index] = await uploadProductImage(api, file);
          index++;
        } catch (reason) {
          message.error(file.name + ' 上传失败，' + errorText(reason));
        }
      }
      onChange(next);
    } finally {
      setProgress('');
      onUploading(false);
    }
  }

  function editLink(index: number) {
    setError('');
    setLink(images[index] ?? '');
    setLinkIndex(index);
  }

  function saveLink() {
    if (linkIndex === undefined || disabled) return;
    const url = imageLink(link);
    if (!url || url.length > 2048) return setError('请填写有效的图片链接');
    if (images.some((item, i) => i !== linkIndex && item === url)) return setError('这张图片已添加');
    const next = [...images];
    next[linkIndex] = url;
    onChange(next);
    setLinkIndex(undefined);
  }

  return <section className="product-gallery" aria-label="商品图片">
    <div className="gallery-heading">
      <strong>商品图片</strong><span>{images.length} / {limit}</span>
      <Button type="link" size="small" aria-label="添加链接" icon={<LinkOutlined />} onClick={() => editLink(images.length)}
        disabled={disabled || full}>添加链接</Button>
    </div>
    <input type="file" ref={picker} hidden accept={productImageTypes} disabled={disabled}
      onChange={({currentTarget: input}) => {
        const files = Array.from(input.files ?? []);
        input.value = '';
        void upload(files, Number(input.dataset.index));
      }} />
    <div className="gallery-strip">
      <Image.PreviewGroup items={images}>
        {images.map((url, index) => <div className="gallery-tile" key={url}>
          <Image width="100%" src={url} alt={'商品图 ' + (index + 1)} />
          <span className="gallery-position">{index === 0 ? '封面' : index + 1}</span>
          <div className="gallery-actions">
            <Button type="text" size="small" icon={<ArrowLeftOutlined />} disabled={disabled || index === 0}
              aria-label={'前移第' + (index + 1) + '张'} onClick={() => move(index, index - 1)} />
            <Button type="text" size="small" icon={<ArrowRightOutlined />} disabled={disabled || index === images.length - 1}
              aria-label={'后移第' + (index + 1) + '张'} onClick={() => move(index, index + 1)} />
            <Dropdown disabled={disabled} trigger={['click']} menu={{ items: [
              { key:'cover', label:'设为封面', icon:<PictureOutlined />, disabled:index === 0, onClick:()=>move(index, 0) },
              { key:'replace', label:'替换图片', icon:<SwapOutlined />, onClick:()=>choose(index) },
              { key:'url', label:'修改链接', icon:<LinkOutlined />, onClick:()=>editLink(index) },
              { key:'remove', label:'移除图片', danger:true, icon:<DeleteOutlined />, onClick:()=>onChange(images.filter((_, i)=>i !== index)) },
            ] }}>
              <Button size="small" type="text" aria-label={'第' + (index + 1) + '张图片操作'} icon={<MoreOutlined />} />
            </Dropdown>
          </div>
        </div>)}
      </Image.PreviewGroup>
      {!full && <button className="gallery-add" type="button" aria-label="上传图片" onClick={() => choose(images.length)} disabled={disabled}>
        {progress ? <LoadingOutlined /> : <PlusOutlined />}{progress || '上传图片'}
      </button>}
    </div>
    <div className="gallery-note" role="status">{progress ? '正在上传 ' + progress : '首图用作封面，支持多选，达到 5 MB 时自动压缩'}</div>
    <Modal title={linkIndex === images.length ? '添加图片链接' : '修改图片链接'}
      open={linkIndex !== undefined} onCancel={() => setLinkIndex(undefined)} onOk={saveLink} okText="确定">
      <Input aria-label="商品图片链接" placeholder="https://" value={link} status={error ? 'error' : undefined}
        onChange={e => {setLink(e.target.value); setError('');}} onPressEnter={e => {e.preventDefault(); saveLink();}} />
      {error && <div role="alert" className="gallery-error">{error}</div>}
    </Modal>
  </section>;
}
