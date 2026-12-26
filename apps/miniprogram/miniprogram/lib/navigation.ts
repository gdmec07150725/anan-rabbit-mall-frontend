let catalogCategory: number | null = null;

export function browseCategory(id = 0) {
  catalogCategory = id;
  void wx.switchTab({ url: '/pages/catalog/index' });
}

export function takeCategory() {
  const category = catalogCategory;
  catalogCategory = null;
  return category;
}

export function openLogin(bindPhone = false) {
  void wx.navigateTo({ url: '/pages/login/index' + (bindPhone ? '?bind=1' : '') });
}

export function backToPrevious(fallback = '/pages/profile/index') {
  if (getCurrentPages().length > 1) {
    void wx.navigateBack();
  } else {
    void wx.switchTab({ url: fallback });
  }
}

export function toggleRefresh(action: () => Promise<void>) {
  void action().finally(() => wx.stopPullDownRefresh());
}
