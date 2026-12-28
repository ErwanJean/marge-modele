import js from '@eslint/js';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

// Dit au linter qu'un composant écrit <Ainsi /> est utilisé, et signale celui qui n'existe pas.
const jsx = {
  rules: {
    utilise: {
      create: (c) => ({
        JSXOpeningElement(n) {
          let x = n.name;
          while (x.type === 'JSXMemberExpression') x = x.object;
          if (x.type !== 'JSXIdentifier' || !/^[A-Z]/.test(x.name)) return;
          if (c.sourceCode.markVariableAsUsed(x.name, n)) return;
          let s = c.sourceCode.getScope(n);
          while (s && !s.set.has(x.name)) s = s.upper;
          if (!s) c.report({ node: n, message: `${x.name} n’est pas défini` });
        },
      }),
    },
  },
};

export default [
  { ignores: ['dist/', 'apercu/', 'node_modules/', 'donnees/', '.netlify/', 'discussion/', 'bureau/target/', 'bureau/gen/'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx,mjs}'],
    plugins: { 'react-hooks': hooks, jsx },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node, __VERSION__: 'readonly' },
    },
    rules: {
      'jsx/utilise': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true },
      ],
      'no-control-regex': 'off',
      'no-misleading-character-class': 'off',
    },
  },
  {
    files: ['iphone/*.js'], // Scriptable fournit ces objets
    languageOptions: {
      globals: Object.fromEntries(
        'Alert Color DateFormatter Font Keychain ListWidget Request Script args config'.split(' ').map((x) => [x, 'readonly']),
      ),
    },
  },
];
