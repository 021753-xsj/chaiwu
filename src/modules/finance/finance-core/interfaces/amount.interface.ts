export interface IMultiCurrencyAmount {
  originalAmount: number;
  originalCurrency: string;
  exchangeRate: number;
  localAmount: number;
}

export interface IMoney {
  amount: number;
  currencyCode: string;
}
