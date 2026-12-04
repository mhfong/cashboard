/**
 * Evaluates a basic arithmetic expression (+, -, *, /, parentheses) for transaction amounts.
 * Returns null if the input is empty, invalid, non-finite, or divides by zero.
 */
export function evaluateAmountFormula(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").replace(/\s+/g, "")
  if (!cleaned) return null

  let pos = 0

  function parseExpression(): number | null {
    let left = parseTerm()
    if (left === null) return null

    while (pos < cleaned.length && (cleaned[pos] === "+" || cleaned[pos] === "-")) {
      const op = cleaned[pos++]
      const right = parseTerm()
      if (right === null) return null
      left = op === "+" ? left + right : left - right
    }
    return left
  }

  function parseTerm(): number | null {
    let left = parseFactor()
    if (left === null) return null

    while (pos < cleaned.length && (cleaned[pos] === "*" || cleaned[pos] === "/")) {
      const op = cleaned[pos++]
      const right = parseFactor()
      if (right === null) return null
      if (op === "/") {
        if (right === 0) return null
        left = left / right
      } else {
        left = left * right
      }
    }
    return left
  }

  function parseFactor(): number | null {
    if (pos >= cleaned.length) return null

    if (cleaned[pos] === "+" || cleaned[pos] === "-") {
      const sign = cleaned[pos++] === "-" ? -1 : 1
      const inner = parseFactor()
      return inner === null ? null : sign * inner
    }

    if (cleaned[pos] === "(") {
      pos++
      const inner = parseExpression()
      if (inner === null || cleaned[pos] !== ")") return null
      pos++
      return inner
    }

    const start = pos
    let hasDigit = false
    let hasDot = false
    while (pos < cleaned.length) {
      const ch = cleaned[pos]
      if (ch >= "0" && ch <= "9") {
        hasDigit = true
        pos++
      } else if (ch === "." && !hasDot) {
        hasDot = true
        pos++
      } else {
        break
      }
    }
    if (!hasDigit) return null
    const num = Number(cleaned.slice(start, pos))
    return Number.isFinite(num) ? num : null
  }

  const result = parseExpression()
  if (result === null || pos !== cleaned.length || !Number.isFinite(result)) {
    return null
  }
  return Math.round(result * 100) / 100
}

/** Returns true when the string contains arithmetic operators or parentheses beyond a plain number. */
export function isAmountFormula(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  return /[()*/]/.test(trimmed) || /.+[+-]/.test(trimmed.slice(1))
}
