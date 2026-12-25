// The text of a piece of code, when it can be known without running it:
// 'abc', "abc" or `abc`. Anything built while the program runs gives null.
export function staticString(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
  return null;
}
