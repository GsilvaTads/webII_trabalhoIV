export interface Clock {
  now(): Date;
  nowSeconds(): number;
}