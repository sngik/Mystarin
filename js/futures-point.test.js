const {
  PRODUCTS,
  getProduct,
  getTickValue,
  calculateMove,
  calculateNotional,
  formatWon,
  formatSignedWon,
} = require("./futures-point.js");

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${expected}, got ${actual}`);
  }
}

assertEqual(getProduct("kospi200").multiplier, 250000, "코스피200 1포인트");
assertEqual(getProduct("mini-kospi200").multiplier, 50000, "미니 1포인트");
assertEqual(getProduct("kosdaq150").multiplier, 10000, "코스닥150 1포인트");
assertEqual(getTickValue(getProduct("kospi200")), 12500, "코스피200 1틱");
assertEqual(getTickValue(getProduct("mini-kospi200")), 1000, "미니 1틱");
assertEqual(getTickValue(getProduct("kosdaq150")), 1000, "코스닥150 1틱");
assertEqual(getTickValue(getProduct("usd")), 1000, "달러 1틱");
assertEqual(getTickValue(getProduct("ktb3")), 10000, "3년국채 1틱");
assertEqual(getTickValue(getProduct("gold")), 1000, "금 1틱");

const kospiMove = calculateMove(getProduct("kospi200"), 1, 1, "long");
assertEqual(kospiMove.pnl, 250000, "정규 1계약 1포인트 매수");

const miniMove = calculateMove(getProduct("mini-kospi200"), 5, 2, "long");
assertEqual(miniMove.pnl, 500000, "미니 5계약 2포인트");

const shortMove = calculateMove(getProduct("kospi200"), 2, 0.05, "short");
assertEqual(shortMove.pnl, -25000, "정규 2계약 1틱 매도");

assertEqual(calculateNotional(getProduct("kospi200"), 400, 1), 100000000, "약정금액 400pt");
assertEqual(formatWon(250000), "250,000원", "원 포맷");
assertEqual(formatSignedWon(-12500), "-12,500원", "음수 포맷");
assertEqual(PRODUCTS.filter((product) => product.featured).length, 3, "대표 상품 수");

console.log("futures-point tests passed");
