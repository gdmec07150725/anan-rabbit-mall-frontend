import { syncCartBadge } from './lib/cart';

App({
  onShow() {
    syncCartBadge();
  },
});
