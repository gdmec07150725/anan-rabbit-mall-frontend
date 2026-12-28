const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const ts = require('typescript');

test('添加和编辑地址只接受11位数字，输入时过滤符号和多余数字', async () => {
  const file = join(__dirname, '../miniprogram/pages/address-edit/index');
  const input = readFileSync(file + '.wxml', 'utf8').match(/<input[^>]*bindinput="phoneChange"[^>]*>/)[0];
  assert.match(input, /type="number"/);
  assert.match(input, /maxlength="11"/);
  const {outputText} = ts.transpileModule(readFileSync(file + '.ts', 'utf8'), {
    compilerOptions: {target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.CommonJS},
  });
  const calls = [];
  const imports = {
    '../../lib/api': {api: async (url, options) => calls.push([url, options.method, options.data.phone])},
    '../../lib/navigation': {backToPrevious() {}},
  };
  let page;
  new Function('exports','require','wx','Page',outputText)({}, id => imports[id], {showToast() {}}, p => {
    page = {...p, setData(patch) { Object.assign(this.data, patch); }};
  });
  page.setData({name:'收货人', region:['上海市','上海市'], detail:'示例街道', loaded:true});
  const type = value => page.phoneChange({detail:{value}});
  assert.equal(type('13a8-0013'), '1380013');
  await page.save();
  assert.match(page.data.error, /11位数字/);
  assert.equal(calls.length, 0);
  assert.equal(type('138001380009'), '13800138000');
  await page.save();
  page.setData({id:3, phone:'1380013800a'});
  await page.save();
  assert.equal(calls.length, 1);
  type('13800138001');
  await page.save();
  assert.deepEqual(calls, [['/addresses','POST','13800138000'], ['/addresses/3','PUT','13800138001']]);
});
