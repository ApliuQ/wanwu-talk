import assert from 'node:assert/strict';
import test from 'node:test';
import config from '../app.config';

test('真机签名可覆盖 iOS Bundle ID，局域网 HTTP 仅在显式启用时配置', (context) => {
  const originalEnv = process.env;
  context.after(() => { process.env = originalEnv; });
  process.env = { ...originalEnv, IOS_BUNDLE_IDENTIFIER: '', WANWU_LOCAL_IOS: '', EXPO_PUBLIC_API_BASE_URL: 'http://192.168.1.20:3080' };
  assert.equal(config().ios?.bundleIdentifier, 'com.apliuq.wanwutalk');
  assert.equal(config().ios?.infoPlist, undefined);

  process.env.IOS_BUNDLE_IDENTIFIER = 'com.testuser.wanwutalk';
  process.env.WANWU_LOCAL_IOS = '1';
  const lan = config();
  assert.equal(lan.ios?.bundleIdentifier, 'com.testuser.wanwutalk');
  assert.equal(lan.android?.package, 'com.apliuq.wanwutalk');
  assert.deepEqual(lan.ios?.infoPlist?.NSAppTransportSecurity, {
    NSAllowsLocalNetworking: true,
    NSExceptionDomains: { '192.168.1.20': { NSExceptionAllowsInsecureHTTPLoads: true } },
  });
  assert.ok(lan.ios?.infoPlist?.NSLocalNetworkUsageDescription);

  for (const address of ['http://10.example.com:3080', 'https://192.168.1.20:3080']) {
    process.env.EXPO_PUBLIC_API_BASE_URL = address;
    assert.deepEqual(config().ios?.infoPlist?.NSAppTransportSecurity, { NSAllowsLocalNetworking: true });
  }
});
