export function isString<Value>(value: Value): value is Value & string {
  // oxlint-disable-next-line quality/no-runtime-typeof -- SAFETY: Only primitive strings meet this type contract.
  return typeof value === "string"
}

export function isNumber<Value>(value: Value): value is Value & number {
  // oxlint-disable-next-line quality/no-runtime-typeof -- SAFETY: Only primitive numbers meet this type contract.
  return typeof value === "number"
}
