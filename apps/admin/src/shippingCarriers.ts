export const carrierNames = [
  '顺丰速运', '京东物流', '中通快递', '圆通速递', '申通快递', '韵达速递',
  '极兔速递', '邮政 EMS', '中国邮政', '德邦快递', '跨越速运', '菜鸟直送',
];

const distinctiveFormats: ReadonlyArray<readonly [string, RegExp]> = [
  // SF's domestic waybill guide and the 12-digit SF-prefixed variant in published tracking guides.
  ['顺丰速运', /^SF\d{12,13}$/],
  // JD waybills may have an alphabetic suffix to JD and a parcel index after the waybill number.
  ['京东物流', /^JD[A-Z]{0,2}\d{11,13}(?:-\d+-\d+-?)?$/],
  ['圆通速递', /^YT(?:\d{12,13}|G\d{12})$/],
  ['极兔速递', /^JT\d{13}$/],
  // UPU S10 service prefixes and CN issuing country code.
  ['邮政 EMS', /^E[A-Z]\d{9}CN$/],
  ['中国邮政', /^[CLR][A-Z]\d{9}CN$/],
];

const numericSuggestions: ReadonlyArray<readonly [string, RegExp]> = [
  ['申通快递', /^773\d{12}$/],
  ['中通快递', /^(?=\d{12,15}$)(?:783|755|756|786|7319|759|73222|73210)\d+$/],
];

export function guessCarrier(input: string): {name: string; autoFill: boolean} | undefined {
  const number = input.normalize('NFKC').toUpperCase().replace(/\s+/g, '');
  const identified = distinctiveFormats.find(([, pattern]) => pattern.test(number));
  if (identified) return {name: identified[0], autoFill: true};
  const candidate = numericSuggestions.find(([, pattern]) => pattern.test(number));
  return candidate ? {name: candidate[0], autoFill: false} : undefined;
}
