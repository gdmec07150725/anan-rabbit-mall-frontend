const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const ts = require('typescript');

function productPage(product) {
  const previews = [];
  const wx = {previewImage: options => previews.push(options)};
  const imports = {
    '../../lib/preview-images': {previewImageFile: async url => url},
    '../../lib/api': {api: async () => product, productImage: url => url ? 'https://shop.example' + url : ''},
    '../../lib/display': {yuan: cents => String(cents / 100)},
    '../../lib/cart': {maximumQuantity: 999},
    '../../lib/navigation': {},
  };
  const source = readFileSync(join(__dirname, '../miniprogram/pages/product/index.ts'), 'utf8');
  const {outputText} = ts.transpileModule(source, {
    compilerOptions: {target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.CommonJS},
  });
  let page;
  new Function('exports', 'require', 'wx', 'Page', outputText)({}, id => imports[id], wx, config => {
    page = {...config, setData(patch) { Object.assign(this.data, patch); }};
  });
  page.onLoad({id: '1'});
  return {page, previews};
}
const photo = url => ({currentTarget: {dataset: {url}}});

test('商品详情轮播仅手动切换，预览和刷新保留当前图片', async () => {
  const template = readFileSync(join(__dirname, '../miniprogram/pages/product/index.wxml'), 'utf8');
  assert.doesNotMatch(template, /\bautoplay\b/);
  const {page,previews}=productPage({imageUrls:['/a','/b','/c'],skus:[]});
  await page.refresh();
  const urls=['https://shop.example/a','https://shop.example/b','https://shop.example/c'];
  assert.deepEqual(page.data.gallery,urls);
  page.changePhoto({detail:{current:1,source:'autoplay'}});
  assert.equal(page.data.photoIndex,0);
  page.changePhoto({detail:{current:2,source:'touch'}});
  assert.equal(page.data.photoIndex,2);
  page.previewPhoto(photo(urls[2]));
  assert.deepEqual(previews,[{current:urls[2],urls:[urls[2],urls[0],urls[1]]}]);
  await page.refresh();
  assert.equal(page.data.photoIndex,2);
  page.imageFailed(photo(urls[0]));
  assert.equal(page.data.photoIndex,1);
  assert.deepEqual(page.data.gallery,urls.slice(1));
  page.imageFailed(photo(urls[2]));
  assert.equal(page.data.photoIndex,0);
  page.previewPhoto(photo(urls[1]));
  assert.deepEqual(previews[1],{current:urls[1],urls:[urls[1]]});
});

test('旧商品单图可放大，无图或全部加载失败时不打开空预览', async () => {
  const {page,previews}=productPage({imageUrl:'/old',skus:[]});
  await page.refresh();
  const url='https://shop.example/old';
  page.previewPhoto(photo(url));
  assert.deepEqual(previews,[{current:url,urls:[url]}]);
  page.imageFailed(photo(url));
  page.previewPhoto(photo(url));
  assert.deepEqual(page.data.gallery,[]);
  assert.equal(previews.length,1);
  const empty=productPage({imageUrls:[],imageUrl:'',skus:[]});
  await empty.page.refresh();
  assert.deepEqual(empty.page.data.gallery,[]);
});

test('点击富文本图片时从对应位置打开独立图集', async () => {
  const descriptionNodes=['/a','/b'].map(src=>({type:'node',name:'img',attrs:{src}}));
  const {page,previews}=productPage({imageUrls:['/cover'],descriptionNodes,skus:[]});
  await page.refresh();
  page.tapDetailImage({detail:{node:page.data.detailNodes[1]}});
  assert.deepEqual(previews,[{current:'https://shop.example/b',urls:['https://shop.example/b','https://shop.example/a']}]);
});

test('每张图都在原生预览首位打开，保留其余图片和轮播原顺序', async () => {
  const {page, previews} = productPage({imageUrls:['/a','/b','/c','/d'], skus:[]});
  await page.refresh();
  const original = [...page.data.gallery];
  for (const i of [1, 3, 0, 2]) {
    page.changePhoto({detail:{current:i,source:'touch'}});
    page.previewPhoto(photo(original[i]));
    const {current, urls} = previews.at(-1);
    assert.equal(current, original[i]);
    assert.equal(urls[0], current);
    assert.equal(urls.length, original.length);
    assert.deepEqual(urls, original.map((_, offset) => original[(i + offset) % original.length]));
    assert.deepEqual(page.data.gallery, original);
    assert.equal(page.data.photoIndex, i);
  }
});
