// 어느 브라우저에서나 끝자리까지 같은 값이 나오는 sin·cos·atan2·hypot.
// Math.sin 등은 브라우저마다 끝자리가 달라서, 같은 그림도 폰에 따라 다른 거리를 간다. 사칙연산과 sqrt는 어디서나 같다.
// sim.js와 planck.min.js가 쓴다. 물리 계산에는 Math.sin·cos·atan2·hypot·**를 직접 쓰지 말 것
(function (root) {
  const P = Math.PI, H = P / 2, H1 = 1.5707963267341256, H2 = 6.077100506506192e-11; // H1 + H2 = π/2 (둘로 나눠 빼야 정확하다)
  const S = (r) => { const z = r * r; return r + r * z * (-1 / 6 + z * (1 / 120 + z * (-1 / 5040 + z * (1 / 362880 + z * (-1 / 39916800 + z * (1 / 6227020800)))))); };
  const K = (r) => { const z = r * r; return 1 + z * (-0.5 + z * (1 / 24 + z * (-1 / 720 + z * (1 / 40320 + z * (-1 / 3628800 + z * (1 / 479001600 - z / 87178291200)))))); };
  function turn(x, q) { // sin(x + q·π/2)
    const k = Math.floor(x / H + 0.5), r = x - k * H1 - k * H2, m = (((k + q) % 4) + 4) % 4;
    return m === 0 ? S(r) : m === 1 ? K(r) : m === 2 ? -S(r) : -K(r);
  }
  function at(x) { // atan, 0~1. 각을 세 번 반으로 줄인 뒤 급수로
    x = x / (1 + Math.sqrt(1 + x * x)); x = x / (1 + Math.sqrt(1 + x * x)); x = x / (1 + Math.sqrt(1 + x * x));
    const z = x * x;
    return 8 * x * (1 + z * (-1 / 3 + z * (1 / 5 + z * (-1 / 7 + z * (1 / 9 + z * (-1 / 11 + z * (1 / 13 - z / 15)))))));
  }
  root.DMath = {
    sin: (x) => turn(x, 0),
    cos: (x) => turn(x, 1),
    atan2(y, x) {
      const a = Math.abs(x), b = Math.abs(y); if (!a && !b) return 0;
      let t = a >= b ? at(b / a) : H - at(a / b); if (x < 0) t = P - t;
      return y < 0 ? -t : t;
    },
    hypot: (a, b) => Math.sqrt(a * a + b * b),
  };
  if (typeof module === "object") module.exports = root.DMath;
})(typeof globalThis !== "undefined" ? globalThis : self);
