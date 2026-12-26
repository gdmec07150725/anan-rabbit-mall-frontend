const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

function loadCheckout() {
  const storage = new Map();
  const exports = {};
  const file = path.join(__dirname, '../miniprogram/lib/checkout-intent.ts');
  const source = fs.readFileSync(file, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.CommonJS },
  });
  const wx = {
    getStorageSync: (key) => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
    removeStorageSync: (key) => storage.delete(key),
  };
  new Function('exports', 'wx', outputText)(exports, wx);
  return exports;
}

test('a lost response can be retried with the same order request ID', () => {
  const checkout = loadCheckout();
  const payload = { items: [{ skuId: 7, quantity: 2 }], addressId: 4 };
  const first = checkout.orderRequestId('shop:alice', payload);
  assert.equal(checkout.orderRequestId('shop:alice', { ...payload }), first);

  assert.notEqual(checkout.orderRequestId('shop:bob', payload), first);
  assert.notEqual(checkout.orderRequestId('shop:alice', { ...payload, couponId: 6 }), first);
});

test('after a confirmed response, a separate order with the same selections gets a new ID', () => {
  const checkout = loadCheckout();
  const payload = { items: [{ skuId: 7, quantity: 2 }], addressId: 4 };
  const first = checkout.orderRequestId('shop:alice', payload);
  checkout.clearOrderRequest('shop:alice');
  assert.notEqual(checkout.orderRequestId('shop:alice', payload), first);
});
