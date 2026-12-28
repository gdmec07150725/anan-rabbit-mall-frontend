const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const root = join(__dirname, '../miniprogram');
const tabs = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).tabBar.list;
const cartIndex = tabs.findIndex(tab => tab.pagePath === 'pages/cart/index');

function setup() {
  const storage = new Map();
  const updates = [];
  const wx = {
    getStorageSync: key => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
    setTabBarBadge: ({index, text}) => updates.push([index, text]),
    removeTabBarBadge: ({index}) => updates.push([index, null]),
  };
  const imports = {
    './config': {apiOrigin: () => 'http://localhost'},
    '../../lib/api': {api: async () => [], session: () => null, productImage: () => ''},
    '../../lib/navigation': {takeCategory: () => null},
    '../../lib/display': {yuan: String},
  };
  function load(name) {
    const source = readFileSync(join(root, name + '.ts'), 'utf8');
    const {outputText} = ts.transpileModule(source, {
      compilerOptions: {target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.CommonJS},
    });
    const exports = {};
    let page;
    new Function('exports','require','wx','Page',outputText)(exports, id => imports[id], wx, options => {
      page = {...options, setData(patch) { Object.assign(this.data, patch); }};
    });
    return page || exports;
  }
  const cart = load('lib/cart');
  imports['../../lib/cart'] = cart;
  return {cart, load, updates};
}

test('底部各页首次渲染和再次显示时根据购物车总件数恢复角标', () => {
  const {cart, load, updates} = setup();
  cart.addToCart({id:1}, {id:11}, 2);
  cart.addToCart({id:2}, {id:22}, 3);
  for (const tab of tabs) {
    const page = load(tab.pagePath);
    page.refresh = () => Promise.resolve();
    page.loadCategories = () => Promise.resolve();
    updates.length = 0;
    page.onShow();
    assert.deepEqual(updates.at(-1), [cartIndex, '5'], tab.pagePath);
    updates.length = 0; // Simulate the tab bar missing the first update.
    page.onReady();
    assert.deepEqual(updates.at(-1), [cartIndex, '5']);
    cart.removeOrderedItems([{skuId:11,quantity:1}]);
    updates.length = 0;
    page.onShow();
    assert.deepEqual(updates.at(-1), [cartIndex, '4']);
    cart.addToCart({id:1}, {id:11}, 1);
  }
});

test('购物车改数量即时更新，超过 99 显示 99+，移除最后一项清除角标', () => {
  const {cart, load, updates} = setup();
  cart.addToCart({id:1}, {id:11}, 99);
  const page = load(tabs[cartIndex].pagePath);
  const tap = amount => ({currentTarget:{dataset:{id:11,amount}}});
  page.changeQuantity(tap(1));
  assert.deepEqual(updates.at(-1), [cartIndex, '99+']);
  page.changeQuantity(tap(-1));
  assert.deepEqual(updates.at(-1), [cartIndex, '99']);
  page.remove(tap(0));
  assert.deepEqual(updates.at(-1), [cartIndex, null]);
});
