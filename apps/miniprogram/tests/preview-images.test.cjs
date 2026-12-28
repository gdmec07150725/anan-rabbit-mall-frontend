const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const origin = 'http://192.168.0.9:3111';
const photo = origin + '/uploads/demo-hay.jpg';
const {outputText} = ts.transpileModule(readFileSync(join(__dirname, '../miniprogram/lib/preview-images.ts'), 'utf8'), {
  compilerOptions: {target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.CommonJS},
});

function setup(envVersion = 'develop', actualOrigin = origin) {
  const requests = [];
  const writes = [];
  const removed = [];
  const wx = {
    env: {USER_DATA_PATH: 'wxfile://usr'},
    getAccountInfoSync: () => ({miniProgram: {envVersion}}),
    getFileSystemManager: () => ({
      readdirSync: () => ['anan-lan-photo-old.jpg', 'other.jpg'],
      unlinkSync: path => removed.push(path),
      writeFile(options) { writes.push(options); options.success(); },
    }),
    request(options) { requests.push(options); },
  };
  const api = {};
  const config = {configuration: {deviceDebugOrigin: origin}, apiOrigin: () => actualOrigin};
  new Function('exports','require','wx','console',outputText)(api, () => config, wx, {warn() {}});
  return {resolve: api.previewImageFile, requests, writes, removed};
}

test('手机开发版同一张图片只下载一次，使用原始二进制写入本地预览文件', async () => {
  const {resolve, requests, writes, removed} = setup();
  const first = resolve(photo);
  const second = resolve(photo);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].responseType, 'arraybuffer');
  assert.equal(requests[0].url, photo);
  const data = new Uint8Array([255,216,255,217]).buffer;
  requests[0].success({statusCode: 200, data});
  assert.equal(await first, 'wxfile://usr/anan-lan-photo-demo-hay.jpg');
  assert.equal(await second, await first);
  assert.equal(await resolve(photo), await first);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].data, data);
  assert.deepEqual(removed, ['wxfile://usr/anan-lan-photo-old.jpg']);
});

test('临时失败不写入缓存，下次可重试', async () => {
  const {resolve, requests, writes} = setup();
  const first = resolve(photo);
  requests[0].success({statusCode: 404, data: new ArrayBuffer(32)});
  assert.equal(await first, photo);
  assert.equal(writes.length, 0);
  const second = resolve(photo);
  requests[1].success({statusCode: 200, data: new ArrayBuffer(32)});
  assert.notEqual(await second, photo);
});

test('体验版、正式版、模拟器和外部图片不使用局域网文件缓存', async () => {
  for (const context of [setup('trial'), setup('release'), setup('develop', 'http://127.0.0.1:3100')]) {
    assert.equal(await context.resolve(photo), photo);
    assert.equal(context.requests.length, 0);
  }
  const {resolve, requests} = setup();
  for (const url of [origin + '/uploads/../other.jpg', 'https://shop.example/uploads/a.jpg', 'wxfile://usr/a.jpg']) {
    assert.equal(await resolve(url), url);
  }
  assert.equal(requests.length, 0);
});
