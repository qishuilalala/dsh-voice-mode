/**
 * TypeScript 7 移除了旧版 compiler API（`import ts from 'typescript'` 只暴露版本号）。
 * 本项目的静态守卫测试只需要解析源码并遍历 AST，因此用 TS 7 官方
 * `typescript/sync` + `typescript/ast` + `typescript/ast/is` 包装出测试用到的最小兼容面。
 */
import { API } from 'typescript/sync'
import { ScriptKind, ScriptTarget, SyntaxKind } from 'typescript/ast'
import * as is from 'typescript/ast/is'

const api = new API()
process.once('exit', () => {
  try {
    api.close()
  } catch {}
})

export const ts = {
  ...is,
  ScriptKind,
  ScriptTarget,
  SyntaxKind,
  createSourceFile(fileName, text, _languageVersion, _setParent, scriptKind) {
    return api.createSourceFile(fileName, text, {
      languageVersion: ScriptTarget.Latest,
      scriptKind: scriptKind ?? (fileName.endsWith('x') ? ScriptKind.TSX : ScriptKind.TS),
    }).sourceFile
  },
  forEachChild(node, visit) {
    for (const child of node.getChildren(node.getSourceFile())) visit(child)
  },
  isStringLiteralLike(node) {
    return is.isStringLiteral(node) || is.isNoSubstitutionTemplateLiteral(node)
  },
}
