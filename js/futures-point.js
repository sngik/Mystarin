const PRODUCTS = [
  {
    id: "kospi200",
    name: "코스피200 선물",
    shortName: "정규",
    category: "주가지수",
    unitLabel: "1포인트",
    multiplier: 250000,
    tickSize: 0.05,
    quoteUnit: "포인트",
    months: "3·6·9·12월",
    featured: true,
    summary: "가장 많이 거래되는 대표 상품. 1포인트가 오르면 1계약 25만 원입니다.",
    krxUrl: "https://open.krx.co.kr/contents/OPN/01/01040201/OPN01040201.jsp",
  },
  {
    id: "mini-kospi200",
    name: "미니코스피200 선물",
    shortName: "미니",
    category: "주가지수",
    unitLabel: "1포인트",
    multiplier: 50000,
    tickSize: 0.02,
    quoteUnit: "포인트",
    months: "매월",
    featured: true,
    summary: "정규의 1/5 크기입니다. 미니 5계약으로 정규 1계약을 상계할 수는 없습니다.",
    krxUrl: "https://open.krx.co.kr/contents/OPN/01/01040204/OPN01040204.jsp",
  },
  {
    id: "kosdaq150",
    name: "코스닥150 선물",
    shortName: "코스닥150",
    category: "주가지수",
    unitLabel: "1포인트",
    multiplier: 10000,
    tickSize: 0.1,
    quoteUnit: "포인트",
    months: "3·6·9·12월",
    featured: true,
    summary: "코스닥 대표 지수 선물. 1포인트가 오르면 1계약 1만 원입니다.",
  },
  {
    id: "krx300",
    name: "KRX300 선물",
    shortName: "KRX300",
    category: "주가지수",
    unitLabel: "1포인트",
    multiplier: 50000,
    tickSize: 0.2,
    quoteUnit: "포인트",
    months: "3·6·9·12월",
  },
  {
    id: "vkospi",
    name: "코스피200 변동성지수 선물",
    shortName: "변동성",
    category: "주가지수",
    unitLabel: "1포인트",
    multiplier: 250000,
    tickSize: 0.05,
    quoteUnit: "포인트",
    months: "연속 월물",
  },
  {
    id: "sector",
    name: "코스피200 섹터지수 선물",
    shortName: "섹터",
    category: "주가지수",
    unitLabel: "1포인트",
    multiplier: 10000,
    tickSize: 0.2,
    quoteUnit: "포인트",
    months: "3·6·9·12월",
  },
  {
    id: "usd",
    name: "미국달러 선물",
    shortName: "달러",
    category: "통화",
    unitLabel: "1원",
    multiplier: 10000,
    tickSize: 0.1,
    quoteUnit: "원/$",
    months: "월물·분기월",
    summary: "1달러당 원화 가격이 1원 움직이면 1계약 1만 원입니다. 호가 단위는 0.10원입니다.",
  },
  {
    id: "ktb3",
    name: "3년 국채 선물",
    shortName: "3년국채",
    category: "금리",
    unitLabel: "1포인트",
    multiplier: 1000000,
    tickSize: 0.01,
    quoteUnit: "포인트",
    months: "3·6·9·12월",
    summary: "액면 1억 원 기준. 가격 1포인트(1.00) 변동은 1계약 100만 원입니다.",
  },
  {
    id: "ktb10",
    name: "10년 국채 선물",
    shortName: "10년국채",
    category: "금리",
    unitLabel: "1포인트",
    multiplier: 1000000,
    tickSize: 0.01,
    quoteUnit: "포인트",
    months: "3·6·9·12월",
  },
  {
    id: "gold",
    name: "금 선물",
    shortName: "금",
    category: "상품",
    unitLabel: "1원/g",
    multiplier: 100,
    tickSize: 10,
    quoteUnit: "원/g",
    months: "연속·짝수월",
    summary: "거래 단위 100g. 그램당 1원 변동은 1계약 100원, 호가 10원/g은 1,000원입니다.",
  },
  {
    id: "stock-fut",
    name: "개별주식 선물",
    shortName: "주식선물",
    category: "주식",
    unitLabel: "1원",
    multiplier: 10,
    tickSize: 1,
    quoteUnit: "원",
    months: "종목별 상이",
    summary: "주가가 1원 움직이면 1계약 10원입니다. 호가 단위는 기초주권 가격대에 따라 다릅니다.",
  },
];

function getProduct(id) {
  return PRODUCTS.find((product) => product.id === id) || PRODUCTS[0];
}

function getTickValue(product) {
  return product.multiplier * product.tickSize;
}

function calculateMove(product, contracts, pointMove, side) {
  const contractCount = Number(contracts);
  const move = Number(pointMove);
  const direction = side === "short" ? -1 : 1;

  if (!Number.isFinite(contractCount) || contractCount <= 0 || !Number.isFinite(move)) {
    return null;
  }

  const pointValue = product.multiplier * contractCount;
  const tickValue = getTickValue(product) * contractCount;
  const pnl = move * product.multiplier * contractCount * direction;
  const ticks = product.tickSize > 0 ? move / product.tickSize : null;

  return {
    product,
    contracts: contractCount,
    pointMove: move,
    side,
    pointValue,
    tickValue,
    ticks,
    pnl,
  };
}

function calculateNotional(product, price, contracts) {
  const marketPrice = Number(price);
  const contractCount = Number(contracts);

  if (!Number.isFinite(marketPrice) || marketPrice <= 0 || !Number.isFinite(contractCount) || contractCount <= 0) {
    return null;
  }

  return marketPrice * product.multiplier * contractCount;
}

function formatWon(value, digits = 0) {
  if (!Number.isFinite(value)) {
    return "-";
  }

  return `${value.toLocaleString("ko-KR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}원`;
}

function formatSignedWon(value) {
  if (!Number.isFinite(value)) {
    return "-";
  }

  const abs = formatWon(Math.abs(value));
  if (value > 0) {
    return `+${abs}`;
  }
  if (value < 0) {
    return `-${abs}`;
  }
  return abs;
}

function formatNumber(value, digits = 2) {
  if (!Number.isFinite(value)) {
    return "-";
  }

  return value.toLocaleString("ko-KR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatTickSize(product) {
  const digits = product.tickSize >= 1 ? 0 : String(product.tickSize).split(".")[1]?.length || 2;
  return `${formatNumber(product.tickSize, digits)}${product.quoteUnit === "원/g" ? "원/g" : product.quoteUnit === "원/$" ? "원" : product.quoteUnit === "원" ? "원" : "포인트"}`;
}

if (typeof window !== "undefined") {
  const productSelect = document.getElementById("productSelect");
  const contractInput = document.getElementById("contractInput");
  const pointInput = document.getElementById("pointInput");
  const priceInput = document.getElementById("priceInput");
  const sideInputs = document.querySelectorAll('input[name="tradeSide"]');
  const calcButton = document.getElementById("calcButton");
  const resetCalcButton = document.getElementById("resetCalcButton");
  const calcResult = document.getElementById("calcResult");
  const highlightGrid = document.getElementById("highlightGrid");
  const productTableBody = document.getElementById("productTableBody");
  const unitHint = document.getElementById("unitHint");

  function selectedSide() {
    const checked = document.querySelector('input[name="tradeSide"]:checked');
    return checked ? checked.value : "long";
  }

  function renderHighlights() {
    if (!highlightGrid) {
      return;
    }

    highlightGrid.innerHTML = PRODUCTS.filter((product) => product.featured)
      .map(
        (product) => `
          <article class="futures-highlight-card">
            <p class="futures-card-label">${product.shortName}</p>
            <h3>${product.name}</h3>
            <p class="futures-point-value">${formatWon(product.multiplier)}</p>
            <p class="futures-card-meta">${product.unitLabel} · 1계약</p>
            <p class="futures-card-note">1틱(${formatTickSize(product)}) = ${formatWon(getTickValue(product))}</p>
            <p class="futures-card-summary">${product.summary}</p>
            <button type="button" class="futures-select-button" data-product-id="${product.id}">이 상품으로 계산</button>
          </article>
        `
      )
      .join("");
  }

  function renderTable() {
    if (!productTableBody) {
      return;
    }

    productTableBody.innerHTML = PRODUCTS.map(
      (product) => `
        <tr>
          <td>${product.name}</td>
          <td>${product.category}</td>
          <td>${product.unitLabel}</td>
          <td>${formatWon(product.multiplier)}</td>
          <td>${formatTickSize(product)}</td>
          <td>${formatWon(getTickValue(product))}</td>
          <td>${product.months}</td>
        </tr>
      `
    ).join("");
  }

  function fillProductSelect() {
    if (!productSelect) {
      return;
    }

    productSelect.innerHTML = PRODUCTS.map(
      (product) => `<option value="${product.id}">${product.name} · ${product.unitLabel} ${formatWon(product.multiplier)}</option>`
    ).join("");
  }

  function updateUnitHint() {
    const product = getProduct(productSelect?.value);
    if (unitHint) {
      unitHint.textContent = `${product.unitLabel} 기준입니다. 호가 1틱은 ${formatTickSize(product)}=${formatWon(getTickValue(product))}입니다.`;
    }
    if (pointInput) {
      pointInput.placeholder = product.tickSize >= 1 ? String(product.tickSize) : String(product.tickSize);
    }
  }

  function renderResult() {
    if (!calcResult) {
      return;
    }

    const product = getProduct(productSelect?.value);
    const result = calculateMove(product, contractInput?.value, pointInput?.value, selectedSide());

    if (!result) {
      calcResult.innerHTML = `<p class="result-empty">계약 수와 변동 폭을 숫자로 입력하면 손익이 표시됩니다.</p>`;
      return;
    }

    const notional = calculateNotional(product, priceInput?.value, result.contracts);
    const sideLabel = result.side === "short" ? "매도" : "매수";
    const moveLabel = `${formatNumber(result.pointMove, result.pointMove % 1 === 0 ? 0 : 2)}${product.quoteUnit === "포인트" ? "포인트" : product.unitLabel.replace("1", "")}`;
    const pnlClass = result.pnl > 0 ? "is-plus" : result.pnl < 0 ? "is-minus" : "";

    calcResult.innerHTML = `
      <article class="tarot-result-card futures-result-card">
        <p class="result-card-line">
          <span class="result-card-name">${product.name}</span>
          <span class="result-direction">${sideLabel} ${formatNumber(result.contracts, 0)}계약</span>
        </p>
        <p class="futures-pnl ${pnlClass}">${formatSignedWon(result.pnl)}</p>
        <p class="futures-result-formula">
          ${formatNumber(result.pointMove, result.pointMove % 1 === 0 ? 0 : 2)} × ${formatWon(product.multiplier)} × ${formatNumber(result.contracts, 0)}계약
          ${result.side === "short" ? " × (-1)" : ""}
        </p>
        <div class="futures-result-grid">
          <div>
            <p class="result-label">${product.unitLabel} 금액</p>
            <p class="result-text">${formatWon(result.pointValue)}</p>
          </div>
          <div>
            <p class="result-label">1틱 금액</p>
            <p class="result-text">${formatWon(result.tickValue)} (${formatTickSize(product)})</p>
          </div>
          <div>
            <p class="result-label">이번 변동</p>
            <p class="result-text">${moveLabel}${Number.isFinite(result.ticks) ? ` · ${formatNumber(result.ticks, result.ticks % 1 === 0 ? 0 : 2)}틱` : ""}</p>
          </div>
          <div>
            <p class="result-label">1계약 약정금액</p>
            <p class="result-text">${notional ? formatWon(notional / result.contracts) : "현재가를 입력하면 표시됩니다."}</p>
          </div>
        </div>
        ${
          product.summary
            ? `<p class="futures-result-note">${product.summary}</p>`
            : `<p class="futures-result-note">${product.unitLabel} 가격은 현재가와 관계없이 거래승수입니다. 수수료·세금은 포함하지 않습니다.</p>`
        }
      </article>
    `;
  }

  function resetCalculator() {
    if (productSelect) {
      productSelect.value = "kospi200";
    }
    if (contractInput) {
      contractInput.value = "1";
    }
    if (pointInput) {
      pointInput.value = "1";
    }
    if (priceInput) {
      priceInput.value = "";
    }
    const longInput = document.getElementById("sideLong");
    if (longInput) {
      longInput.checked = true;
    }
    updateUnitHint();
    renderResult();
  }

  fillProductSelect();
  renderHighlights();
  renderTable();
  updateUnitHint();
  renderResult();

  productSelect?.addEventListener("change", () => {
    updateUnitHint();
    renderResult();
  });
  [contractInput, pointInput, priceInput].forEach((input) => {
    input?.addEventListener("input", renderResult);
  });
  sideInputs.forEach((input) => input.addEventListener("change", renderResult));
  calcButton?.addEventListener("click", renderResult);
  resetCalcButton?.addEventListener("click", resetCalculator);
  highlightGrid?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-product-id]");
    if (!button || !productSelect) {
      return;
    }
    productSelect.value = button.dataset.productId;
    updateUnitHint();
    renderResult();
    document.getElementById("calculatorSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PRODUCTS,
    getProduct,
    getTickValue,
    calculateMove,
    calculateNotional,
    formatWon,
    formatSignedWon,
  };
}
