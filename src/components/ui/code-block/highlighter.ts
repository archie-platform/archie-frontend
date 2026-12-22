import type { GrammarState, HighlighterCore, LanguageRegistration } from 'shiki/core'
import { createHighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'

const cedarGrammar: LanguageRegistration = {
  name: 'cedar',
  scopeName: 'source.cedar',
  repository: {},
  patterns: [
    { name: 'comment.line.double-slash.cedar', match: '//.*$' },
    {
      name: 'string.quoted.double.cedar',
      begin: '"',
      end: '"',
      patterns: [{ name: 'constant.character.escape.cedar', match: '\\\\.' }],
    },
    { name: 'constant.numeric.cedar', match: '\\b[0-9]+\\b' },
    { name: 'keyword.control.cedar', match: '\\b(permit|forbid|when|unless|if|then|else)\\b' },
    { name: 'keyword.operator.word.cedar', match: '\\b(in|like|has|is|contains|containsAll|containsAny)\\b' },
    { name: 'constant.language.cedar', match: '\\b(true|false)\\b' },
    { name: 'variable.language.cedar', match: '\\b(principal|action|resource|context)\\b' },
    { name: 'entity.name.type.cedar', match: '\\b[A-Z][A-Za-z0-9_]*::' },
    { name: 'keyword.operator.cedar', match: '(==|!=|<=|>=|&&|\\|\\||::|[<>!])' },
  ],
}

export interface HighlightedToken {
  content: string
  htmlStyle?: Record<string, string>
}

// Add the languages you need. Each one loads the first time it is used.
const languages = {
  bash: () => import('shiki/langs/shellscript.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  toml: () => import('shiki/langs/toml.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
}

const aliases: Record<string, keyof typeof languages> = {
  js: 'javascript',
  md: 'markdown',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  shellscript: 'bash',
  ts: 'typescript',
  yml: 'yaml',
  zsh: 'bash',
}

let highlighter: Promise<HighlighterCore> | undefined

function getHighlighter() {
  highlighter ??= createHighlighterCore({
    themes: [
      import('shiki/themes/github-light-high-contrast.mjs'),
      import('shiki/themes/github-dark.mjs'),
    ],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  })

  return highlighter
}

function getLanguage(language: string) {
  const name = language.toLowerCase()

  if (name === 'ansi' || name === 'cedar')
    return name

  if (name in languages)
    return name as keyof typeof languages

  return aliases[name] ?? null
}

// Loads a language and returns a highlighter for it, or null for a language
// that is not listed.
export async function loadHighlighter(language: string) {
  const lang = getLanguage(language)

  if (!lang)
    return null

  const shiki = await getHighlighter()

  if (lang !== 'ansi' && lang !== 'cedar' && !shiki.getLoadedLanguages().includes(lang))
    await shiki.loadLanguage(languages[lang])
  else if (lang === 'cedar' && !shiki.getLoadedLanguages().includes('cedar'))
    await shiki.loadLanguage(cedarGrammar)

  return {
    // Returns the tokens of each line, and the grammar state after the last
    // line. Pass that state back to continue where the code left off.
    highlight(code: string, state?: GrammarState) {
      const tokenize = (text: string) =>
        shiki.codeToTokens(text, {
          lang,
          themes: { light: 'github-light-high-contrast', dark: 'github-dark' },
          defaultColor: false,
          grammarState: state,
        }).tokens

      // ANSI has no grammar state, so each line is tokenized on its own and
      // gets the same colours whether it arrives in one piece or streams.
      const tokens = lang === 'ansi'
        ? code.split('\n').flatMap(line => tokenize(line))
        : tokenize(code)

      return {
        lines: tokens.map(line =>
          line.map((token): HighlightedToken => ({
            content: token.content,
            htmlStyle: token.htmlStyle as Record<string, string> | undefined,
          })),
        ),
        state: shiki.getLastGrammarState(tokens),
      }
    },
  }
}

export type Highlighter = NonNullable<Awaited<ReturnType<typeof loadHighlighter>>>
