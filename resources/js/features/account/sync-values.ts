import { isNumber, isString } from "@/lib/values"

export function objectWithKeys<Value, Key extends string>(
  value: Value,
  keys: readonly Key[],
  // oxlint-disable-next-line quality/no-unsafe-dictionary-type -- SAFETY: This check proves only the keys. Callers must validate each value.
): value is Value & Record<Key, unknown> {
  return (
    value instanceof Object &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  )
}

export function validRevision<Value>(value: Value): value is Value & number {
  return isNumber(value) && Number.isSafeInteger(value) && value >= 0
}

export function validHash<Value>(value: Value): value is Value & string {
  return isString(value) && /^[0-9a-f]{64}$/.test(value)
}
