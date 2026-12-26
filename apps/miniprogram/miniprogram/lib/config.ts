// Local requests require “不校验合法域名” in WeChat DevTools.
// Set the HTTPS API origin for trial and release before uploading.
export const configuration = {
  developmentOrigin: 'http://127.0.0.1:3100',
  // Temporary LAN endpoint for WeChat device testing, used only by develop builds on a phone.
  deviceDebugOrigin: 'http://192.168.0.163:3111',
  productionOrigin: '',
  enableLocalDemo: true,
};

function developing() {
  return wx.getAccountInfoSync().miniProgram.envVersion === 'develop';
}

export function apiOrigin() {
  if (!developing()) return configuration.productionOrigin.trim().replace(/\/+$/, '');
  const platform = wx.getDeviceInfo?.().platform;
  const onPhone = platform === 'ios' || platform === 'android' || platform === 'ohos';
  const origin = (onPhone && configuration.deviceDebugOrigin) || configuration.developmentOrigin;
  return origin.trim().replace(/\/+$/, '');
}

export function localDemoEnabled() {
  return developing() && configuration.enableLocalDemo &&
    /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(apiOrigin());
}
