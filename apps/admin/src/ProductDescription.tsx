import {
  BoldOutlined, ItalicOutlined, OrderedListOutlined, PictureOutlined, RedoOutlined,
  StrikethroughOutlined, UnderlineOutlined, UndoOutlined, UnorderedListOutlined,
} from '@ant-design/icons';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Button, Upload } from 'antd';
import type { ReactNode } from 'react';
import { useEffect } from 'react';

import { productImageTypes } from './api';

const uploadedImage = /^\/uploads\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i;
const UploadedImage = Image.extend({
  parseHTML() {
    return [{
      tag: 'img[src]',
      getAttrs: element => (
        element instanceof HTMLElement && uploadedImage.test(element.getAttribute('src') || '') ? null : false
      ),
    }];
  },
});

const extensions = [
  StarterKit.configure({ heading: { levels: [2, 3] }, link: false, code: false, codeBlock: false, horizontalRule: false }),
  UploadedImage,
  Placeholder.configure({ placeholder: '输入商品卖点、规格说明或使用方法，可在任意位置插入图片。' }),
];

type Props = {
  initialHtml: string;
  onChange: (html: string) => void;
  disabled: boolean;
  uploading: boolean;
  uploadImage: (file: File) => Promise<string | undefined>;
};

export function ProductDescription({ initialHtml, onChange, disabled, uploading, uploadImage }: Props) {
  const editor = useEditor({
    content: initialHtml,
    extensions,
    editorProps: {
      attributes: { class: 'product-rich-content', role: 'textbox', 'aria-label': '商品详情内容', 'aria-multiline': 'true' },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  useEffect(() => { editor?.setEditable(!disabled, false); }, [editor, disabled]);

  const state = useEditorState({
    editor,
    selector: ({ editor }) => !editor ? null : {
      paragraph: editor.isActive('paragraph') && !editor.isActive('listItem') && !editor.isActive('blockquote'),
      title: editor.isActive('heading', { level: 2 }),
      subtitle: editor.isActive('heading', { level: 3 }),
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      strike: editor.isActive('strike'),
      bulletList: editor.isActive('bulletList'),
      orderedList: editor.isActive('orderedList'),
      quote: editor.isActive('blockquote'),
      undo: editor.can().undo(),
      redo: editor.can().redo(),
    },
  });

  async function insertImage(file: File) {
    if (!editor || disabled) return;
    const { from, to } = editor.state.selection;
    const src = await uploadImage(file);
    if (src && !editor.isDestroyed) {
      editor.chain().focus().setTextSelection({ from, to }).setImage({ src }).run();
    }
  }

  function control(label: string, content: ReactNode, run: () => void, active?: boolean, blocked = false) {
    return <Button
      size="small" type="text" aria-label={label} title={label} aria-pressed={active}
      className={active ? 'rich-format-active' : undefined}
      disabled={disabled || !editor || blocked}
      onMouseDown={event => event.preventDefault()}
      onClick={run}
    >{content}</Button>;
  }

  const chain = () => editor?.chain().focus();
  return <section className="form-section description-editor" aria-labelledby="product-description-heading">
    <h3 id="product-description-heading">商品详情</h3>
    <div className="rich-editor">
      <div className="rich-toolbar" role="group" aria-label="图文排版">
        <div className="rich-tool-group">
          {control('正文', '正文', () => void chain()?.setParagraph().run(), state?.paragraph)}
          {control('大标题', '大标题', () => void chain()?.toggleHeading({ level: 2 }).run(), state?.title)}
          {control('小标题', '小标题', () => void chain()?.toggleHeading({ level: 3 }).run(), state?.subtitle)}
        </div>
        <div className="rich-tool-group">
          {control('加粗', <BoldOutlined />, () => void chain()?.toggleBold().run(), state?.bold)}
          {control('斜体', <ItalicOutlined />, () => void chain()?.toggleItalic().run(), state?.italic)}
          {control('下划线', <UnderlineOutlined />, () => void chain()?.toggleUnderline().run(), state?.underline)}
          {control('删除线', <StrikethroughOutlined />, () => void chain()?.toggleStrike().run(), state?.strike)}
        </div>
        <div className="rich-tool-group">
          {control('项目列表', <UnorderedListOutlined />, () => void chain()?.toggleBulletList().run(), state?.bulletList)}
          {control('编号列表', <OrderedListOutlined />, () => void chain()?.toggleOrderedList().run(), state?.orderedList)}
          {control('引用', '引用', () => void chain()?.toggleBlockquote().run(), state?.quote)}
        </div>
        <div className="rich-tool-group">
          <Upload accept={productImageTypes} showUploadList={false} disabled={disabled || !editor}
            beforeUpload={file => { void insertImage(file); return Upload.LIST_IGNORE; }}>
            <Button type="text" size="small" loading={uploading} disabled={disabled || !editor}
              icon={<PictureOutlined />} onMouseDown={event => event.preventDefault()}>插入图片</Button>
          </Upload>
          {control('撤销', <UndoOutlined />, () => void chain()?.undo().run(), undefined, !state?.undo)}
          {control('重做', <RedoOutlined />, () => void chain()?.redo().run(), undefined, !state?.redo)}
        </div>
      </div>
      <EditorContent editor={editor} />
    </div>
  </section>;
}
